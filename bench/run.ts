/**
 * Reproducible benchmark: `npm run bench [-- --engine offline|claude]`.
 *
 * Measures, on the held-out labelled corpus (bench/corpus.ts):
 *   discovery   pairwise precision/recall/F1 of grouping, tasks found, judgement accuracy
 *   creation    how many tasks with one right answer become a tool, unaided
 *   correctness tool output vs the reference function, on every corpus case and 50 fresh inputs
 *   test value  mutation score: if a formula were wrong, would the history tests flag it?
 *   latency     per-run execution time of compiled tools; time per pipeline phase
 *   AI usage    model calls and tokens per phase (offline: zero by construction)
 *
 * Rules are auto-approved here (no person in the loop) and that is recorded in the results.
 * Writes bench/results/<engine>.json and prints a summary. Same inputs give the same numbers,
 * apart from timings.
 */
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Home } from "../src/core/home";
import { claudeStatus, MODEL, probeClaude, usageMeter } from "../src/discovery/claude";
import { compileSpec } from "../src/engine/compile";
import { loadModule } from "../src/engine/load";
import { checkSpec, Spec } from "../src/engine/spec";
import { generateTests, runTests } from "../src/engine/testgen";
import { TASK_DEFS } from "./corpus";

const arg = (k: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : undefined);
/** offline | claude: Rote does everything. external: score a workspace an agent prepared via the skill (--home). */
const engine = (arg("--engine") ?? "offline") as "offline" | "claude" | "external";
const DIR = import.meta.dirname;
const labels: { id: string; task: string | null; automatable: boolean | null; truth?: { inputs: Record<string, any>; outputs: Record<string, any> }; answerWrong?: boolean }[] = JSON.parse(readFileSync(join(DIR, "corpus/labels.json"), "utf8"));
const raw = readFileSync(join(DIR, "corpus/chatgpt.json"), "utf8");
const label = new Map(labels.map((l) => [l.id, l]));
const ms = (t0: number) => Math.round(performance.now() - t0);

function pairwise(groups: Map<string, string>, truth: Map<string, string>) {
  const ids = [...truth.keys()];
  let tp = 0, fp = 0, fn = 0;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const p = groups.get(ids[i]) !== undefined && groups.get(ids[i]) === groups.get(ids[j]);
    const t = truth.get(ids[i]) === truth.get(ids[j]);
    if (p && t) tp++; else if (p) fp++; else if (t) fn++;
  }
  const precision = tp / (tp + fp || 1), recall = tp / (tp + fn || 1);
  return { precision: +precision.toFixed(3), recall: +recall.toFixed(3), f1: +((2 * precision * recall) / (precision + recall || 1)).toFixed(3) };
}

const close = (a: unknown, b: unknown) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) <= 0.011 : a === b);

/** Map the tool's field names to the corpus's truth keys using the past cases the tool kept. */
/**
 * Line the tool's fields up with the labelled truth. Inputs align on the spec's own past cases;
 * outputs align on every labelled past chat of the task (more cases break ties such as two checks
 * that happened to agree on three examples), one-to-one, and only when the match is total.
 * Alignment never looks at the fresh inputs correctness is measured on.
 */
