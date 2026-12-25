import { describe, expect, it } from "vitest";
import { compileSpec } from "../src/engine/compile";
import { loadModule } from "../src/engine/load";
import { checkSpec, Spec } from "../src/engine/spec";

/** A minimal valid spec whose free-text fields can be poisoned. */
function base(text: Partial<{ name: string; summary: string; label: string; help: string; desc: string; message: string; outLabel: string }> = {}): Spec {
  return {
    name: text.name ?? "Margin",
    slug: "margin",
    summary: text.summary ?? "Margin from price and cost",
    inputs: [
      { name: "price", label: text.label ?? "Price", type: "number", required: true, choices: [], min: 0, help: text.help ?? "", example: 10 },
      { name: "cost", label: "Cost", type: "number", required: true, choices: [], min: 0, help: "", example: 4 },
    ],
    params: [{ name: "floor", label: "Lowest margin", type: "number", value: 0.2, evidence: [] }],
    rules: [{ id: "R1", kind: "check", severity: "warning", description: text.desc ?? "Margin stays above the floor", when: "", assert: "margin >= floor", message: text.message ?? "Margin is {margin}", evidence: [], status: "approved" }],
    outputs: [{ name: "margin", label: text.outLabel ?? "Margin", formula: "round((price - cost) / price, 2)", format: "ratio" }],
    examples: [],
  };
}

const TERMINATORS = { LF: "\n", CR: "\r", CRLF: "\r\n", LS: "\u2028", PS: "\u2029" };
const PAYLOAD = "globalThis.__rotePwned = (globalThis.__rotePwned ?? 0) + 1; //";

describe("generated code cannot be escaped from text fields", () => {
  for (const [tname, t] of Object.entries(TERMINATORS)) {
    for (const field of ["name", "summary", "label", "help", "desc", "message", "outLabel"] as const) {
      it(`${field} with ${tname} stays inert`, async () => {
        const spec = base({ [field]: `ok${t}${PAYLOAD}` });
        const art = compileSpec(spec, 1);
        delete (globalThis as any).__rotePwned;
        const mod = await loadModule(art.source);
        expect((globalThis as any).__rotePwned).toBeUndefined();
        expect(mod.run({ price: 10, cost: 4 })).toMatchObject({ ok: true, result: { margin: 0.6 } });
      });
    }
  }

  it("rejects rule ids that are not short identifiers", () => {
    const spec = base();
    spec.rules[0].id = `R1\r${PAYLOAD}`;
    expect(checkSpec(spec).issues.map((i) => i.message).join(" ")).toMatch(/Rule id/);
  });

  it("rejects slugs that could escape the tools folder", () => {
    const spec = base();
    spec.slug = "../../etc";
    expect(() => compileSpec(spec, 1)).toThrow();
  });

  it("survives random unicode in every text field", async () => {
    let seed = 99;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const pool = ["\n", "\r", "\u2028", "\u2029", "*/", "/*", "`", "${", "\\", "'", '"', "</script>", "\u0000", "\u200b", "😀", "a", " "];
    const junk = () => Array.from({ length: 12 }, () => pool[Math.floor(rnd() * pool.length)]).join("") + PAYLOAD;
    for (let i = 0; i < 40; i++) {
      const spec = base({ name: junk(), summary: junk(), label: junk(), help: junk(), desc: junk(), message: junk(), outLabel: junk() });
      delete (globalThis as any).__rotePwned;
      const mod = await loadModule(compileSpec(spec, 1).source);
      expect((globalThis as any).__rotePwned).toBeUndefined();
      expect(mod.run({ price: 10, cost: 4 }).ok).toBe(true);
    }
  });
});

import { groundSpec } from "../src/discovery/ground";
import type { Conversation } from "../src/discovery/parse";

