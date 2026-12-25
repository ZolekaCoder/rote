import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { strToU8, zipSync } from "fflate";
import type { Context } from "hono";
import { claudeStatus, probeClaude, MODEL } from "../discovery/claude";
import type { Opportunity } from "../discovery/offline";
import { ImportError } from "../discovery/parse";
import { OPS } from "../engine/ops";
import { DEFAULT, DEMO, Home } from "../core/home";
import { appRoot } from "../core/paths";
import { RoteError, Tool, Workspace } from "../core/workspace";
import { Library } from "../core/library";
import { createConnector } from "../mcp/connector";

const app = new Hono();
let PORT = Number(process.env.PORT ?? 8787);
// Loopback by default: imported chats are private. Set ROTE_HOST=0.0.0.0 to expose deliberately.
const HOST = process.env.ROTE_HOST ?? "127.0.0.1";
const LOOPBACK = ["127.0.0.1", "::1", "localhost"].includes(HOST);
const TOKEN = process.env.ROTE_TOKEN ?? "";

// Guards for the app API (not the /t/ tool endpoints, which are meant for other programs).
app.use("/api/*", async (c, next) => {
  // DNS rebinding: a page on evil.example resolving to 127.0.0.1 still sends its own Host.
  if (LOOPBACK) {
    const host = (c.req.header("host") ?? "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
    if (!["localhost", "127.0.0.1", "::1"].includes(host)) return c.json({ error: "Rote only answers on localhost" }, 403);
  }
  if (TOKEN && c.req.header("authorization") !== `Bearer ${TOKEN}`) return c.json({ error: "Missing or wrong ROTE_TOKEN" }, 401);
  // Cross-site requests: browsers can POST text/plain or forms anywhere without asking; JSON needs a
  // CORS preflight, which Rote never grants. So writes must be JSON.
  if (c.req.method !== "GET" && c.req.method !== "HEAD" && !(c.req.header("content-type") ?? "").startsWith("application/json")) {
    return c.json({ error: "Send JSON (content-type: application/json)" }, 415);
  }
  await next();
});
// Real exports can be large; everything else is small.
app.use("/api/import", bodyLimit({ maxSize: 300 * 1024 * 1024, onError: (c) => c.json({ error: "That export is over 300 MB. Split it or paste fewer chats." }, 413) }));
app.use("/api/*", async (c, next) => (c.req.path === "/api/import" ? next() : bodyLimit({ maxSize: 2 * 1024 * 1024, onError: (c) => c.json({ error: "Request too large" }, 413) })(c, next)));
app.use("/v1/*", bodyLimit({ maxSize: 1024 * 1024, onError: (c) => c.json({ ok: false, error: { code: "VALIDATION_ERROR", message: "Body over 1 MB" } }, 413) }));
app.use("/t/*", bodyLimit({ maxSize: 1024 * 1024, onError: (c) => c.json({ ok: false, error: { code: "VALIDATION_ERROR", message: "Body over 1 MB" } }, 413) }));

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
    .catch((e) => { job.status = "error"; job.error = e instanceof ImportError || e instanceof RoteError ? e.message : (e as Error).message ?? String(e); if (!(e instanceof ImportError || e instanceof RoteError)) console.error(e); });
  return job;
}
app.get("/api/jobs/:id", (c) => {
  const j = jobs.get(c.req.param("id"));
  return j ? c.json({ ...j, elapsed: Date.now() - j.startedAt }) : c.json({ error: "Unknown job" }, 404);
});

// ---------- workspaces ----------
const home = new Home();
const APP_ROOT = appRoot();
// The app works on the active workspace; a request may name another with x-rote-workspace.
const ws = (c: Context): Workspace => home.workspace(c.req.header("x-rote-workspace") || home.activeId);

app.get("/api/workspaces", (c) => c.json({ active: home.activeId, list: home.list().map((id) => ({ id, name: home.workspace(id).state.workspace?.name ?? null, tools: home.workspace(id).state.tools.length })) }));
app.post("/api/workspaces/active", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as any;
  home.setActive(String(body.id ?? ""));
  return c.json({ active: home.activeId });
});

