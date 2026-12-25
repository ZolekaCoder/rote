/**
 * Rote's core: one workspace on disk and every operation on it.
 *
 * The web server, the `rote` CLI and the Claude Code skill all call this module;
 * none of them reimplements import, discovery, drafting, grounding, compiling,
 * testing, running or exporting. Design-time intelligence is pluggable:
 *   - "offline": built-in task templates + similarity clustering (no model)
 *   - "claude":  the Anthropic API (needs credentials)
 *   - an external spec: written by any agent (e.g. Claude Code via the skill) and
 *     put through exactly the same grounding, checking, approval and tests.
 */
import { z } from "zod";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import { claudeStatus, describeClaudeError, discoverWithClaude, DiscoveryZ, synthesizeWithClaude } from "../discovery/claude";
import { groundSpec, Grounding } from "../discovery/ground";
import { buildOpportunity, discoverOffline, monthsSpanned, Opportunity, synthesizeOffline } from "../discovery/offline";
import { Conversation, parseImport } from "../discovery/parse";
import { CompileError, compileSpec } from "../engine/compile";
import { loadModule, ToolModule } from "../engine/load";
import { checkSpec, Spec, SpecIssue, SpecZ } from "../engine/spec";
import { exportTestFile, generateTests, runTests, TestReport } from "../engine/testgen";
import { exportBundle } from "./bundle";
import { Provenance, ProvRecord } from "./provenance";

export type Engine = "auto" | "offline" | "claude";
export type Step = (i: number, label?: string) => void;

export interface Draft {
  oppId: string;
  spec: Spec;
  engine: "claude" | "offline" | "external";
  repairs: number;
  grounding?: Grounding;
  createdAt: string;
  updatedAt: string;
}
export interface ToolVersion {
  version: number;
  spec: Spec;
  compiledAt: string;
  sourceHash: string;
  opsUsed: string[];
  report: TestReport;
  /** Relative to the workspace folder. */
  dir: string;
}
export interface Tool { id: string; slug: string; oppId: string; name: string; summary: string; current: number; versions: ToolVersion[] }
export interface Run { id: string; slug: string; version: number; via: "app" | "api" | "cli" | "mcp" | "rest"; at: string; ms: number; input: unknown; output: any }
export interface WorkspaceInfo { name: string; source: "sample" | "upload" | "paste"; importedAt: string; engine: "claude" | "offline"; months: number }

export interface State {
  workspace: WorkspaceInfo | null;
  opportunities: Opportunity[];
  drafts: Record<string, Draft>;
  tools: Tool[];
  runs: Run[];
  serials: { run: number; tool: number };
  provenance: ProvRecord[];
}
const empty = (): State => ({ workspace: null, opportunities: [], drafts: {}, tools: [], runs: [], serials: { run: 1200, tool: 0 }, provenance: [] });
const now = () => new Date().toISOString();

export class RoteError extends Error {
  constructor(message: string, public status = 400, public issues?: SpecIssue[]) {
    super(message);
  }
}

/** What `rote group` accepts: Claude's discovery shape, plus "extends" to grow an existing suggestion. */
const GroupsZ = z.object({
  tasks: z.array(DiscoveryZ.shape.tasks.element.extend({ extends: z.string().optional() })),
});

export class Workspace {
  state: State = empty();
  conversations: Conversation[] = [];
  readonly prov: Provenance;
  private mtime = 0;
  private convMtime = 0;
  private modules = new Map<string, ToolModule>();

  constructor(public readonly dir: string, public readonly id: string) {
    mkdirSync(dir, { recursive: true });
    this.prov = new Provenance(() => this.state.provenance);
    this.load();
  }

  private get file() { return join(this.dir, "store.json"); }
  private get convFile() { return join(this.dir, "conversations.json"); }
  abs(rel: string) { return isAbsolute(rel) ? rel : join(this.dir, rel); }

