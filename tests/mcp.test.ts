/**
 * The personal MCP connector, end to end: a real Rote server on a free port, the official MCP SDK
 * client over Streamable HTTP, and the REST routes. No model is configured; every answer comes from
 * the compiled tool.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ToolListChangedNotificationSchema } from "@modelcontextprotocol/sdk/types.js";
import { mkdtempSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "rote-mcp-"));
process.env.ROTE_HOME = dir;
delete process.env.ANTHROPIC_API_KEY;

const vat = JSON.stringify(
  [1200, 450, 980, 2300].map((n, i) => ({
    uuid: `vat-${i}`, name: "VAT", created_at: new Date(Date.UTC(2026, 0, 1 + i * 9)).toISOString(),
    chat_messages: [
      { sender: "human", text: `Invoice subtotal is R${n}. Add VAT at 15% and give me the total please` },
      { sender: "assistant", text: `VAT: R${(n * 0.15).toFixed(2)}. Total: R${(n * 1.15).toFixed(2)}` },
    ],
  })),
);
const spec = (slug: string, rate: number) => ({
  name: `VAT at ${rate}%`, slug, summary: "Adds VAT to a subtotal.",
  inputs: [{ name: "subtotal", label: "Subtotal", type: "number", required: true, choices: [], min: 0, help: "", example: 1200 }],
  params: [{ name: "vat_rate", label: "VAT rate (%)", type: "number", value: rate, evidence: [{ conversationId: "vat-0", quote: "Add VAT at 15%" }] }],
  rules: [{ id: "R1", kind: "check", severity: "warning", description: "Large invoice", when: "", assert: "subtotal < 2000", message: "Over 2000", evidence: [] }],
  outputs: [
    { name: "vat", label: "VAT", formula: "round(subtotal * vat_rate / 100, 2)", format: "currency" },
    { name: "total", label: "Total", formula: "round(subtotal + vat, 2)", format: "currency" },
  ],
  examples: [{ conversationId: "vat-0", note: "real", input: { subtotal: 1200 }, expected: { vat: 180, total: 1380 } }],
});

const freePort = () => new Promise<number>((res) => { const s = createServer().listen(0, "127.0.0.1", () => { const p = (s.address() as any).port; s.close(() => res(p)); }); });

let base = "";
let stop: () => Promise<void>;
let token = "";
let home: import("../src/core/home").Home;

beforeAll(async () => {
  const { Home } = await import("../src/core/home");
  const { Library } = await import("../src/core/library");
  home = new Home(dir);
  const w = home.workspace("mine");
  await w.importHistory(vat, { engine: "offline" });
  const opp = w.state.opportunities[0];
  await w.draft(opp.id, { spec: spec("vat-total", 15) });
  w.decide(opp.id, { R1: "approved" });
  await w.compile(opp.id);
  token = new Library(home).token();

  const { startServer } = await import("../src/server/app");
  const port = await freePort();
  const s = await startServer({ port, quiet: true });
  base = s.url;
  stop = s.stop;
}, 30_000);
afterAll(async () => { await stop?.(); });

const connect = async (auth = token) => {
  const c = new Client({ name: "rote-test", version: "1" });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: auth ? { authorization: `Bearer ${auth}` } : {} } }));
  return c;
};
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

describe("personal MCP connector", () => {
  it("keeps the token private to you", () => {
    expect(token).toMatch(/^rote_[\w-]{30,}$/);
    expect(statSync(join(dir, "secret.json")).mode & 0o777).toBe(0o600);
  });

  it("refuses MCP and REST without the token", async () => {
    await expect(connect("")).rejects.toThrow();
    await expect(connect("rote_wrongwrongwrongwrongwrongwrong")).rejects.toThrow();
    expect((await fetch(`${base}/v1/tools`)).status).toBe(401);
    expect((await post("/v1/tools/vat-total", { subtotal: 1 }, { authorization: "Bearer nope" })).status).toBe(401);
  });

  it("serves only tools you added to the library, and tells connected clients when that changes", async () => {
    const c = await connect();
    expect(c.getServerCapabilities()?.tools?.listChanged).toBe(true);
    const names = async () => (await c.listTools()).tools.map((t) => t.name).filter((n) => n !== "rote_library");
    expect(await names()).toEqual([]);

    let changed = 0;
    c.setNotificationHandler(ToolListChangedNotificationSchema, async () => { changed++; });
    const added = await post("/api/library", { slug: "vat-total" });
    expect(added.status).toBe(200);
    await new Promise((r) => setTimeout(r, 300));
    expect(changed).toBeGreaterThan(0);

    expect(await names()).toEqual(["vat-total"]);
    const tools = (await c.listTools()).tools.filter((t) => t.name === "vat-total");
    expect(tools[0].inputSchema).toMatchObject({ type: "object", required: ["subtotal"], properties: { subtotal: { type: "number" } } });
    expect(tools[0].annotations).toMatchObject({ readOnlyHint: true, idempotentHint: true });
    expect(tools[0].description).toMatch(/No AI runs/);
    await c.close();
  });

  it("runs the compiled tool deterministically, with checks and field errors", async () => {
    const c = await connect();
    const a = await c.callTool({ name: "vat-total", arguments: { subtotal: 2300 } });
    const b = await c.callTool({ name: "vat-total", arguments: { subtotal: 2300 } });
    expect(a.isError).toBeFalsy();
    expect(a.structuredContent).toMatchObject({ ok: true, result: { vat: 345, total: 2645 } });
    expect((a.structuredContent as any).checks[0]).toMatchObject({ id: "R1", passed: false, severity: "warning" });
    expect(a.structuredContent).toEqual(b.structuredContent);
    expect((a.content as any)[0].text).toContain("total: 2645");

    const bad = await c.callTool({ name: "vat-total", arguments: { subtotal: "a lot" } });
    expect(bad.isError).toBe(true);
    expect(bad.structuredContent).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR" } });
    await c.close();

    const runs = home.workspace("mine").state.runs.filter((r) => r.via === "mcp");
    expect(runs.length).toBe(3);
  });

  it("gives the same answers over REST", async () => {
    const auth = { authorization: `Bearer ${token}` };
    const list = await (await fetch(`${base}/v1/tools`, { headers: auth })).json();
    expect(list.tools.map((t: any) => t.name)).toEqual(["vat-total"]);
    const ok = await post("/v1/tools/vat-total", { subtotal: 1200 }, auth);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, result: { vat: 180, total: 1380 } });
    expect((await post("/v1/tools/vat-total", { subtotal: -5 }, auth)).status).toBe(422);
    expect((await post("/v1/tools/nope", {}, auth)).status).toBe(404);
  });

  it("serves a tool's new version after a rebuild and drops removed tools", async () => {
    const w = home.workspace("mine");
    const opp = w.state.opportunities[0];
    await w.draft(opp.id, { spec: spec("vat-total", 16) });
    w.decide(opp.id, { R1: "approved" });
    await w.compile(opp.id);
    await new Promise((r) => setTimeout(r, 2000)); // the connector notices changes made by other processes

    const c = await connect();
    const r = await c.callTool({ name: "vat-total", arguments: { subtotal: 1000 } });
    expect(r.structuredContent).toMatchObject({ result: { vat: 160 } });

    const listed = await c.callTool({ name: "rote_library", arguments: {} });
    expect(listed.structuredContent).toMatchObject({ tools: [{ name: "vat-total", version: 2 }] });

    expect((await post("/api/library/remove", { name: "vat-total" })).status).toBe(200);
    expect((await c.listTools()).tools.map((t) => t.name)).toEqual(["rote_library"]);
    await c.close();
  }, 15_000);

  it("rotating the token locks out the old one", async () => {
    const old = token;
    const res = await (await post("/api/library/token", {})).json();
    expect(res.token).not.toBe(old);
    expect((await fetch(`${base}/v1/tools`, { headers: { authorization: `Bearer ${old}` } })).status).toBe(401);
    expect((await fetch(`${base}/v1/tools`, { headers: { authorization: `Bearer ${res.token}` } })).status).toBe(200);
  });
});