function mapFields(spec: Spec, mod: any, history: { inputs: any; outputs: any }[] = []) {
  const inMap: Record<string, string> = {};
  for (const f of spec.inputs) {
    const keys = Object.keys((spec.examples[0] as any)?.truth?.inputs ?? {});
    // Majority, not unanimity: one past case the author misread (it shows up as a differing past
    // answer in the build) shouldn't stop the fields lining up.
    const agree = (k: string) => (spec.examples as any[]).filter((ex) => f.name in ex.input && close(ex.input[f.name], ex.truth.inputs[k])).length;
    const withField = (spec.examples as any[]).filter((ex) => f.name in ex.input).length;
    const hit = keys.filter((k) => agree(k) * 2 > withField).sort((a, b) => agree(b) - agree(a))[0];
    if (hit) inMap[f.name] = hit;
  }
  const outMap: Record<string, string> = {};
  const cases = history.length ? history : (spec.examples as any[]).map((ex) => ex.truth);
  const truthOut = Object.keys(cases[0]?.outputs ?? {});
  const runs = cases.map((t) => mod.run(Object.fromEntries(spec.inputs.map((f) => [f.name, inMap[f.name] ? t.inputs[inMap[f.name]] : f.example]))));
  const pairs: { k: string; field: string; hits: number }[] = [];
  for (const k of truthOut) {
    const cands: Record<string, number> = {};
    runs.forEach((o, i) => {
      if (!o.ok) return;
      for (const [name, v] of Object.entries(o.result)) if (close(v, cases[i].outputs[k])) cands[`result.${name}`] = (cands[`result.${name}`] ?? 0) + 1;
      for (const c of o.checks) if (c.passed === cases[i].outputs[k]) cands[`check.${c.id}`] = (cands[`check.${c.id}`] ?? 0) + 1;
    });
    for (const [field, hits] of Object.entries(cands)) if (hits === cases.length) pairs.push({ k, field, hits });
  }
  // One-to-one: a truth field with a single total match claims it first. When the past chats can't
  // tell two fields apart, prefer a single rule check over a computed output: truth flags are
  // per-criterion, and a combined answer (e.g. "meets policy") only coincides with one by accident
  // of the sample. Decided without the fresh inputs; every such tie is reported.
  const used = new Set<string>();
  const ties: { truth: string; candidates: string[]; chose: string }[] = [];
  const rank = (f: string) => (f.startsWith("check.") ? 0 : 1);
  for (const k of [...truthOut].sort((a, b) => pairs.filter((p) => p.k === a).length - pairs.filter((p) => p.k === b).length)) {
    const open = pairs.filter((x) => x.k === k && !used.has(x.field)).sort((a, b) => rank(a.field) - rank(b.field));
    const p = open[0];
    if (p) {
      outMap[k] = p.field;
      used.add(p.field);
      if (open.length > 1) ties.push({ truth: k, candidates: open.map((x) => x.field), chose: p.field });
    }
  }
  return { inMap, outMap, ties };
}

function correctness(spec: Spec, mod: any, task: string) {
  const def = TASK_DEFS.find((t) => t.id === task)!;
  const withTruth = { ...spec, examples: spec.examples.map((e) => ({ ...e, truth: label.get(e.conversationId)?.truth })).filter((e) => e.truth) } as any;
  if (!withTruth.examples.length) return { measurable: false, reason: "no past cases left to map fields" };
  const { inMap, outMap, ties } = mapFields(withTruth, mod, labels.filter((l) => l.task === task).map((l) => l.truth!));
  const cases = [...labels.filter((l) => l.task === task).map((l) => l.truth!.inputs), ...Array.from({ length: 50 }, () => def.freshInput!())];
  if (task === "discount-margin") cases.forEach((c) => (c.cost ||= Math.round(c.price * 0.45)));
  let ok = 0;
  for (const inputs of cases) {
    const truth = def.reference!(inputs);
    const out = mod.run(Object.fromEntries(spec.inputs.map((f) => [f.name, inMap[f.name] ? inputs[inMap[f.name]] : f.example])));
    const good = out.ok && Object.keys(truth).every((k) => {
      const m = outMap[k];
      if (!m) return false;
      const [kind, name] = m.split(".");
      return kind === "result" ? close(out.result[name], truth[k]) : close(out.checks.find((c: any) => c.id === name)?.passed, truth[k]);
    });
    if (good) ok++;
  }
  return { measurable: true, cases: cases.length, correct: ok, accuracy: +(ok / cases.length).toFixed(3), mappingTies: ties, unmappedOutputs: Object.keys(def.reference!(cases[0])).filter((k) => !outMap[k]) };
}

