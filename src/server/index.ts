import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { strToU8, zipSync } from "fflate";
import { claudeStatus, describeClaudeError, discoverWithClaude, probeClaude, synthesizeWithClaude, MODEL } from "../discovery/claude";
import { discoverOffline, monthsSpanned, Opportunity, synthesizeOffline } from "../discovery/offline";
import { ImportError, parseImport } from "../discovery/parse";
import { CompileError, compileSpec } from "../engine/compile";
import { loadModule, ToolModule } from "../engine/load";
import { OPS } from "../engine/ops";
import { checkSpec, Spec, SpecZ } from "../engine/spec";
import { exportTestFile, generateTests, runTests } from "../engine/testgen";
import { DATA_DIR, Draft, load, reset, save, state, Tool } from "./store";

const app = new Hono();
const PORT = Number(process.env.PORT ?? 8787);
const now = () => new Date().toISOString();

// ---------- jobs (long model calls report staged progress; the UI polls) ----------
interface Job { id: string; kind: string; status: "running" | "done" | "error"; steps: { label: string; state: "done" | "active" | "pending" }[]; result?: unknown; error?: string; note?: string; startedAt: number }
const jobs = new Map<string, Job>();
function startJob(kind: string, steps: string[], fn: (job: Job, step: (i: number, label?: string) => void) => Promise<unknown>) {
  const job: Job = { id: Math.random().toString(36).slice(2, 10), kind, status: "running", steps: steps.map((label, i) => ({ label, state: i === 0 ? "active" : "pending" })), startedAt: Date.now() };
  jobs.set(job.id, job);
  const step = (i: number, label?: string) => {
    job.steps.forEach((s, j) => (s.state = j < i ? "done" : j === i ? "active" : "pending"));
    if (label) job.steps[i].label = label;
  };
  fn(job, step)
    .then((r) => { job.result = r; job.status = "done"; job.steps.forEach((s) => (s.state = "done")); })
    .catch((e) => { job.status = "error"; job.error = e instanceof ImportError ? e.message : (e as Error).message ?? String(e); console.error(e); });
  return job;
}
app.get("/api/jobs/:id", (c) => {
  const j = jobs.get(c.req.param("id"));
  return j ? c.json({ ...j, elapsed: Date.now() - j.startedAt }) : c.json({ error: "Unknown job" }, 404);
});

// ---------- modules ----------
const modules = new Map<string, ToolModule>();
async function moduleFor(tool: Tool, version = tool.current): Promise<ToolModule> {
  const key = `${tool.slug}@${version}`;
  let m = modules.get(key);
  if (!m) {
    const v = tool.versions.find((x) => x.version === version)!;
    m = await loadModule(readFileSync(join(v.dir, "tool.mjs"), "utf8"), join(v.dir, "tool.mjs"));
    modules.set(key, m);
  }
  return m;
}

// ---------- summary ----------
function oppView(o: Opportunity) {
  const draft = state.drafts[o.id];
  const tool = state.tools.find((t) => t.oppId === o.id);
  const rules = draft?.spec.rules ?? [];
  return {
    ...o,
    stage: tool ? (tool.versions.find((v) => v.version === tool.current)!.report.failed ? "compiled" : "tested") : draft ? (rules.every((r) => r.status && r.status !== "proposed") ? "approved" : "specified") : "found",
    approved: rules.filter((r) => r.status === "approved" || r.status === "rejected").length,
    ruleCount: rules.length,
    toolSlug: tool?.slug ?? null,
  };
}
function toolSummary(t: Tool) {
  const v = t.versions.find((x) => x.version === t.current)!;
  const runs = state.runs.filter((r) => r.slug === t.slug);
  return { id: t.id, slug: t.slug, name: t.name, summary: t.summary, oppId: t.oppId, version: t.current, compiledAt: v.compiledAt, tests: { total: v.report.total, passed: v.report.total - v.report.failed, failed: v.report.failed, disagreements: v.report.disagreements }, runs: runs.length, apiRuns: runs.filter((r) => r.via === "api").length, lastRun: runs[runs.length - 1]?.at ?? null };
}
app.get("/api/state", (c) =>
  c.json({
    claude: claudeStatus(),
    model: MODEL,
    workspace: state.workspace,
    conversationCount: state.conversations.length,
    opportunities: state.opportunities.map(oppView),
    tools: state.tools.map(toolSummary),
    runs: state.runs.slice(-200).reverse(),
    ops: OPS.map((o) => ({ name: o.name, doc: o.doc, example: o.example })),
  }),
);