  load() {
    if (existsSync(this.file)) {
      try {
        const raw = JSON.parse(readFileSync(this.file, "utf8"));
        // Older single-file stores kept conversations inline.
        if (Array.isArray(raw.conversations)) {
          this.conversations = raw.conversations;
          delete raw.conversations;
        }
        this.state = { ...empty(), ...raw };
        // Older stores kept absolute paths; tools are always under generated/<slug>/v<n> here.
        for (const t of this.state.tools) for (const v of t.versions) {
          if (!isAbsolute(v.dir)) continue;
          const i = v.dir.lastIndexOf(`${sep}generated${sep}`);
          v.dir = v.dir.startsWith(this.dir) ? relative(this.dir, v.dir) : i >= 0 ? v.dir.slice(i + 1) : v.dir;
        }
      } catch {
        this.state = empty();
      }
      this.mtime = statSync(this.file).mtimeMs;
    }
    if (existsSync(this.convFile)) {
      try { this.conversations = JSON.parse(readFileSync(this.convFile, "utf8")); } catch { this.conversations = []; }
      this.convMtime = statSync(this.convFile).mtimeMs;
    }
  }

  /** Another process (the CLI, or the app) may have written the workspace: pick that up. */
  refresh() {
    const m = existsSync(this.file) ? statSync(this.file).mtimeMs : 0;
    const cm = existsSync(this.convFile) ? statSync(this.convFile).mtimeMs : 0;
    if (m !== this.mtime || cm !== this.convMtime) {
      this.load();
      this.modules.clear();
    }
  }