// ---------- summary ----------
function oppView(w: Workspace, o: Opportunity) {
  const draft = w.state.drafts[o.id];
  const tool = w.state.tools.find((t) => t.oppId === o.id);
  const rules = draft?.spec.rules ?? [];
  const dates = new Map(w.conversations.map((c) => [c.id, c.createdAt]));
  return {
    ...o,
    stage: tool ? (w.version(tool).report.failed ? "compiled" : "tested") : draft ? (rules.every((r) => r.status && r.status !== "proposed") ? "approved" : "specified") : "found",
    approved: rules.filter((r) => r.status === "approved" || r.status === "rejected").length,
    ruleCount: rules.length,
    toolSlug: tool?.slug ?? null,
    // One date per time the person asked, oldest first: the client draws each as one impression.
    askedAt: o.conversationIds.map((id) => dates.get(id) ?? null).filter((d): d is string => !!d).sort(),
  };
}
function toolSummary(w: Workspace, t: Tool) {
  const v = w.version(t);
  const runs = w.state.runs.filter((r) => r.slug === t.slug);
  return { id: t.id, slug: t.slug, name: t.name, summary: t.summary, oppId: t.oppId, version: t.current, compiledAt: v.compiledAt, tests: { total: v.report.total, passed: v.report.total - v.report.failed, failed: v.report.failed, disagreements: v.report.disagreements }, runs: runs.length, apiRuns: runs.filter((r) => r.via !== "app" && r.via !== "cli").length, lastRun: runs[runs.length - 1]?.at ?? null };
}
app.get("/api/state", (c) => {
  const w = ws(c);
  return c.json({
    claude: claudeStatus(),
    model: MODEL,
    workspaceId: w.id,
    isDemo: w.id === DEMO,
    workspace: w.state.workspace,
    conversationCount: w.conversations.length,
    opportunities: w.state.opportunities.map((o) => oppView(w, o)),
    tools: w.state.tools.map((t) => toolSummary(w, t)),
    runs: w.state.runs.slice(-200).reverse(),
    ops: OPS.map((o) => ({ name: o.name, doc: o.doc, example: o.example })),
  });
});

app.get("/api/conversations/:id", (c) => {
  const conv = ws(c).conversations.find((x) => x.id === c.req.param("id"));
  return conv ? c.json(conv) : c.json({ error: "Conversation not found" }, 404);
});

// ---------- import + discovery ----------
app.post("/api/import", async (c) => {
  const body = (await c.req.json().catch(() => null)) as any;
  if (!body || (body.kind !== "sample" && typeof body.text !== "string")) return c.json({ error: "Send a file, pasted text, or choose the sample history." }, 400);
  // The example chats always go to the demo workspace, so they never mix with yours.
  const sample = body.kind === "sample";
  // Your own chats never land in the demo workspace, even if you were looking at it.
  const target = sample ? DEMO : c.req.header("x-rote-workspace") || (home.activeId === DEMO ? DEFAULT : home.activeId);
  home.setActive(target);
  const w = home.workspace(target);
  const wantClaude = body.engine !== "offline" && claudeStatus().state === "ready";
  const job = startJob("import", ["Reading conversations", wantClaude ? `Grouping repeated requests with ${MODEL}` : "Grouping repeated requests (offline)", "Judging what can be automated"], async (job, step) => {
    const raw = sample ? readFileSync(join(APP_ROOT, "data/sample/conversations.json"), "utf8") : body.text;
    return w.importHistory(raw, { engine: body.engine === "offline" ? "offline" : "auto", name: body.name, sample, step, note: (n) => (job.note = n) });
  });
  return c.json({ jobId: job.id });
});

app.post("/api/reset", (c) => {
  ws(c).reset();
  return c.json({ ok: true });
});

// ---------- specs ----------
app.post("/api/opportunities/:id/draft", async (c) => {
  const w = ws(c);
  const opp = w.opportunity(c.req.param("id"));
  if (opp.automatable === false) return c.json({ error: "This task needs judgment each time, so Rote won't turn it into a tool." }, 409);
  const body = (await c.req.json().catch(() => ({}))) as any;
  const useClaude = body.engine !== "offline" && claudeStatus().state === "ready";
  const job = startJob("draft", [`Reading ${Math.min(opp.count, 12)} conversations`, useClaude ? `Drafting a spec with ${MODEL}` : "Matching a known task shape (offline)", "Checking formulas and quotes against your chats"], async (job, step) => {
    await w.draft(opp.id, { engine: body.engine === "offline" ? "offline" : "auto", step, note: (n) => (job.note = n) });
    return { oppId: opp.id };
  });
  return c.json({ jobId: job.id });
});