app.get("/api/conversations/:id", (c) => {
  const conv = state.conversations.find((x) => x.id === c.req.param("id"));
  return conv ? c.json(conv) : c.json({ error: "Conversation not found" }, 404);
});

// ---------- import + discovery ----------
app.post("/api/import", async (c) => {
  const body = (await c.req.json().catch(() => null)) as any;
  if (!body || (body.kind !== "sample" && typeof body.text !== "string")) return c.json({ error: "Send a file, pasted text, or choose the sample history." }, 400);
  const wantClaude = body.engine !== "offline" && claudeStatus().state === "ready";
  const job = startJob("import", ["Reading conversations", wantClaude ? `Grouping repeated requests with ${MODEL}` : "Grouping repeated requests (offline)", "Judging what can be automated"], async (job, step) => {
    const raw = body.kind === "sample" ? readFileSync(join(process.cwd(), "data/sample/conversations.json"), "utf8") : body.text;
    const convs = parseImport(raw);
    step(0, `Read ${convs.length} conversations, ${convs.reduce((n, x) => n + x.messages.length, 0)} messages`);
    await new Promise((r) => setTimeout(r, 250));
    step(1);
    let opps: Opportunity[];
    let engine: "claude" | "offline" = "offline";
    if (wantClaude) {
      try {
        opps = await discoverWithClaude(convs);
        engine = "claude";
      } catch (e) {
        job.note = `${describeClaudeError(e)}, so Rote used offline discovery instead.`;
        opps = discoverOffline(convs);
      }
    } else {
      opps = discoverOffline(convs);
    }
    step(2);
    state.workspace = { name: body.kind === "sample" ? "Kettle & Crumb (synthetic sample)" : body.name || "Imported history", source: body.kind === "sample" ? "sample" : body.text?.trim().startsWith("[") || body.text?.trim().startsWith("{") ? "upload" : "paste", importedAt: now(), engine, months: Math.round(monthsSpanned(convs) * 10) / 10 };
    state.conversations = convs;
    state.opportunities = opps;
    state.drafts = {};
    save();
    return { opportunities: opps.length, automatable: opps.filter((o) => o.automatable).length };
  });
  return c.json({ jobId: job.id });
});

app.post("/api/reset", (c) => {
  reset();
  modules.clear();
  return c.json({ ok: true });
});

// ---------- specs ----------
app.post("/api/opportunities/:id/draft", async (c) => {
  const opp = state.opportunities.find((o) => o.id === c.req.param("id"));
  if (!opp) return c.json({ error: "Opportunity not found" }, 404);
  if (opp.automatable === false) return c.json({ error: "This task needs judgment each time, so Rote won't turn it into a tool." }, 409);
  const body = (await c.req.json().catch(() => ({}))) as any;
  const useClaude = body.engine !== "offline" && claudeStatus().state === "ready";
  const job = startJob("draft", [`Reading ${Math.min(opp.count, 12)} conversations`, useClaude ? `Drafting a spec with ${MODEL}` : "Matching a known task shape (offline)", "Checking formulas against the operation library"], async (job, step) => {
    await new Promise((r) => setTimeout(r, 200));
    step(1);
    let spec: Spec | null = null;
    let engine: Draft["engine"] = "offline";
    let repairs = 0;
    if (useClaude) {
      try {
        const r = await synthesizeWithClaude(opp, state.conversations, (m) => step(1, m));
        spec = r.spec;
        repairs = r.repairs;
        engine = "claude";
      } catch (e) {
        job.note = `${describeClaudeError(e)}; drafted offline instead.`;
      }
    }
    if (!spec) spec = synthesizeOffline(opp, state.conversations);
    if (!spec) throw new Error(claudeStatus().state === "ready" ? "Couldn't draft a spec for this task." : "Offline mode has no template for this task. Add a valid ANTHROPIC_API_KEY so Claude can draft one.");
    step(2);
    const taken = new Set(state.tools.filter((t) => t.oppId !== opp.id).map((t) => t.slug));
    let slug = spec.slug, n = 2;
    while (taken.has(slug)) slug = `${spec.slug}-${n++}`;
    spec.slug = slug;
    state.drafts[opp.id] = { oppId: opp.id, spec, engine, repairs, createdAt: now(), updatedAt: now() };
    save();
    return { oppId: opp.id };
  });
  return c.json({ jobId: job.id });
});