  private write(file: string, data: unknown) {
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(data));
    renameSync(tmp, file);
    return statSync(file).mtimeMs;
  }
  save() { this.mtime = this.write(this.file, this.state); }
  private saveConversations() { this.convMtime = this.write(this.convFile, this.conversations); }

  reset() {
    this.state = empty();
    this.conversations = [];
    this.modules.clear();
    this.save();
    this.saveConversations();
  }

  private useClaude(engine: Engine) {
    if (engine === "offline") return false;
    const ready = claudeStatus().state === "ready";
    if (engine === "claude" && !ready) throw new RoteError(`Claude isn't available: ${claudeStatus().detail}`, 409);
    return ready;
  }

  // ---------- import + discovery ----------
  async importHistory(raw: string, opts: { engine?: Engine; name?: string; sample?: boolean; step?: Step; note?: (n: string) => void } = {}) {
    const step = opts.step ?? (() => {});
    const convs = parseImport(raw);
    step(0, `Read ${convs.length} conversations, ${convs.reduce((n, x) => n + x.messages.length, 0)} messages`);
    step(1);
    const wantClaude = this.useClaude(opts.engine ?? "auto");
    let opps: Opportunity[];
    let engine: "claude" | "offline" = "offline";
    if (wantClaude) {
      try {
        opps = await discoverWithClaude(convs);
        engine = "claude";
      } catch (e) {
        opts.note?.(`${describeClaudeError(e)}, so Rote used offline discovery instead.`);
        opps = discoverOffline(convs);
      }
    } else opps = discoverOffline(convs);
    step(2);
    const trimmed = raw.trimStart();
    this.state.workspace = {
      name: opts.sample ? "Kettle & Crumb (synthetic sample)" : opts.name || "Imported history",
      source: opts.sample ? "sample" : trimmed.startsWith("[") || trimmed.startsWith("{") ? "upload" : "paste",
      importedAt: now(),
      engine,
      months: Math.round(monthsSpanned(convs) * 10) / 10,
    };
    this.conversations = convs;
    this.state.opportunities = opps;
    this.state.drafts = {};
    const imp = this.prov.activity("import", { engine, conversations: convs.length, source: this.state.workspace.source });
    // Counts only: offline names quote the chats, and provenance ships with exported tools.
    for (const o of opps) this.prov.entity(`opportunity:${o.id}`, "Opportunity", { count: o.count, foundBy: o.foundBy }, { generatedBy: imp, derivedFrom: o.conversationIds.map((id) => `conversation:${id}`) });
    this.saveConversations();
    this.save();
    return { conversations: convs.length, opportunities: opps.length, automatable: opps.filter((o) => o.automatable).length, engine };
  }

  /**
   * Groups found by an agent outside Rote (e.g. Claude Code via the skill), in the same shape the
   * Claude discovery step returns. Ids must exist and each group needs 3+ chats. They are added
   * alongside what offline discovery found; a chat moves to the agent's group.
   */
  addGroups(input: unknown) {
    const parsed = GroupsZ.safeParse(input);
    if (!parsed.success) throw new RoteError(`Groups must look like {"tasks":[{"name","conversation_ids","automatable","why"}]}: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
    const byId = new Map(this.conversations.map((c) => [c.id, c]));
    const unknown = parsed.data.tasks.flatMap((t) => t.conversation_ids).filter((id) => !byId.has(id));
    if (unknown.length) throw new RoteError(`Unknown conversation ids: ${[...new Set(unknown)].slice(0, 8).join(", ")}`);
    let serial = Math.max(40, ...this.state.opportunities.map((o) => Number(o.id.slice(4)) || 0));
    const added: Opportunity[] = [];
    for (const t of parsed.data.tasks) {
      if (t.extends) {
        // Add chats to a suggestion that already exists, instead of making a near-duplicate.
        const target = this.opportunity(t.extends);
        if (this.state.drafts[target.id] || this.state.tools.some((x) => x.oppId === target.id)) throw new RoteError(`${target.id} already has a draft; group its new chats separately`);
        const ids = [...new Set([...target.conversationIds, ...t.conversation_ids])];
        const rebuilt = buildOpportunity(Number(target.id.slice(4)), target.key, t.name || target.name, ids.map((id) => byId.get(id)!), this.conversations, t.automatable ?? target.automatable, t.why || target.why, "external");
        this.state.opportunities = this.state.opportunities.map((x) => (x.id === target.id ? rebuilt : x));
        added.push(rebuilt);
        continue;
      }
      const members = [...new Set(t.conversation_ids)].map((id) => byId.get(id)!);
      if (members.length < 3) continue;
      const o = buildOpportunity(++serial, `external-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`, t.name, members, this.conversations, t.automatable, t.why, "external");
      const ids = new Set(o.conversationIds);
      for (const other of this.state.opportunities) {
        if (this.state.drafts[other.id] || this.state.tools.some((x) => x.oppId === other.id)) continue;
        other.conversationIds = other.conversationIds.filter((id) => !ids.has(id));
        other.count = other.conversationIds.length;
      }
      this.state.opportunities = this.state.opportunities.filter((x) => x.count >= 3 || this.state.drafts[x.id] || this.state.tools.some((y) => y.oppId === x.id));
      this.state.opportunities.push(o);
      added.push(o);
    }
    const act = this.prov.activity("group", { engine: "external", groups: added.length });
    for (const o of added) this.prov.entity(`opportunity:${o.id}`, "Opportunity", { count: o.count, foundBy: "external" }, { generatedBy: act, derivedFrom: o.conversationIds.map((id) => `conversation:${id}`) });
    this.save();
    return added;
  }

  opportunity(id: string) {
    const o = this.state.opportunities.find((x) => x.id === id || x.key === id);
    if (!o) throw new RoteError(`No suggestion called ${id}`, 404);
    return o;
  }

  // ---------- drafting ----------
  /** Draft a spec with the offline templates, Claude, or a spec written elsewhere (external). */
  async draft(oppId: string, opts: { engine?: Engine; spec?: unknown; step?: Step; note?: (n: string) => void } = {}): Promise<Draft> {
    const opp = this.opportunity(oppId);
    const step = opts.step ?? (() => {});
    if (opp.automatable === false && !opts.spec) throw new RoteError("This task needs judgment each time, so Rote won't turn it into a tool.", 409);
    step(1);
    let spec: Spec | null = null;
    let engine: Draft["engine"] = "offline";
    let repairs = 0;
    if (opts.spec !== undefined) {
      const parsed = SpecZ.safeParse(opts.spec);
      if (!parsed.success) throw new RoteError(`The spec is malformed: ${parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
      spec = { ...parsed.data, rules: parsed.data.rules.map((r) => ({ ...r, status: "proposed" as const })) };
      engine = "external";
    } else if (this.useClaude(opts.engine ?? "auto")) {
      try {
        const r = await synthesizeWithClaude(opp, this.conversations, (m) => step(1, m));
        spec = r.spec;
        repairs = r.repairs;
        engine = "claude";
      } catch (e) {
        opts.note?.(`${describeClaudeError(e)}; drafted offline instead.`);
      }
    }
    if (!spec) spec = synthesizeOffline(opp, this.conversations);
    if (!spec) throw new RoteError("Offline mode has no template for this task. Connect Claude, or write the spec with an agent (rote draft --spec).", 422);
    step(2);
    // Every spec, whoever wrote it, may only cite what is really in the chats.
    const grounding = groundSpec(spec, this.conversations);
    spec.rules.forEach((r) => (r.status = "proposed"));
    const taken = new Set(this.state.tools.filter((t) => t.oppId !== opp.id).map((t) => t.slug));
    let slug = spec.slug, n = 2;
    while (taken.has(slug)) slug = `${spec.slug}-${n++}`;
    spec.slug = slug;
    const d: Draft = { oppId: opp.id, spec, engine, repairs, grounding, createdAt: now(), updatedAt: now() };
    this.state.drafts[opp.id] = d;
    // Counts only: the notes quote the chats, and provenance must not carry chat text.
    const { notes: _notes, ...counts } = grounding;
    const act = this.prov.activity("draft", { engine, repairs, ...counts });
    this.prov.entity(`draft:${opp.id}@${d.createdAt}`, "Spec", { slug, rules: spec.rules.length, examples: spec.examples.length }, { generatedBy: act, derivedFrom: [`opportunity:${opp.id}`, ...spec.examples.map((e) => `conversation:${e.conversationId}`)] });
    this.save();
    return d;
  }

  getDraft(oppId: string) {
    const d = this.state.drafts[oppId];
    if (!d) throw new RoteError("No draft yet", 404);
    return { ...d, issues: checkSpec(d.spec).issues };
  }

  /** Replace the draft (edits from the app). Changed formulas need approving again. */
  saveDraft(oppId: string, specIn: unknown, reapprove = false, by: "person" | "cli" = "person") {
    const d = this.state.drafts[oppId];
    if (!d) throw new RoteError("No draft yet", 404);
    const parsed = SpecZ.safeParse(specIn);
    if (!parsed.success) throw new RoteError(`The spec is malformed: ${parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
    const statuses = new Map<string, any>(((specIn as any)?.rules ?? []).map((r: any) => [r.id, r.status]));
    const spec: Spec = { ...parsed.data, rules: parsed.data.rules.map((r) => ({ ...r, status: ["approved", "rejected", "proposed"].includes(statuses.get(r.id)) ? statuses.get(r.id) : "proposed" })) };
    const prev = new Map(d.spec.rules.map((r) => [r.id, r]));
    for (const r of spec.rules) {
      const p = prev.get(r.id);
      if (p && r.status === "approved" && p.status === "approved" && (p.assert !== r.assert || p.when !== r.when) && !reapprove) r.status = "proposed";
    }
    for (const r of spec.rules) {
      const p = prev.get(r.id);
      if (r.status !== (p?.status ?? "proposed") && r.status !== "proposed") this.prov.activity(r.status === "approved" ? "approve-rule" : "reject-rule", { opp: oppId, rule: r.id, description: r.description }, by);
    }
    d.spec = spec;
    d.updatedAt = now();
    this.save();
    return this.getDraft(oppId);
  }

  /** Keep or leave out rules by id (the CLI's way to approve). */
  decide(oppId: string, decisions: Record<string, "approved" | "rejected">, by: "person" | "cli" = "cli") {
    const d = this.state.drafts[oppId];
    if (!d) throw new RoteError("No draft yet", 404);
    const spec = JSON.parse(JSON.stringify(d.spec)) as Spec;
    for (const [id, st] of Object.entries(decisions)) {
      const r = spec.rules.find((x) => x.id === id);
      if (!r) throw new RoteError(`No rule ${id}. Rules: ${spec.rules.map((x) => x.id).join(", ")}`, 404);
      r.status = st;
    }
    return this.saveDraft(oppId, spec, true, by);
  }

  // ---------- compile + test ----------
  async compile(oppId: string) {
    const opp = this.opportunity(oppId);
    const d = this.state.drafts[opp.id];
    if (!d) throw new RoteError("Draft a spec first", 404);
    let tool = this.state.tools.find((t) => t.oppId === opp.id);
    const version = tool ? Math.max(...tool.versions.map((v) => v.version)) + 1 : 1;
    let artifact;
    try {
      artifact = compileSpec(d.spec, version);
    } catch (e) {
      if (e instanceof CompileError) throw new RoteError("The spec can't compile yet", 422, e.issues);
      throw e;
    }
    const rel = join("generated", d.spec.slug, `v${version}`);
    const dir = this.abs(rel);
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
    const ver: ToolVersion = { version, spec: JSON.parse(JSON.stringify(d.spec)), compiledAt: now(), sourceHash: artifact.sourceHash, opsUsed: artifact.opsUsed, report, dir: rel };
    if (!tool) {
      tool = { id: `TL-${String(++this.state.serials.tool).padStart(4, "0")}`, slug: d.spec.slug, oppId: opp.id, name: d.spec.name, summary: d.spec.summary, current: version, versions: [ver] };
      this.state.tools.push(tool);
    } else {
      tool.versions.push(ver);
      tool.current = version;
      tool.name = d.spec.name;
      tool.summary = d.spec.summary;
    }
    this.modules.set(`${tool.slug}@${version}`, mod);
    const c = this.prov.activity("compile", { slug: tool.slug, version, sourceHash: artifact.sourceHash });
    this.prov.entity(`tool:${tool.slug}@${version}`, "Tool", { sourceHash: artifact.sourceHash, opsUsed: artifact.opsUsed.join(" ") }, { generatedBy: c, derivedFrom: [`draft:${opp.id}@${d.createdAt}`] });
    const t = this.prov.activity("test", { total: report.total, passed: report.passed, failed: report.failed, disagreements: report.disagreements, fuzzSeed: report.fuzz.seed });
    this.prov.entity(`report:${tool.slug}@${version}`, "TestReport", { passed: report.passed, total: report.total }, { generatedBy: t, derivedFrom: [`tool:${tool.slug}@${version}`] });
    this.save();
    return { slug: tool.slug, version, report };
  }

  tool(slug: string) {
    const t = this.state.tools.find((x) => x.slug === slug);
    if (!t) throw new RoteError(`No tool called ${slug}`, 404);
    return t;
  }
  version(t: Tool, v = t.current) { return t.versions.find((x) => x.version === v)!; }
  read(t: Tool, file: string, v = t.current) {
    const p = join(this.abs(this.version(t, v).dir), file);
    return existsSync(p) ? readFileSync(p, "utf8") : "";
  }

  async module(t: Tool, version = t.current) {
    const key = `${t.slug}@${version}`;
    let m = this.modules.get(key);
    if (!m) {
      const file = join(this.abs(this.version(t, version).dir), "tool.mjs");
      m = await loadModule(readFileSync(file, "utf8"), file);
      this.modules.set(key, m);
    }
    return m;
  }

  /** Run the compiled tool. Previews (live results while typing) are not logged. */
  async run(slug: string, input: unknown, via: Run["via"], preview = false): Promise<Run> {
    const t = this.tool(slug);
    const mod = await this.module(t);
    const t0 = performance.now();
    const output = mod.run(input);
    const ms = Math.round((performance.now() - t0) * 1000) / 1000;
    if (preview) return { id: "", slug, version: t.current, via, at: now(), ms, input, output };
    const run: Run = { id: `RUN-${String(++this.state.serials.run).padStart(6, "0")}`, slug, version: t.current, via, at: now(), ms, input, output };
    this.state.runs.push(run);
    if (this.state.runs.length > 2000) this.state.runs.splice(0, this.state.runs.length - 2000);
    this.save();
    return run;
  }

  /** Everything needed to run the tool elsewhere, as file name -> contents. */
  bundle(slug: string) {
    const t = this.tool(slug);
    const v = this.version(t);
    return exportBundle(t, v, (f) => this.read(t, f), this.prov.toJsonLd(`report:${t.slug}@${v.version}`));
  }
}
