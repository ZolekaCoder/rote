/**
 * Test generation and execution.
 *
 *  history   examples mined from the user's chats, compared with what the AI answered then
 *  boundary  values exactly at, just inside and just outside each approved threshold
 *  invalid   missing, malformed and unknown fields must produce field-level errors
 *  unseen    seeded random inputs never seen in history: compiled == reference, deterministic, never throws
 */
import { Node } from "./formula";
import { interpret, RunResult } from "./interpret";
import { Spec, checkSpec } from "./spec";
import type { ToolModule } from "./load";

export type Category = "history" | "boundary" | "invalid" | "unseen";

export interface TestCase {
  id: string;
  category: Category;
  name: string;
  input: Record<string, unknown> | null;
  expect: {
    ok?: boolean;
    errorCode?: string;
    errorField?: string;
    outputs?: Record<string, unknown>;
    checks?: Record<string, boolean>;
  };
  source?: { conversationId: string; note: string };
}

export interface TestOutcome {
  id: string;
  category: Category;
  name: string;
  status: "pass" | "fail" | "disagree";
  input: unknown;
  expected: string;
  actual: string;
  detail?: string;
  source?: { conversationId: string; note: string };
}

export interface TestReport {
  ranAt: string;
  total: number;
  passed: number;
  failed: number;
  disagreements: number;
  byCategory: Record<Category, { total: number; passed: number }>;
  outcomes: TestOutcome[];
  fuzz: { runs: number; mismatches: number; crashes: number; nondeterministic: number; okRuns: number; errorRuns: number; seed: number };
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function baseInput(spec: Spec): Record<string, unknown> {
  const ex = spec.examples.find((e) => Object.keys(e.input).length);
  const base: Record<string, unknown> = {};
  for (const f of spec.inputs) base[f.name] = ex && f.name in ex.input ? ex.input[f.name] : f.example;
  return base;
}

const CMP = new Set(["lt", "lte", "gt", "gte"]);
function compare(op: string, a: any, b: any) {
  return op === "lt" ? a < b : op === "lte" ? a <= b : op === "gt" ? a > b : a >= b;
}
function flip(op: string) {
  return op === "lt" ? "gt" : op === "lte" ? "gte" : op === "gt" ? "lt" : "lte";
}
function addDays(d: string, n: number) {
  return new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
}

export function generateTests(spec: Spec): TestCase[] {
  const checked = checkSpec(spec);
  const cases: TestCase[] = [];
  const params = Object.fromEntries(spec.params.map((p) => [p.name, p.value]));
  const fieldBy = Object.fromEntries(spec.inputs.map((f) => [f.name, f]));
  const base = baseInput(spec);
  let n = 0;
  const id = (c: string) => `${c[0].toUpperCase()}${String(++n).padStart(3, "0")}`;

  // history
  for (const ex of spec.examples) {
    const outputs: Record<string, unknown> = {};
    const checks: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(ex.expected)) {
      if (spec.rules.some((r) => r.id === k)) checks[k] = Boolean(v);
      else if (spec.outputs.some((o) => o.name === k)) outputs[k] = v;
    }
    cases.push({ id: id("h"), category: "history", name: ex.note, input: ex.input, expect: { ok: true, outputs, checks }, source: { conversationId: ex.conversationId, note: ex.note } });
  }

