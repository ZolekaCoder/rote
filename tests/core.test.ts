import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO, Home } from "../src/core/home";

const sample = readFileSync("data/sample/conversations.json", "utf8");
const fresh = () => new Home(mkdtempSync(join(tmpdir(), "rote-home-")));

const vat = JSON.stringify(
  [1200, 450, 980, 2300].map((n, i) => ({
    uuid: `vat-${i}`,
    name: "VAT",
    created_at: new Date(Date.UTC(2026, 0, 1 + i * 9)).toISOString(),
    chat_messages: [
      { sender: "human", text: `Invoice subtotal is R${n}. Add VAT at 15% and give me the total please` },
      { sender: "assistant", text: `VAT: R${(n * 0.15).toFixed(2)}. Total: R${(n * 1.15).toFixed(2)}` },
    ],
  })),
);
const vatSpec = {
  name: "VAT invoice total", slug: "vat-invoice-total", summary: "Adds VAT.",
  inputs: [{ name: "subtotal", label: "Subtotal", type: "number", required: true, choices: [], min: 0, help: "", example: 1200 }],
  params: [{ name: "vat_rate", label: "VAT rate (%)", type: "number", value: 15, evidence: [{ conversationId: "vat-0", quote: "Add VAT at 15%" }] }],
  rules: [{ id: "R1", kind: "precondition", severity: "error", description: "Subtotal is not negative", when: "", assert: "subtotal >= 0", message: "Negative", evidence: [] }],
  outputs: [
    { name: "vat", label: "VAT", formula: "round(subtotal * vat_rate / 100, 2)", format: "currency" },
    { name: "total", label: "Total", formula: "round(subtotal + vat, 2)", format: "currency" },
  ],
  examples: [
    { conversationId: "vat-0", note: "real", input: { subtotal: 1200 }, expected: { vat: 180, total: 1380 } },
    { conversationId: "vat-1", note: "invented", input: { subtotal: 777 }, expected: { total: 893.55 } },
  ],
};

describe("workspaces", () => {
  it("keep the example and your own chats apart", async () => {
    const home = fresh();
    await home.workspace(DEMO).importHistory(sample, { engine: "offline", sample: true });
    await home.workspace("mine").importHistory(vat, { engine: "offline" });
    expect(home.workspace(DEMO).conversations).toHaveLength(312);
    expect(home.workspace("mine").conversations).toHaveLength(4);
    // a second process opening the same home sees the same data
    expect(new Home(home.dir).workspace("mine").conversations).toHaveLength(4);
  });

  it("rejects workspace names that could escape the home folder", () => {
    expect(() => fresh().workspace("../etc")).toThrow(/Workspace names/);
  });
});

describe("an agent-written spec goes through the same gates", () => {
  it("is grounded, approved, built, tested and traceable", async () => {
    const w = fresh().workspace("mine");
    await w.importHistory(vat, { engine: "offline" });
    const opp = w.state.opportunities[0];
    expect(opp.automatable).toBe(null); // offline can group it but can't judge it

    const d = await w.draft(opp.id, { spec: vatSpec });
    expect(d.engine).toBe("external");
    expect(d.spec.examples.map((e) => e.note)).toEqual(["real"]);
    expect(d.grounding).toMatchObject({ examplesDropped: 1 });
    expect(d.spec.rules.every((r) => r.status === "proposed")).toBe(true);

    await expect(w.compile(opp.id)).rejects.toThrow(/can't compile/);
    w.decide(opp.id, { R1: "approved" });
    const built = await w.compile(opp.id);
    expect(built.report.failed).toBe(0);

    const run = await w.run(built.slug, { subtotal: 640 }, "cli");
    expect(run.output).toMatchObject({ ok: true, result: { vat: 96, total: 736 } });

    const lineage = w.prov.lineage(`report:${built.slug}@1`).map((r) => `${r.type}/${r.agent ?? ""}`);
    expect(lineage).toEqual(expect.arrayContaining(["import/rote", "Opportunity/", "draft/external-agent", "Spec/", "approve-rule/cli", "compile/rote", "Tool/", "test/rote", "TestReport/"]));

    const bundle = w.bundle(built.slug);
    expect(Object.keys(bundle)).toEqual(expect.arrayContaining(["tool.mjs", "tool.test.mjs", "server.mjs", "openapi.json", "provenance.jsonld"]));
    const prov = JSON.parse(bundle["provenance.jsonld"]);
    expect(prov["@context"].prov).toBe("http://www.w3.org/ns/prov#");
    expect(JSON.stringify(prov)).not.toContain("Invoice subtotal is"); // chat text stays private
  });

  it("refuses a malformed spec with a readable reason", async () => {
    const w = fresh().workspace("mine");
    await w.importHistory(vat, { engine: "offline" });
    await expect(w.draft(w.state.opportunities[0].id, { spec: { name: "x" } })).rejects.toThrow(/malformed/);
  });
});

describe("agent grouping (rote group)", () => {
  it("adds valid groups, moves chats out of offline groups, and rejects unknown ids", async () => {
    const w = fresh().workspace("mine");
    await w.importHistory(vat, { engine: "offline" });
    const before = w.state.opportunities.length;
    expect(() => w.addGroups({ tasks: [{ name: "VAT", conversation_ids: ["vat-0", "nope"], automatable: true, why: "x" }] })).toThrow(/Unknown conversation ids/);
    const added = w.addGroups({ tasks: [{ name: "Add VAT to a subtotal", conversation_ids: ["vat-0", "vat-1", "vat-2", "vat-3"], automatable: true, why: "Fixed 15% rate" }, { name: "Too small", conversation_ids: ["vat-0", "vat-1"], automatable: true, why: "" }] });
    expect(added.map((o) => [o.name, o.count, o.foundBy])).toEqual([["Add VAT to a subtotal", 4, "external"]]);
    expect(w.state.opportunities.filter((o) => o.foundBy === "offline").every((o) => !o.conversationIds.includes("vat-0"))).toBe(true);
    expect(w.state.opportunities.length).toBeLessThanOrEqual(before + 1);
  });
});