app.get("/api/drafts/:oppId", (c) => {
  const d = state.drafts[c.req.param("oppId")];
  if (!d) return c.json({ error: "No draft yet" }, 404);
  return c.json({ ...d, issues: checkSpec(d.spec).issues });
});

app.put("/api/drafts/:oppId", async (c) => {
  const d = state.drafts[c.req.param("oppId")];
  if (!d) return c.json({ error: "No draft yet" }, 404);
  const body = (await c.req.json().catch(() => null)) as any;
  const parsed = SpecZ.safeParse(body?.spec);
  if (!parsed.success) return c.json({ error: "The spec is malformed", details: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`) }, 400);
  const statuses = new Map<string, any>((body.spec.rules ?? []).map((r: any) => [r.id, r.status]));
  const spec: Spec = { ...parsed.data, rules: parsed.data.rules.map((r) => ({ ...r, status: ["approved", "rejected", "proposed"].includes(statuses.get(r.id)) ? statuses.get(r.id) : "proposed" })) };
  // a rule whose wording or formula changed needs approval again
  const prev = new Map(d.spec.rules.map((r) => [r.id, r]));
  for (const r of spec.rules) {
    const p = prev.get(r.id);
    if (p && r.status === "approved" && (p.assert !== r.assert || p.when !== r.when) && p.status === "approved" && !body.reapprove) r.status = "proposed";
  }
  d.spec = spec;
  d.updatedAt = now();
  save();
  return c.json({ ...d, issues: checkSpec(d.spec).issues });
});

// ---------- compile + test ----------
app.post("/api/opportunities/:id/compile", async (c) => {
  const opp = state.opportunities.find((o) => o.id === c.req.param("id"));
  const d = opp && state.drafts[opp.id];
  if (!opp || !d) return c.json({ error: "Draft a spec first" }, 404);
  let artifact;
  let tool = state.tools.find((t) => t.oppId === opp.id);
  const version = tool ? Math.max(...tool.versions.map((v) => v.version)) + 1 : 1;
  try {
    artifact = compileSpec(d.spec, version);
  } catch (e) {
    if (e instanceof CompileError) return c.json({ error: "The spec can't compile yet", issues: e.issues }, 422);
    throw e;
  }
  const dir = join(DATA_DIR, "generated", d.spec.slug, `v${version}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "tool.mjs"), artifact.source);
  writeFileSync(join(dir, "spec.json"), JSON.stringify(d.spec, null, 2));
  writeFileSync(join(dir, "openapi.json"), JSON.stringify(artifact.openapi, null, 2));
  writeFileSync(join(dir, "input.schema.json"), JSON.stringify(artifact.inputSchema, null, 2));
  writeFileSync(join(dir, "output.schema.json"), JSON.stringify(artifact.outputSchema, null, 2));
  const mod = await loadModule(artifact.source, join(dir, "tool.mjs"));
  const cases = generateTests(d.spec);
  const report = runTests(d.spec, mod, cases);
  writeFileSync(join(dir, "tool.test.mjs"), exportTestFile(d.spec, cases, mod));
  writeFileSync(join(dir, "report.json"), JSON.stringify(report, null, 2));
  const ver = { version, spec: JSON.parse(JSON.stringify(d.spec)), compiledAt: now(), sourceHash: artifact.sourceHash, opsUsed: artifact.opsUsed, report, dir };
  if (!tool) {
    tool = { id: `TL-${String(++state.serials.tool).padStart(4, "0")}`, slug: d.spec.slug, oppId: opp.id, name: d.spec.name, summary: d.spec.summary, current: version, versions: [ver] };
    state.tools.push(tool);
  } else {
    tool.versions.push(ver);
    tool.current = version;
    tool.name = d.spec.name;
    tool.summary = d.spec.summary;
  }
  modules.set(`${tool.slug}@${version}`, mod);
  save();
  return c.json({ slug: tool.slug, version, report: { total: report.total, passed: report.passed, failed: report.failed } });
});