  // boundary: rules of the shape  <field or len(field) or days_between(a,b)> <cmp> <param or number>
  const active = spec.rules.filter((r) => r.status === "approved");
  for (const r of active) {
    const ast = checked.asts.rules[r.id]?.assert;
    if (!ast || ast.k !== "call" || !CMP.has(ast.op)) continue;
    let [lhs, rhs] = ast.args;
    let op = ast.op;
    const isConst = (x: Node) => x.k === "num" || (x.k === "ref" && x.name in params);
    if (isConst(lhs) && !isConst(rhs)) { [lhs, rhs] = [rhs, lhs]; op = flip(op); }
    if (!isConst(rhs) && !(rhs.k === "ref" && fieldBy[rhs.name]?.type === "date")) continue;
    const t = rhs.k === "num" ? rhs.v : rhs.k === "ref" ? (params[rhs.name] as any) : undefined;

    const variants: { label: string; patch: Record<string, unknown>; lhsValue: any; rhsValue: any }[] = [];
    if (lhs.k === "ref" && fieldBy[lhs.name] && (fieldBy[lhs.name].type === "number" || fieldBy[lhs.name].type === "integer") && typeof t === "number") {
      const step = fieldBy[lhs.name].type === "integer" ? 1 : 0.01;
      for (const [label, v] of [["at", t], ["just below", +(t - step).toFixed(6)], ["just above", +(t + step).toFixed(6)]] as const) {
        if (fieldBy[lhs.name].min !== null && v < (fieldBy[lhs.name].min as number)) continue;
        variants.push({ label: `${lhs.name} ${label} ${t}`, patch: { [lhs.name]: v }, lhsValue: v, rhsValue: t });
      }
    } else if (lhs.k === "call" && lhs.op === "len" && lhs.args[0].k === "ref" && typeof t === "number" && t >= 1) {
      const f = lhs.args[0].name;
      for (const [label, len] of [["at", t], ["one over", t + 1], ["one under", t - 1]] as const) {
        variants.push({ label: `${f} ${label} ${t} characters`, patch: { [f]: "Fresh sourdough drop ".repeat(20).slice(0, len).replace(/ $/, "x") }, lhsValue: len, rhsValue: t });
      }
    } else if (lhs.k === "call" && lhs.op === "days_between" && lhs.args.every((a) => a.k === "ref" && fieldBy[a.name]?.type === "date") && typeof t === "number") {
      const [a, b] = lhs.args.map((x) => (x as { name: string }).name);
      const start = typeof base[a] === "string" ? (base[a] as string) : "2026-03-01";
      for (const [label, d] of [["at", t], ["one day over", t + 1], ["one day under", t - 1]] as const) {
        variants.push({ label: `${label} ${t} days`, patch: { [a]: start, [b]: addDays(start, d) }, lhsValue: d, rhsValue: t });
      }
    } else if (lhs.k === "ref" && rhs.k === "ref" && fieldBy[lhs.name]?.type === "date" && fieldBy[rhs.name]?.type === "date") {
      const start = typeof base[rhs.name] === "string" ? (base[rhs.name] as string) : "2026-03-01";
      for (const [label, d] of [["same day", 0], ["one day after", 1], ["one day before", -1]] as const) {
        variants.push({ label: `${lhs.name} ${label} ${rhs.name}`, patch: { [rhs.name]: start, [lhs.name]: addDays(start, d) }, lhsValue: d, rhsValue: 0 });
      }
    } else continue;

    for (const v of variants) {
      const input = { ...base, ...v.patch };
      const pass = compare(op, v.lhsValue, v.rhsValue);
      // skip if the rule's "applies when" is false for this input, or another precondition rejects it
      const ref = interpret(spec, input);
      if (r.kind === "check") {
        if (!ref.ok) continue;
        const c = ref.checks.find((c) => c.id === r.id);
        if (!c || c.skipped) continue;
        cases.push({ id: id("b"), category: "boundary", name: `${r.id}: ${v.label} → ${pass ? "passes" : "fails"}`, input, expect: { ok: true, checks: { [r.id]: pass } } });
      } else {
        if (!pass) cases.push({ id: id("b"), category: "boundary", name: `${r.id}: ${v.label} → rejected`, input, expect: { ok: false, errorCode: "RULE_VIOLATION" } });
        else if (ref.ok || (ref.error.code !== "VALIDATION_ERROR" && ref.error.rule !== r.id)) cases.push({ id: id("b"), category: "boundary", name: `${r.id}: ${v.label} → accepted`, input, expect: {} });
      }
    }
  }

  // invalid inputs
  for (const f of spec.inputs) {
    if (f.required) {
      const input = { ...base };
      delete input[f.name];
      cases.push({ id: id("i"), category: "invalid", name: `${f.label} missing`, input, expect: { ok: false, errorCode: "VALIDATION_ERROR", errorField: f.name } });
    }
    const bad: Record<string, unknown> = { number: "about twelve", integer: 2.5, date: "2026-02-30", url: "kettleandcrumb dot com", choice: "fax", boolean: "maybe" };
    if (f.name in base && f.type in bad) {
      cases.push({ id: id("i"), category: "invalid", name: `${f.label} malformed (${JSON.stringify(bad[f.type])})`, input: { ...base, [f.name]: bad[f.type] }, expect: { ok: false, errorCode: "VALIDATION_ERROR", errorField: f.name } });
    }
    if ((f.type === "number" || f.type === "integer") && f.min !== null) {
      cases.push({ id: id("i"), category: "invalid", name: `${f.label} below ${f.min}`, input: { ...base, [f.name]: f.min - 1 }, expect: { ok: false, errorCode: "VALIDATION_ERROR", errorField: f.name } });
    }
  }
  cases.push({ id: id("i"), category: "invalid", name: "Unknown field (typo)", input: { ...base, [`${spec.inputs[0]?.name ?? "x"}_typo`]: 1 }, expect: { ok: false, errorCode: "VALIDATION_ERROR" } });
  cases.push({ id: id("i"), category: "invalid", name: "Body is not an object", input: null, expect: { ok: false, errorCode: "VALIDATION_ERROR" } });
  return cases;
}