const MUTATIONS: [RegExp, string][] = [[/\+/, "-"], [/(?<![<>=!])-/, "+"], [/\*/, "/"], [/\//, "*"], [/>=/, ">"], [/<=/, "<"], [/(?<![<>=!])>(?!=)/, ">="], [/(?<![<>=!])<(?!=)/, "<="], [/\b(\d+(?:\.\d+)?)\b/, "__NUM__"]];
async function mutationScore(spec: Spec) {
  let total = 0, killed = 0;
  const targets = [...spec.outputs.map((o, i) => ({ get: (s: Spec) => s.outputs[i].formula, set: (s: Spec, v: string) => (s.outputs[i].formula = v) })), ...spec.rules.filter((r) => r.status === "approved").map((r) => ({ get: (s: Spec) => s.rules.find((x) => x.id === r.id)!.assert, set: (s: Spec, v: string) => (s.rules.find((x) => x.id === r.id)!.assert = v) }))];
  for (const t of targets) for (const [re, rep] of MUTATIONS) {
    const src = t.get(spec);
    if (!re.test(src)) continue;
    const m: Spec = JSON.parse(JSON.stringify(spec));
    t.set(m, src.replace(re, (x) => (rep === "__NUM__" ? String(Number(x) + 1) : rep)));
    if (checkSpec(m).issues.length) continue;
    total++;
    const mod = await loadModule(compileSpec(m, 1).source);
    const rep2 = runTests(m, mod, generateTests(m).filter((c) => c.category === "history"));
    if (rep2.outcomes.some((o) => o.status !== "pass")) killed++;
  }
  return { mutants: total, detectedByHistoryTests: killed, score: total ? +(killed / total).toFixed(3) : null };
}

function latency(mod: any, input: unknown) {
  for (let i = 0; i < 2000; i++) mod.run(input);
  const per: number[] = [];
  for (let b = 0; b < 200; b++) {
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) mod.run(input);
    per.push(((performance.now() - t0) / 100) * 1000);
  }
  per.sort((a, b) => a - b);
  return { p50us: +per[100].toFixed(2), p95us: +per[190].toFixed(2) };
}

async function main() {
  if (engine === "claude") {
    await probeClaude();
    if (claudeStatus().state !== "ready") throw new Error(`Claude not available: ${claudeStatus().detail}`);
  }
  if (engine === "external" && !arg("--home")) throw new Error("--engine external needs --home <ROTE_HOME the agent used>");
  const home = new Home(engine === "external" ? arg("--home")! : mkdtempSync(join(tmpdir(), "rote-bench-")));
  const w = home.workspace("mine");
  usageMeter.reset();

  let t0 = performance.now();
  if (engine !== "external") await w.importHistory(raw, { engine });
  const discoveryMs = engine === "external" ? null : ms(t0);
  // An agent's own token use is reported by its host, not seen by Rote: pass it with --agent-tokens.
  const discoveryUsage = engine === "external" ? { agentTokensReported: arg("--agent-tokens") ? Number(arg("--agent-tokens")) : null } : usageMeter.snapshot();

  // parser parity: the same chats as a Claude export must give the same groups
  const w2 = home.workspace("parity");
  await w2.importHistory(readFileSync(join(DIR, "corpus/claude.json"), "utf8"), { engine: "offline" });
  const groupsOf = (x: typeof w) => x.state.opportunities.map((o) => [...o.conversationIds].sort().join(",")).sort().join("|");
  const parity = engine === "offline" ? groupsOf(w) === groupsOf(w2) : null;

  const groups = new Map<string, string>();
  for (const o of w.state.opportunities) for (const id of o.conversationIds) groups.set(id, o.id);
  const truth = new Map(labels.map((l) => [l.id, l.task ?? `single:${l.id}`]));
  const grouping = pairwise(groups, truth);

  const repeatedTasks = TASK_DEFS.map((t) => t.id);
  const perTask: any[] = [];
  for (const task of repeatedTasks) {
    const def = TASK_DEFS.find((t) => t.id === task)!;
    const scored = w.state.opportunities.map((o) => ({ o, hit: o.conversationIds.filter((id) => label.get(id)?.task === task).length })).sort((a, b) => b.hit - a.hit)[0];
    const found = scored && scored.hit >= 2 && scored.hit / scored.o.count >= 0.6;
    const row: any = { task, automatable: def.automatable, expressible: def.expressible ?? null, occurrences: def.count, found: !!found };
    if (found) {
      row.coverage = +(scored.hit / def.count).toFixed(2);
      row.purity = +(scored.hit / scored.o.count).toFixed(2);
      row.judgedAutomatable = scored.o.automatable;
      row.judgementCorrect = scored.o.automatable === null ? null : scored.o.automatable === def.automatable;
      if (def.automatable) {
        usageMeter.reset();
        t0 = performance.now();
        try {
          const d = engine === "external" ? w.state.drafts[scored.o.id] ?? (() => { throw new Error("The agent wrote no spec for this group"); })() : await w.draft(scored.o.id, { engine });
          row.draftMs = ms(t0);
          row.draftUsage = usageMeter.snapshot();
          if (d.grounding) { const { notes: _n, ...counts } = d.grounding as any; row.grounding = counts; }  // counts only: notes quote chats
          row.specIssues = checkSpec(d.spec).issues.length;
          w.decide(scored.o.id, Object.fromEntries(d.spec.rules.map((r) => [r.id, "approved" as const])));
          t0 = performance.now();
          const built = await w.compile(scored.o.id);
          row.buildAndTestMs = ms(t0);
          row.tests = { total: built.report.total, passed: built.report.passed, failed: built.report.failed, pastAnswersDiffer: built.report.disagreements };
          const tool = w.tool(built.slug);
          const spec = w.version(tool).spec;
          const mod = await w.module(tool);
          row.correctness = correctness(spec, mod, task);
          row.mutation = await mutationScore(spec);
          row.latency = latency(mod, Object.fromEntries(spec.inputs.map((f) => [f.name, f.example])));
          row.toolCreated = true;
        } catch (e) {
          row.toolCreated = false;
          row.error = (e as Error).message.slice(0, 160);
        }
      }
    }
    perTask.push(row);
  }

  const auto = perTask.filter((r) => r.automatable);
  const judged = perTask.filter((r) => r.found && r.judgementCorrect !== null);
  const measured = auto.filter((r) => r.correctness?.measurable);
  const mut = auto.filter((r) => r.mutation?.mutants);
  const result = {
    engine,
    model: engine === "claude" ? MODEL : engine === "external" ? arg("--agent") ?? "external agent" : null,
    rulesApprovedBy: "benchmark (auto-approved, no person)",
    environment: {
      node: process.version,
      platform: `${process.platform}-${process.arch}`,
      commit: (() => { try { return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return null; } })(),
      corpusSha256: createHash("sha256").update(raw).digest("hex").slice(0, 16),
      ranAt: new Date().toISOString(),
    },
    discovery: {
      ms: discoveryMs,
      usage: discoveryUsage,
      grouping,
      tasksFound: `${perTask.filter((r) => r.found).length}/${perTask.length}`,
      judgementAccuracy: judged.length ? +(judged.filter((r) => r.judgementCorrect).length / judged.length).toFixed(3) : null,
      undecided: perTask.filter((r) => r.found && r.judgementCorrect === null).length,
      parserParityChatGPTvsClaude: parity,
    },
    creation: {
      toolsCreated: `${auto.filter((r) => r.toolCreated).length}/${auto.length}`,
      meanCorrectness: measured.length ? +(measured.reduce((s, r) => s + r.correctness.accuracy, 0) / measured.length).toFixed(3) : null,
      meanMutationScore: mut.length ? +(mut.reduce((s, r) => s + r.mutation.score, 0) / mut.length).toFixed(3) : null,
    },
    // The meter is reset per draft, so the total is the sum of every phase, not the meter's last value.
    aiUsageTotal: [discoveryUsage, ...perTask.map((r: any) => r.draftUsage)].filter((u: any) => u && "calls" in u).reduce(
      (t: any, u: any) => ({ calls: t.calls + u.calls, inputTokens: t.inputTokens + u.inputTokens, outputTokens: t.outputTokens + u.outputTokens, cacheReadTokens: t.cacheReadTokens + u.cacheReadTokens }),
      { calls: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 },
    ),
    perTask,
  };
  mkdirSync(join(DIR, "results"), { recursive: true });
  const outName = arg("--out") ?? engine;
  writeFileSync(join(DIR, "results", `${outName}.json`), JSON.stringify(result, null, 2));

  const pct = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${Math.round(x * 100)}%`);
  console.log(`\nRote benchmark · engine ${engine}${result.model ? ` (${result.model})` : ""} · corpus ${result.environment.corpusSha256} · ${result.environment.commit ?? "no commit"}`);
  console.log(`Discovery  ${discoveryMs ?? "agent"} ms · grouping P ${pct(grouping.precision)} R ${pct(grouping.recall)} F1 ${pct(grouping.f1)} · tasks found ${result.discovery.tasksFound} · judged right ${pct(result.discovery.judgementAccuracy)} (${result.discovery.undecided} left undecided) · model calls ${"calls" in discoveryUsage ? discoveryUsage.calls : "n/a (agent)"}`);
  console.log(`Creation   tools ${result.creation.toolsCreated} · correctness ${pct(result.creation.meanCorrectness)} · mutation score ${pct(result.creation.meanMutationScore)}`);
  console.log(`\n${"task".padEnd(18)} ${"found".padEnd(6)} ${"judged".padEnd(8)} ${"tool".padEnd(5)} ${"correct".padEnd(8)} ${"mutants".padEnd(9)} p50 µs  note`);
  for (const r of perTask) {
    console.log(`${r.task.padEnd(18)} ${(r.found ? "yes" : "no").padEnd(6)} ${String(r.found ? r.judgedAutomatable ?? "?" : "").padEnd(8)} ${(r.automatable ? (r.toolCreated ? "yes" : r.found ? "no" : "—") : "n/a").padEnd(5)} ${(r.correctness?.measurable ? pct(r.correctness.accuracy) : "").padEnd(8)} ${(r.mutation?.mutants ? `${r.mutation.detectedByHistoryTests}/${r.mutation.mutants}` : "").padEnd(9)} ${String(r.latency?.p50us ?? "").padEnd(7)} ${r.error ?? (r.expressible === false ? "needs ceil()" : "")}`);
  }
  console.log(`\nAI usage total: ${result.aiUsageTotal.calls} calls, ${result.aiUsageTotal.inputTokens} input / ${result.aiUsageTotal.outputTokens} output tokens. Results: bench/results/${outName}.json`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