app.get("/api/tools/:slug", (c) => {
  const t = state.tools.find((x) => x.slug === c.req.param("slug"));
  if (!t) return c.json({ error: "Tool not found" }, 404);
  const v = t.versions.find((x) => x.version === t.current)!;
  const read = (f: string) => (existsSync(join(v.dir, f)) ? readFileSync(join(v.dir, f), "utf8") : "");
  return c.json({
    ...toolSummary(t),
    spec: v.spec,
    report: v.report,
    opsUsed: v.opsUsed,
    sourceHash: v.sourceHash,
    source: read("tool.mjs"),
    openapi: JSON.parse(read("openapi.json") || "{}"),
    versions: t.versions.map((x) => ({ version: x.version, compiledAt: x.compiledAt, passed: x.report.passed, total: x.report.total, failed: x.report.failed, sourceHash: x.sourceHash })),
    recentRuns: state.runs.filter((r) => r.slug === t.slug).slice(-50).reverse(),
  });
});

async function execute(slug: string, input: unknown, via: "app" | "api") {
  const t = state.tools.find((x) => x.slug === slug);
  if (!t) return null;
  const mod = await moduleFor(t);
  const t0 = performance.now();
  const output = mod.run(input);
  const ms = Math.round((performance.now() - t0) * 1000) / 1000;
  const run = { id: `RUN-${String(++state.serials.run).padStart(6, "0")}`, slug, version: t.current, via, at: now(), ms, input, output };
  state.runs.push(run);
  if (state.runs.length > 2000) state.runs.splice(0, state.runs.length - 2000);
  save();
  return run;
}

app.post("/api/tools/:slug/run", async (c) => {
  const body = (await c.req.json().catch(() => undefined)) as any;
  const run = await execute(c.req.param("slug"), body?.input, "app");
  return run ? c.json(run) : c.json({ error: "Tool not found" }, 404);
});

// The generated API itself: plain JSON in, JSON out, no model involved.
app.post("/t/:slug", async (c) => {
  let input: unknown;
  try {
    input = await c.req.json();
  } catch {
    return c.json({ ok: false, error: { code: "VALIDATION_ERROR", message: "Body must be JSON" } }, 400);
  }
  const run = await execute(c.req.param("slug"), input, "api");
  if (!run) return c.json({ ok: false, error: { code: "NOT_FOUND", message: `No tool called ${c.req.param("slug")}` } }, 404);
  c.header("X-Rote-Run", run.id);
  c.header("X-Rote-Version", String(run.version));
  return c.json(run.output, run.output.ok ? 200 : 422);
});
app.get("/t/:slug/openapi.json", (c) => {
  const t = state.tools.find((x) => x.slug === c.req.param("slug"));
  if (!t) return c.json({ error: "Tool not found" }, 404);
  return c.body(readFileSync(join(t.versions.find((v) => v.version === t.current)!.dir, "openapi.json"), "utf8"), 200, { "content-type": "application/json" });
});