function randomInput(spec: Spec, r: () => number): Record<string, unknown> {
  const base = baseInput(spec);
  const out: Record<string, unknown> = {};
  const words = ["spring", "drop", "sourdough", "free", "shipping", "Mother's Day", "café", "BOGO", "40%", "launch", "🍞", "", "  "];
  for (const f of spec.inputs) {
    const roll = r();
    if (roll < 0.04 && !f.required) continue;
    if (roll < 0.03) { out[f.name] = [null, "", "??", -1, {}][Math.floor(r() * 5)]; continue; }
    switch (f.type) {
      case "number":
      case "integer": {
        const scale = [1, 10, 100, 1000, 100000][Math.floor(r() * 5)];
        let v = r() * scale * (r() < 0.05 ? -1 : 1);
        if (f.type === "integer" || r() < 0.3) v = Math.round(v);
        if (r() < 0.06) v = 0;
        out[f.name] = r() < 0.05 ? String(v) : v;
        break;
      }
      case "date": {
        const d = new Date(Date.UTC(2025 + Math.floor(r() * 3), Math.floor(r() * 12), 1 + Math.floor(r() * 28)));
        out[f.name] = d.toISOString().slice(0, 10);
        break;
      }
      case "url": {
        const hosts = ["https://kettleandcrumb.com", "https://www.kettleandcrumb.com", "http://kettleandcrumb.com", "https://shop.example.org", "https://kettleandcrumb.com.evil.io"];
        const paths = ["/", "/products/sourdough-kit", "/collections/spring?ref=ig", "/pages/about#team"];
        out[f.name] = hosts[Math.floor(r() * hosts.length)] + paths[Math.floor(r() * paths.length)];
        break;
      }
      case "choice":
        out[f.name] = f.choices[Math.floor(r() * f.choices.length)];
        break;
      case "boolean":
        out[f.name] = r() < 0.5;
        break;
      default: {
        const k = 1 + Math.floor(r() * 9);
        out[f.name] = Array.from({ length: k }, () => words[Math.floor(r() * words.length)]).join(" ");
        if (r() < 0.2 && typeof base[f.name] === "string") out[f.name] = base[f.name];
      }
    }
  }
  return out;
}

const show = (v: unknown) => (v === undefined ? "—" : JSON.stringify(v));

function numMatches(actual: unknown, expected: unknown) {
  if (typeof expected === "number" && typeof actual === "number") {
    const s = String(expected);
    const dp = s.includes(".") ? s.split(".")[1].length : 0;
    const f = Math.pow(10, dp);
    return Math.abs(Math.round(actual * f) / f - expected) < 1e-9;
  }
  if (typeof expected === "string" && typeof actual === "string") return expected.trim() === actual.trim();
  return expected === actual;
}