app.get("/api/drafts/:oppId", (c) => c.json(ws(c).getDraft(c.req.param("oppId"))));
app.put("/api/drafts/:oppId", async (c) => {
  const body = (await c.req.json().catch(() => null)) as any;
  return c.json(ws(c).saveDraft(c.req.param("oppId"), body?.spec, !!body?.reapprove));
});

// ---------- compile + test ----------
app.post("/api/opportunities/:id/compile", async (c) => {
  const r = await ws(c).compile(c.req.param("id"));
  return c.json({ slug: r.slug, version: r.version, report: { total: r.report.total, passed: r.report.passed, failed: r.report.failed } });
});

app.get("/api/tools/:slug", (c) => {
  const w = ws(c);
  const t = w.tool(c.req.param("slug"));
  const v = w.version(t);
  return c.json({
    ...toolSummary(w, t),
    spec: v.spec,
    report: v.report,
    opsUsed: v.opsUsed,
    sourceHash: v.sourceHash,
    source: w.read(t, "tool.mjs"),
    openapi: JSON.parse(w.read(t, "openapi.json") || "{}"),
    versions: t.versions.map((x) => ({ version: x.version, compiledAt: x.compiledAt, passed: x.report.passed, total: x.report.total, failed: x.report.failed, sourceHash: x.sourceHash })),
    recentRuns: w.state.runs.filter((r) => r.slug === t.slug).slice(-50).reverse(),
  });
});
app.get("/api/tools/:slug/provenance", (c) => {
  const w = ws(c);
  const t = w.tool(c.req.param("slug"));
  return c.json(w.prov.toJsonLd(`report:${t.slug}@${t.current}`));
});

app.post("/api/tools/:slug/run", async (c) => {
  const body = (await c.req.json().catch(() => undefined)) as any;
  return c.json(await ws(c).run(c.req.param("slug"), body?.input, "app", body?.preview === true));
});

// The generated API itself: plain JSON in, JSON out, no model involved.
app.post("/t/:slug", async (c) => {
  let input: unknown;
  try {
    input = await c.req.json();
  } catch {
    return c.json({ ok: false, error: { code: "VALIDATION_ERROR", message: "Body must be JSON" } }, 400);
  }
  const w = ws(c);
  if (!w.state.tools.some((t) => t.slug === c.req.param("slug"))) return c.json({ ok: false, error: { code: "NOT_FOUND", message: `No tool called ${c.req.param("slug")}` } }, 404);
  const run = await w.run(c.req.param("slug"), input, "api");
  c.header("X-Rote-Run", run.id);
  c.header("X-Rote-Version", String(run.version));
  return c.json(run.output, run.output.ok ? 200 : 422);
});
app.get("/t/:slug/openapi.json", (c) => {
  const w = ws(c);
  const t = w.tool(c.req.param("slug"));
  return c.body(w.read(t, "openapi.json"), 200, { "content-type": "application/json" });
});

// ---------- your library: REST access with the personal token (the MCP connector is at /mcp) ----------
const libraryOf = () => new Library(home);
// Set ROTE_PUBLIC_URL when Rote is reached through a tunnel or proxy, so instructions show that address.
const baseUrl = (_c?: Context) => (process.env.ROTE_PUBLIC_URL ?? `http://${LOOPBACK ? "localhost" : HOST}:${PORT}`).replace(/\/$/, "");
app.use("/v1/*", async (c, next) => {
  if (!libraryOf().checkBearer(c.req.header("authorization"))) {
    c.header("www-authenticate", 'Bearer realm="rote"');
    return c.json({ ok: false, error: { code: "UNAUTHORIZED", message: "Send Authorization: Bearer <your Rote token> (rote mcp token)" } }, 401);
  }
  await next();
});
app.get("/v1/tools", (c) =>
  c.json({
    tools: libraryOf().tools().map((t) => ({ name: t.name, title: t.title, version: t.version, description: t.description, inputSchema: t.inputSchema, call: `POST ${baseUrl(c)}/v1/tools/${t.name}` })),
  }),
);
app.post("/v1/tools/:name", async (c) => {
  let input: unknown;
  try {
    input = await c.req.json();
  } catch {
    return c.json({ ok: false, error: { code: "VALIDATION_ERROR", message: "Body must be JSON" } }, 400);
  }
  const run = await libraryOf().run(c.req.param("name"), input, "rest");
  c.header("X-Rote-Run", run.id);
  c.header("X-Rote-Version", String(run.version));
  return c.json(run.output, run.output.ok ? 200 : 422);
});