describe("grounding drops what isn't in the chats", () => {
  const convs: Conversation[] = [
    { id: "c1", title: "roas", createdAt: null, source: "paste", messages: [{ role: "user", text: "Ad spend: 1,558. Revenue: 2920. We never go above 40% off.", at: null }, { role: "assistant", text: "ROAS is 1.87x", at: null }] },
  ];
  it("keeps real quotes and cases, drops invented ones", () => {
    const spec = base();
    spec.params[0].evidence = [
      { conversationId: "c1", quote: "We never go above 40% off" },
      { conversationId: "c1", quote: "We never go above 30% off" },
      { conversationId: "c9", quote: "Ad spend" },
    ];
    spec.examples = [
      { conversationId: "c1", note: "real", input: { price: 2920, cost: 1558 }, expected: { margin: 1.87, roas_typo: 9.99 } },
      { conversationId: "c1", note: "invented", input: { price: 5000, cost: 1558 }, expected: {} },
    ];
    const g = groundSpec(spec, convs);
    expect(spec.params[0].evidence.map((e) => e.quote)).toEqual(["We never go above 40% off"]);
    expect(spec.examples.map((e) => e.note)).toEqual(["real"]);
    expect(spec.examples[0].expected).toEqual({ margin: 1.87 });
    expect(g).toMatchObject({ evidenceKept: 1, evidenceDropped: 2, examplesKept: 1, examplesDropped: 1, expectedDropped: 1 });
  });
});

import { unsafePattern } from "../src/engine/spec";

describe("patterns can't freeze the server", () => {
  it("rejects catastrophic patterns and patterns taken from inputs", () => {
    for (const p of ["^(a+)+$", "^(a|aa)*$", "(x*)*", "(.*a){12}"]) expect(unsafePattern(p)).not.toBeNull();
    for (const p of ["^[A-Z0-9]{4,12}$", "^KC[A-Z]+[0-9]{2}$", "^\\d{4}-\\d{2}-\\d{2}$"]) expect(unsafePattern(p)).toBeNull();
    const spec = base();
    spec.inputs.push({ name: "pattern", label: "Pattern", type: "text", required: true, choices: [], min: null, help: "", example: "x" });
    spec.rules[0].assert = "matches(\"abc\", pattern)";
    expect(checkSpec(spec).issues.map((i) => i.message).join(" ")).toMatch(/written out as text/);
  });
  it("caps the text a pattern runs on", async () => {
    const spec = base();
    spec.inputs.push({ name: "code", label: "Code", type: "text", required: true, choices: [], min: null, help: "", example: "AB12" });
    spec.rules[0].assert = "matches(code, \"^[A-Z0-9]+$\")";
    const mod = await loadModule(compileSpec(spec, 1).source);
    expect(mod.run({ price: 10, cost: 4, code: "A".repeat(1001) })).toMatchObject({ ok: false, error: { code: "INVALID_ARGUMENT" } });
  });
});

import { generateTests, runTests } from "../src/engine/testgen";

describe("round_up / round_down", () => {
  it("compile and agree with the reference interpreter on fuzzed inputs", async () => {
    const spec = base();
    spec.inputs.push({ name: "days", label: "Days late", type: "integer", required: true, choices: [], min: 0, help: "", example: 42 });
    spec.outputs.push({ name: "periods", label: "Started periods", formula: "round_up(days / 30)", format: "number" }, { name: "whole", label: "Whole periods", formula: "round_down(days / 30)", format: "number" });
    const mod = await loadModule(compileSpec(spec, 1).source);
    expect(mod.run({ price: 10, cost: 4, days: 42 })).toMatchObject({ ok: true, result: { periods: 2, whole: 1 } });
    expect(mod.run({ price: 10, cost: 4, days: 60 })).toMatchObject({ ok: true, result: { periods: 2, whole: 2 } });
    const report = runTests(spec, mod, generateTests(spec));
    expect(report.failed).toBe(0);
  });
});

describe("pattern escapes", () => {
  it("keeps regex backslashes instead of dropping them", async () => {
    const spec = base();
    spec.inputs.push({ name: "code", label: "Code", type: "text", required: true, choices: [], min: null, help: "", example: "AB12" });
    spec.rules[0].assert = 'matches(code, "^[A-Z]+\\d{2}$")';
    const mod = await loadModule(compileSpec(spec, 1).source);
    const passed = (code: string) => (mod.run({ price: 10, cost: 4, code }) as any).checks.find((c: any) => c.id === "R1").passed;
    expect(passed("AB12")).toBe(true);
    expect(passed("ABdd")).toBe(false);
  });
});
