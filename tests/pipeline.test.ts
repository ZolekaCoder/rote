import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseImport, parsePaste, ImportError } from "../src/discovery/parse";
import { discoverOffline, synthesizeOffline } from "../src/discovery/offline";
import { checkSpec } from "../src/engine/spec";
import { compileSpec } from "../src/engine/compile";
import { loadModule } from "../src/engine/load";
import { generateTests, runTests } from "../src/engine/testgen";

const convs = parseImport(readFileSync("data/sample/conversations.json", "utf8"));

describe("import", () => {
  it("reads the ChatGPT sample", () => {
    expect(convs.length).toBe(312);
    expect(convs[0].messages[0].role).toBe("user");
  });
  it("reads a Claude export", () => {
    const c = parseImport(JSON.stringify([{ uuid: "u1", name: "ROAS", created_at: "2026-01-02T00:00:00Z", chat_messages: [{ sender: "human", text: "roas?", created_at: "2026-01-02T00:00:00Z" }, { sender: "assistant", text: "3.2" }] }]));
    expect(c[0]).toMatchObject({ id: "u1", source: "claude", messages: [{ role: "user" }, { role: "assistant" }] });
  });
  it("reads pasted transcripts split by ---", () => {
    const c = parsePaste("You: make a utm link\nChatGPT: here\n---\nUser: roas for 100/50\nAssistant: 2");
    expect(c).toHaveLength(2);
    expect(c[1].messages[0]).toMatchObject({ role: "user", text: "roas for 100/50" });
  });
  it("gives a useful error for unknown JSON", () => {
    expect(() => parseImport('[{"foo":1}]')).toThrow(ImportError);
  });
});

describe("offline discovery → compile → test", () => {
  const opps = discoverOffline(convs);
  it("finds the recurring tasks and separates judgment work", () => {
    const keys = Object.fromEntries(opps.map((o) => [o.key, o]));
    expect(keys["promo-check"].count).toBe(23);
    expect(keys["utm-builder"].count).toBe(31);
    expect(keys["roas-cac"].count).toBe(18);
    expect(keys["captions"].automatable).toBe(false);
  });
  for (const key of ["promo-check", "utm-builder", "roas-cac", "discount-code", "ab-significance"]) {
    it(`${key}: synthesizes, compiles and passes generated tests`, async () => {
      const opp = opps.find((o) => o.key === key)!;
      const spec = synthesizeOffline(opp, convs)!;
      expect(checkSpec(spec).issues).toEqual([]);
      spec.rules.forEach((r) => (r.status = "approved"));
      const art = compileSpec(spec, 1);
      const mod = await loadModule(art.source);
      const cases = generateTests(spec);
      const rep = runTests(spec, mod, cases);
      const fails = rep.outcomes.filter((o) => o.status === "fail");
      expect(fails, JSON.stringify(fails.slice(0, 3), null, 1)).toEqual([]);
      expect(rep.fuzz.mismatches).toBe(0);
      expect(cases.some((c) => c.category === "invalid")).toBe(true);
    });
  }
  it("evidence sets business-rule values from the user's words", () => {
    const spec = synthesizeOffline(opps.find((o) => o.key === "promo-check")!, convs)!;
    const p = spec.params.find((p) => p.name === "max_discount")!;
    expect(p.value).toBe(40);
    expect(p.evidence.length).toBeGreaterThan(0);
    expect(spec.examples.length).toBeGreaterThan(3);
  });
});
