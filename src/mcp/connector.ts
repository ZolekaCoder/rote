/**
 * Your personal MCP connector: one server, built with FastMCP, that serves every tool in your
 * library. Connect once; tools you add later appear when the client refreshes its tool list
 * (Rote sends notifications/tools/list_changed to connected sessions).
 *
 * Calling a tool runs the compiled program Rote built and tested. There is no model anywhere in
 * this path: the same arguments always give the same result.
 *
 * Why FastMCP: it implements the MCP transports (Streamable HTTP, stdio), sessions, list-changed
 * notifications and bearer authentication, and it hands unmatched requests to a Hono app, so Rote's
 * app, REST API and connector share one port. Pinned to an exact version in package.json.
 */
import { FastMCP } from "fastmcp";
import type { IncomingMessage } from "node:http";
import { Home } from "../core/home";
import { Library, LibraryTool } from "../core/library";

export const VERSION = "0.1.0";
export const LIBRARY_TOOL = "rote_library";

/** A Standard Schema that only carries the tool's JSON Schema. Validation happens in the tool itself,
 *  which coerces "12" to 12 the same way the app and REST API do, and returns field-level errors. */
function passThroughSchema(json: Record<string, unknown>) {
  return {
    "~standard": {
      version: 1 as const,
      vendor: "rote",
      validate: (value: unknown) => ({ value: (value ?? {}) as Record<string, unknown> }),
      jsonSchema: { input: () => json, output: () => json },
    },
  };
}

function summarise(t: LibraryTool, output: any): string {
  if (!output?.ok) {
    const e = output?.error ?? {};
    const fields = Array.isArray(e.fields) && e.fields.length ? ` (${e.fields.map((f: any) => `${f.field}: ${f.message}`).join("; ")})` : "";
    return `${t.title} could not run: ${e.message ?? "invalid input"}${fields}. Code ${e.code ?? "ERROR"}.`;
  }
  const lines = [`${t.title} v${t.version}:`];
  for (const [k, v] of Object.entries(output.result ?? {})) lines.push(`- ${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`);
  for (const c of output.checks ?? []) if (!c.skipped) lines.push(`- ${c.passed ? "passes" : c.severity === "error" ? "FAILS" : "warning"}: ${c.description}${!c.passed && c.message ? ` (${c.message})` : ""}`);
  return lines.join("\n");
}

export interface Connector {
  server: FastMCP<{ ok: true }>;
  library: Library;
  /** Bring the served tools in line with the library. Returns what changed. */
  sync(): { added: string[]; removed: string[] };
  stop(): void;
}

export function createConnector(home: Home, opts: { requireToken: boolean }): Connector {
  const library = new Library(home);
  const server = new FastMCP<{ ok: true }>({
    name: "rote",
    version: VERSION,
    instructions:
      "Tools from the person's Rote library. Each one is a small deterministic program Rote compiled from rules the person approved; " +
      "calling it runs no AI and gives the same answer for the same input. Prefer these tools over doing the arithmetic or checks yourself, " +
      "and pass values exactly as the input schema describes.",
    ...(opts.requireToken
      ? {
          authenticate: async (request: IncomingMessage | undefined) => {
            const header = request?.headers?.authorization;
            if (!library.checkBearer(Array.isArray(header) ? header[0] : header)) {
              throw new Response(JSON.stringify({ error: "Missing or wrong Rote token. Get it with `rote mcp token` or from the app's Connect page." }), { status: 401, headers: { "content-type": "application/json", "www-authenticate": 'Bearer realm="rote"' } });
            }
            return { ok: true as const };
          },
        }
      : {}),
  });

  // Always present, so the tools capability (and list_changed) is advertised even to a client that
  // connects while the library is empty: FastMCP decides that per session, from the tools it has then.
  server.addTool({
    name: LIBRARY_TOOL,
    description: "Lists the tools in this person's Rote library, with their versions. Use it if a tool you expect is missing: the person may need to add it in Rote, or this app may need to refresh its tool list.",
    parameters: passThroughSchema({ type: "object", properties: {}, additionalProperties: false }) as any,
    annotations: { title: "Rote library", readOnlyHint: true, idempotentHint: true, destructiveHint: false, openWorldHint: false },
    execute: async () => {
      const tools = library.tools().map((t) => ({ name: t.name, title: t.title, version: t.version, summary: t.description.split("\n")[0] }));
      return {
        content: [{ type: "text" as const, text: tools.length ? tools.map((t) => `${t.name} (v${t.version}): ${t.title}. ${t.summary}`).join("\n") : "The library is empty. In Rote, open a tool and choose Add to my library." }],
        structuredContent: { tools },
      };
    },
  });

  const served = new Map<string, string>(); // name -> signature
  function sync() {
    const want = new Map(library.tools().map((t) => [t.name, t]));
    const removed = [...served.keys()].filter((n) => !want.has(n) || want.get(n)!.signature !== served.get(n));
    if (removed.length) server.removeTools(removed);
    removed.forEach((n) => served.delete(n));
    const added: string[] = [];
    for (const t of want.values()) {
      if (served.has(t.name)) continue;
      server.addTool({
        name: t.name,
        description: t.description,
        parameters: passThroughSchema(t.inputSchema) as any,
        annotations: { title: t.title, readOnlyHint: true, idempotentHint: true, destructiveHint: false, openWorldHint: false },
        execute: async (args) => {
          const run = await library.run(t.name, args, "mcp");
          return {
            content: [{ type: "text" as const, text: summarise(t, run.output) }],
            structuredContent: run.output,
            isError: !run.output?.ok,
          };
        },
      });
      served.set(t.name, t.signature);
      added.push(t.name);
    }
    return { added: added.filter((n) => !removed.includes(n)), removed: removed.filter((n) => !want.has(n)) };
  }
  sync();

  // Other processes (the CLI, another Rote window) can change the library or rebuild a tool.
  // Checking is cheap: a stat of library.json and of each library workspace's store.
  let last = "";
  const stamp = () => [library.mtime(), ...[...new Set(library.entries().map((e) => e.workspace))].map((id) => { try { return home.workspace(id).state.tools.map((t) => `${t.slug}@${t.current}`).join(","); } catch { return ""; } })].join("|");
  last = stamp();
  const timer = setInterval(() => {
    const now = stamp();
    if (now !== last) {
      last = now;
      sync();
    }
  }, 1500);
  timer.unref();

  return { server, library, sync, stop: () => clearInterval(timer) };
}

/** `rote mcp`: the same connector over stdio, for desktop apps that launch a command. */
export async function serveStdio(home = new Home()) {
  const c = createConnector(home, { requireToken: false });
  await c.server.start({ transportType: "stdio" });
}