// ---------- export ----------
app.get("/api/tools/:slug/export", (c) => {
  const t = state.tools.find((x) => x.slug === c.req.param("slug"));
  if (!t) return c.json({ error: "Tool not found" }, 404);
  const v = t.versions.find((x) => x.version === t.current)!;
  const read = (f: string) => readFileSync(join(v.dir, f), "utf8");
  const server = `// Zero-dependency HTTP server for ${t.name}. Run: node server.mjs  (PORT defaults to 3000)
import { createServer } from "node:http";
import { run, meta } from "./tool.mjs";

const port = Number(process.env.PORT ?? 3000);
createServer((req, res) => {
  const send = (status, body) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.method === "GET" && req.url === "/openapi.json") { res.writeHead(200, { "content-type": "application/json" }); return res.end(OPENAPI); }
  if (req.method !== "POST" || req.url !== "/t/" + meta.slug) return send(404, { ok: false, error: { code: "NOT_FOUND", message: "POST /t/" + meta.slug } });
  let raw = "";
  req.on("data", (c) => { raw += c; if (raw.length > 1e6) req.destroy(); });
  req.on("end", () => {
    let input;
    try { input = JSON.parse(raw); } catch { return send(400, { ok: false, error: { code: "VALIDATION_ERROR", message: "Body must be JSON" } }); }
    const out = run(input);
    send(out.ok ? 200 : 422, out);
  });
}).listen(port, () => console.log(meta.name + " v" + meta.version + " on http://localhost:" + port + "/t/" + meta.slug));

const OPENAPI = ${JSON.stringify(read("openapi.json"))};
`;
  const example = Object.fromEntries(v.spec.inputs.map((f) => [f.name, f.example]));
  const readme = `# ${t.name}

${t.summary}

Generated by Rote from spec v${v.version} on ${v.compiledAt.slice(0, 10)}. Deterministic: no AI model, no network, no clock.
Built from library operations: ${v.opsUsed.join(", ")}.

## Use as a library

\`\`\`js
import { run } from "./tool.mjs";
run(${JSON.stringify(example)});
\`\`\`

## Run as an API

\`\`\`sh
node server.mjs
curl -s localhost:3000/t/${t.slug} -H 'content-type: application/json' -d '${JSON.stringify(example).replace(/'/g, "'\\''")}'
\`\`\`

## Test

\`\`\`sh
node --test
\`\`\`

## Business rules (approved)

${v.spec.rules.filter((r) => r.status === "approved").map((r) => `- **${r.id}** ${r.description} — \`${r.when ? `when ${r.when}: ` : ""}${r.assert}\``).join("\n") || "None"}

## Values

${v.spec.params.map((p) => `- ${p.label}: \`${p.value}\``).join("\n") || "None"}
`;
  const files: Record<string, Uint8Array> = {
    "tool.mjs": strToU8(read("tool.mjs")),
    "tool.test.mjs": strToU8(read("tool.test.mjs")),
    "server.mjs": strToU8(server),
    "openapi.json": strToU8(read("openapi.json")),
    "input.schema.json": strToU8(read("input.schema.json")),
    "output.schema.json": strToU8(read("output.schema.json")),
    "spec.json": strToU8(read("spec.json")),
    "README.md": strToU8(readme),
    "package.json": strToU8(JSON.stringify({ name: t.slug, version: `${v.version}.0.0`, type: "module", main: "tool.mjs", scripts: { start: "node server.mjs", test: "node --test" }, license: "UNLICENSED" }, null, 2)),
  };
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([k, b]) => [`${t.slug}/${k}`, b])));
  return c.body(zip as unknown as ArrayBuffer, 200, { "content-type": "application/zip", "content-disposition": `attachment; filename="${t.slug}-v${v.version}.zip"` });
});

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "Something went wrong on the server. Your data is safe; try again." }, 500);
});

if (process.env.NODE_ENV === "production" || existsSync(join(process.cwd(), "dist/index.html"))) {
  app.use("/*", serveStatic({ root: "./dist" }));
  app.get("*", serveStatic({ path: "./dist/index.html" }));
}

load();
probeClaude().then((s) => console.log(`Claude: ${s.state} — ${s.detail}`));
serve({ fetch: app.fetch, port: PORT }, () => console.log(`Rote API on http://localhost:${PORT}`));