// The app's view of the library and how to connect.
function libraryView(c: Context) {
  const lib = libraryOf();
  const base = baseUrl(c);
  return {
    tools: lib.tools().map((t) => ({ name: t.name, workspace: t.workspace, slug: t.slug, title: t.title, version: t.version, addedAt: t.addedAt })),
    mcpUrl: `${base}/mcp`,
    restUrl: `${base}/v1/tools`,
    token: lib.token(),
  };
}
app.get("/api/library", (c) => c.json(libraryView(c)));
app.post("/api/library", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { slug?: string; name?: string };
  if (!body.slug) throw new RoteError("Say which tool to add");
  libraryOf().add(ws(c).id, body.slug, body.name || body.slug);
  connector?.sync();
  return c.json(libraryView(c));
});
app.post("/api/library/remove", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { name?: string };
  libraryOf().remove(String(body.name ?? ""));
  connector?.sync();
  return c.json(libraryView(c));
});
app.post("/api/library/token", (c) => {
  libraryOf().rotate();
  return c.json(libraryView(c));
});

// ---------- export ----------
app.get("/api/tools/:slug/export", (c) => {
  const w = ws(c);
  const t = w.tool(c.req.param("slug"));
  const files = w.bundle(t.slug);
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([k, b]) => [`${t.slug}/${k}`, strToU8(b)])));
  return c.body(zip as unknown as ArrayBuffer, 200, { "content-type": "application/zip", "content-disposition": `attachment; filename="${t.slug}-v${t.current}.zip"` });
});

app.onError((err, c) => {
  if (err instanceof RoteError) return c.json({ error: err.message, ...(err.issues ? { issues: err.issues } : {}) }, err.status as 400);
  if (err instanceof ImportError) return c.json({ error: err.message }, 400);
  console.error(err);
  return c.json({ error: "Something went wrong on the server. Your data is safe; try again." }, 500);
});

const DIST = join(APP_ROOT, "dist");
if (existsSync(join(DIST, "index.html"))) {
  app.use("/*", serveStatic({ root: DIST }));
  app.get("*", serveStatic({ path: join(DIST, "index.html") }));
}

let connector: ReturnType<typeof createConnector> | null = null;

/**
 * Start the app, API and MCP connector on one port. Used by `npm run dev`, `npm start` and `rote serve`.
 * FastMCP owns the HTTP server: it answers /mcp itself and hands every other request to Rote's app.
 */
export async function startServer(opts: { port?: number; quiet?: boolean } = {}) {
  if (opts.port) PORT = opts.port;
  const log = opts.quiet ? () => {} : console.log;
  log(`Rote home: ${home.dir} (active workspace: ${home.activeId})`);
  if (!opts.quiet) probeClaude().then((s) => console.log(`Claude: ${s.state} — ${s.detail}`));
  if (!LOOPBACK && !TOKEN) console.warn(`Warning: Rote is listening on ${HOST} without ROTE_TOKEN. Anyone who can reach it can read the imported chats.`);
  connector = createConnector(home, { requireToken: true });
  connector.server.getApp().all("*", (c) => app.fetch(c.req.raw));
  await connector.server.start({ transportType: "httpStream", httpStream: { host: HOST, port: PORT, endpoint: "/mcp" } });
  const shown = `http://${LOOPBACK ? "localhost" : HOST}:${PORT}`;
  log(`Rote on ${shown} · MCP connector ${shown}/mcp (${connector.library.tools().length} tools in your library)`);
  return { url: shown, stop: async () => { connector?.stop(); await connector?.server.stop(); } };
}