export function runTests(spec: Spec, mod: ToolModule, cases: TestCase[], seed = 20261225): TestReport {
  const outcomes: TestOutcome[] = [];
  for (const c of cases) {
    let res: RunResult;
    try {
      res = mod.run(c.input);
    } catch (e: any) {
      outcomes.push({ id: c.id, category: c.category, name: c.name, status: "fail", input: c.input, expected: "a structured result", actual: `threw ${e?.message}`, source: c.source });
      continue;
    }
    const ref = interpret(spec, c.input);
    const problems: string[] = [];
    if (JSON.stringify(ref) !== JSON.stringify(res)) problems.push("compiled code disagrees with the reference interpreter");
    if (c.expect.ok !== undefined && res.ok !== c.expect.ok) problems.push(res.ok ? "expected an error" : `unexpected ${res.error.code}: ${res.error.message}`);
    if (c.expect.errorCode && (res.ok || res.error.code !== c.expect.errorCode)) problems.push(`expected ${c.expect.errorCode}`);
    if (c.expect.errorField && (res.ok || !res.error.fields?.some((f) => f.field === c.expect.errorField))) problems.push(`expected an error on ${c.expect.errorField}`);
    if (c.category === "boundary" && c.expect.ok === undefined && !res.ok && res.error.code === "RULE_VIOLATION") problems.push("rejected at the boundary");
    const disagreements: string[] = [];
    if (res.ok) {
      for (const [k, v] of Object.entries(c.expect.outputs ?? {})) {
        if (!numMatches(res.result[k], v)) (c.category === "history" ? disagreements : problems).push(`${k}: past answer ${show(v)}, tool ${show(res.result[k])}`);
      }
      for (const [k, v] of Object.entries(c.expect.checks ?? {})) {
        const got = res.checks.find((x) => x.id === k);
        if (!got) continue;
        if (got.passed !== v) (c.category === "history" ? disagreements : problems).push(`${k}: ${c.category === "history" ? "past answer said" : "expected"} ${v ? "pass" : "fail"}, tool says ${got.passed ? "pass" : "fail"}${got.message ? ` (${got.message})` : ""}`);
      }
    }
    const expected = c.expect.errorCode
      ? `${c.expect.errorCode}${c.expect.errorField ? ` on ${c.expect.errorField}` : ""}`
      : [...Object.entries(c.expect.outputs ?? {}).map(([k, v]) => `${k} = ${show(v)}`), ...Object.entries(c.expect.checks ?? {}).map(([k, v]) => `${k} ${v ? "passes" : "fails"}`)].join(", ") || "accepted";
    const actual = res.ok
      ? [...Object.entries(res.result).map(([k, v]) => `${k} = ${show(v)}`), ...res.checks.filter((x) => !x.skipped).map((x) => `${x.id} ${x.passed ? "passes" : "fails"}`)].join(", ")
      : `${res.error.code}${res.error.fields ? ` on ${res.error.fields.map((f) => f.field).join(", ")}` : ""}: ${res.error.message}`;
    outcomes.push({
      id: c.id,
      category: c.category,
      name: c.name,
      status: problems.length ? "fail" : disagreements.length ? "disagree" : "pass",
      input: c.input,
      expected,
      actual,
      detail: [...problems, ...disagreements].join("; ") || undefined,
      source: c.source,
    });
  }

  // unseen inputs: differential + determinism + no-throw
  const r = rng(seed);
  const fuzz = { runs: 250, mismatches: 0, crashes: 0, nondeterministic: 0, okRuns: 0, errorRuns: 0, seed };
  const fuzzFailures: TestOutcome[] = [];
  for (let i = 0; i < fuzz.runs; i++) {
    const input = randomInput(spec, r);
    let a: any, b: any;
    try {
      a = mod.run(input);
      b = mod.run(JSON.parse(JSON.stringify(input)));
    } catch (e: any) {
      fuzz.crashes++;
      if (fuzzFailures.length < 5) fuzzFailures.push({ id: `U${i}`, category: "unseen", name: "Generated input crashed the tool", status: "fail", input, expected: "a structured result", actual: `threw ${e?.message}` });
      continue;
    }
    if (a.ok) fuzz.okRuns++;
    else fuzz.errorRuns++;
    if (JSON.stringify(a) !== JSON.stringify(b)) fuzz.nondeterministic++;
    const ref = interpret(spec, input);
    if (JSON.stringify(ref) !== JSON.stringify(a)) {
      fuzz.mismatches++;
      if (fuzzFailures.length < 5) fuzzFailures.push({ id: `U${i}`, category: "unseen", name: "Compiled result differs from reference", status: "fail", input, expected: JSON.stringify(ref), actual: JSON.stringify(a) });
    }
  }
  const fuzzOk = fuzz.crashes + fuzz.mismatches + fuzz.nondeterministic === 0;
  outcomes.push(
    fuzzOk
      ? { id: "U000", category: "unseen", name: `${fuzz.runs} generated inputs (seed ${seed})`, status: "pass", input: null, expected: "same answer as the reference, twice, never a crash", actual: `${fuzz.okRuns} computed, ${fuzz.errorRuns} rejected with a clear error` }
      : { id: "U000", category: "unseen", name: `${fuzz.runs} generated inputs (seed ${seed})`, status: "fail", input: null, expected: "same answer as the reference, twice, never a crash", actual: `${fuzz.crashes} crashes, ${fuzz.mismatches} mismatches, ${fuzz.nondeterministic} non-deterministic` },
    ...fuzzFailures,
  );

  const cats: Category[] = ["history", "boundary", "invalid", "unseen"];
  const byCategory = Object.fromEntries(cats.map((c) => {
    const os = outcomes.filter((o) => o.category === c);
    return [c, { total: os.length, passed: os.filter((o) => o.status !== "fail").length }];
  })) as TestReport["byCategory"];
  return {
    ranAt: new Date().toISOString(),
    total: outcomes.length,
    passed: outcomes.filter((o) => o.status === "pass").length,
    failed: outcomes.filter((o) => o.status === "fail").length,
    disagreements: outcomes.filter((o) => o.status === "disagree").length,
    byCategory,
    outcomes,
    fuzz,
  };
}

/** A node:test suite for the exported package, pinned to today's verified results. */
export function exportTestFile(spec: Spec, cases: TestCase[], mod: ToolModule): string {
  const pinned = cases.map((c) => ({ id: c.id, category: c.category, name: c.name, input: c.input, expected: mod.run(c.input) }));
  return `// Regression tests for ${spec.name}. Run: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "./tool.mjs";

const cases = ${JSON.stringify(pinned, null, 1)};

for (const c of cases) {
  test(\`\${c.id} [\${c.category}] \${c.name}\`, () => {
    assert.deepEqual(run(c.input), c.expected);
  });
}

test("deterministic: same input, same output", () => {
  for (const c of cases) assert.deepEqual(run(structuredClone(c.input)), run(structuredClone(c.input)));
});
`;
}
