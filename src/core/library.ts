/**
 * Your tool library: the approved, built tools you chose to use from other AI apps.
 *
 *   $ROTE_HOME/library.json   { "tools": [{ "name", "workspace", "slug", "addedAt" }] }
 *   $ROTE_HOME/secret.json    { "token": "rote_…" }   (mode 0600; never sent anywhere by Rote)
 *
 * One library per person, across workspaces. The MCP connector and the /v1 REST API both serve
 * exactly this list, always at each tool's current version, so a client connected once picks up
 * new tools as they are added (when it refreshes its tool list).
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Home } from "./home";
import { RoteError, Tool, Workspace } from "./workspace";

export interface LibraryEntry { name: string; workspace: string; slug: string; addedAt: string }
export interface LibraryTool extends LibraryEntry {
  tool: Tool;
  version: number;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /** Changes whenever what a client sees for this tool changes (new version, rename). */
  signature: string;
}

/** MCP tool names: letters, digits, _ and -, at most 64 (what clients such as Claude accept). */
export const TOOL_NAME = /^[a-zA-Z0-9_-]{1,64}$/;

function writeAtomic(file: string, body: string, mode?: number) {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, body, mode ? { mode } : undefined);
  renameSync(tmp, file);
  if (mode) chmodSync(file, mode);
}

export class Library {
  constructor(private home: Home) {}

  private get file() { return join(this.home.dir, "library.json"); }
  private get secretFile() { return join(this.home.dir, "secret.json"); }

  entries(): LibraryEntry[] {
    try {
      const d = JSON.parse(readFileSync(this.file, "utf8"));
      return Array.isArray(d.tools) ? d.tools.filter((e: any) => e && TOOL_NAME.test(e.name) && typeof e.slug === "string" && typeof e.workspace === "string") : [];
    } catch {
      return [];
    }
  }
  private save(tools: LibraryEntry[]) { writeAtomic(this.file, JSON.stringify({ tools }, null, 2)); }

  /** For cheap change detection by long-running servers. */
  mtime() { try { return statSync(this.file).mtimeMs; } catch { return 0; } }

  has(workspace: string, slug: string) { return this.entries().some((e) => e.workspace === workspace && e.slug === slug); }

  add(workspace: string, slug: string, name = slug): LibraryEntry {
    const w = this.home.workspace(workspace);
    w.tool(slug); // throws if there is no built tool by that name
    if (!TOOL_NAME.test(name)) throw new RoteError(`Library names are letters, digits, "-" and "_", up to 64 characters (got "${name.slice(0, 70)}")`);
    if (name === "rote_library") throw new RoteError(`"rote_library" is reserved for the list of your tools. Give this one another name.`);
    const list = this.entries();
    const same = list.find((e) => e.workspace === workspace && e.slug === slug);
    if (same) return same;
    const clash = list.find((e) => e.name === name);
    if (clash) throw new RoteError(`Your library already has a tool called "${name}" (from the ${clash.workspace} workspace). Give this one another name.`, 409);
    const entry = { name, workspace, slug, addedAt: new Date().toISOString() };
    this.save([...list, entry]);
    return entry;
  }

  remove(name: string) {
    const list = this.entries();
    if (!list.some((e) => e.name === name)) throw new RoteError(`No tool called "${name}" in your library`, 404);
    this.save(list.filter((e) => e.name !== name));
  }

  /** Library entries with their current tool. Entries whose tool no longer exists are skipped. */
  tools(): LibraryTool[] {
    const out: LibraryTool[] = [];
    for (const e of this.entries()) {
      let w: Workspace, t: Tool;
      try {
        w = this.home.workspace(e.workspace);
        t = w.tool(e.slug);
      } catch {
        continue;
      }
      const v = w.version(t);
      const spec = v.spec;
      const inputSchema = JSON.parse(w.read(t, "input.schema.json"));
      delete inputSchema.$schema;
      delete inputSchema.$id;
      const rules = spec.rules.filter((r) => r.status === "approved");
      const description = [
        spec.summary,
        `Deterministic: a compiled program built by Rote from ${e.workspace === "example" ? "example" : "your"} chats and approved rules. No AI runs when you call it, and the same input always gives the same output.`,
        spec.params.length ? `Settings: ${spec.params.map((p) => `${p.label} = ${Array.isArray(p.value) ? p.value.join(", ") : p.value}`).join("; ")}.` : "",
        spec.outputs.length ? `Returns: ${spec.outputs.map((o) => o.label).join(", ")}.` : "",
        rules.length ? `Checks: ${rules.map((r) => r.description).join("; ")}.` : "",
      ].filter(Boolean).join("\n");
      const signature = createHash("sha256").update(JSON.stringify([e.name, e.workspace, e.slug, t.current, v.sourceHash])).digest("hex").slice(0, 16);
      out.push({ ...e, tool: t, version: t.current, title: spec.name, description, inputSchema, signature });
    }
    return out;
  }

  /** Run a library tool by its library name. Pure compiled code: no model, no network. */
  async run(name: string, input: unknown, via: "mcp" | "rest") {
    const e = this.entries().find((x) => x.name === name);
    if (!e) throw new RoteError(`No tool called "${name}" in your library`, 404);
    return this.home.workspace(e.workspace).run(e.slug, input, via);
  }

  // ---------- the personal token for /mcp and /v1 ----------

  token(): string {
    try {
      const t = JSON.parse(readFileSync(this.secretFile, "utf8")).token;
      if (typeof t === "string" && t.startsWith("rote_") && t.length > 30) return t;
    } catch {}
    return this.rotate();
  }
  rotate(): string {
    const t = `rote_${randomBytes(24).toString("base64url")}`;
    writeAtomic(this.secretFile, JSON.stringify({ token: t, createdAt: new Date().toISOString() }, null, 2), 0o600);
    return t;
  }
  /** Constant-time check of an Authorization header value. */
  checkBearer(header: string | null | undefined): boolean {
    const m = /^Bearer\s+(\S+)$/i.exec(header ?? "");
    if (!m) return false;
    const a = Buffer.from(m[1]);
    const b = Buffer.from(existsSync(this.secretFile) ? this.token() : this.rotate());
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
