import { describe, expect, it } from "vitest";
import { parseFormula } from "../src/engine/formula";
import { checkSpec, Spec } from "../src/engine/spec";
import { interpret } from "../src/engine/interpret";
import { compileSpec, CompileError } from "../src/engine/compile";
import { loadModule } from "../src/engine/load";

const roas: Spec = {
  name: "ROAS calculator",
  slug: "roas-calculator",
  summary: "Return on ad spend",
  inputs: [
    { name: "revenue", label: "Revenue", type: "number", required: true, choices: [], min: 0, help: "", example: 4850 },
    { name: "ad_spend", label: "Ad spend", type: "number", required: true, choices: [], min: 0, help: "", example: 1520 },
  ],
  params: [{ name: "target_roas", label: "Target ROAS", type: "number", value: 3, evidence: [] }],
  rules: [
    { id: "R1", kind: "precondition", severity: "error", description: "Spend above zero", when: "", assert: "ad_spend > 0", message: "Ad spend must be above 0 (got {ad_spend})", evidence: [], status: "approved" },
    { id: "R2", kind: "check", severity: "warning", description: "Meets target", when: "", assert: "roas >= target_roas", message: "ROAS {roas} is below target {target_roas}", evidence: [], status: "approved" },
  ],
  outputs: [{ name: "roas", label: "ROAS", formula: "round(revenue / ad_spend, 2)", format: "ratio" }],
  examples: [],
};

describe("formula", () => {
  it("parses precedence and comparisons", () => {
    expect(parseFormula("a + b * 2 <= 10 and not c")).toMatchObject({ k: "call", op: "and" });
    expect(parseFormula("round(revenue / ad_spend, 2)")).toMatchObject({ op: "round", args: [{ op: "div" }, { k: "num", v: 2 }] });
    expect(parseFormula("x ≤ 40")).toMatchObject({ op: "lte" });
  });
  it("reports position on errors", () => {
    expect(() => parseFormula("round(a, ")).toThrow(/ends too early|Expected/);
  });
});

describe("checkSpec", () => {
  it("accepts a valid spec", () => {
    expect(checkSpec(roas).issues).toEqual([]);
  });
  it("catches unknown names, bad types and arity", () => {
    const bad: Spec = { ...roas, outputs: [{ name: "roas", label: "ROAS", formula: "round(revenue / spend)", format: "ratio" }], rules: [{ ...roas.rules[0], assert: "len(ad_spend) > 0" }] };
    const msgs = checkSpec(bad).issues.map((i) => i.message).join(" | ");
    expect(msgs).toMatch(/Unknown name "spend"/);
    expect(msgs).toMatch(/round\(\) takes 2 arguments/);
    expect(msgs).toMatch(/len\(\) expects string/);
  });
});

describe("compile vs interpret", () => {
  it("refuses to compile unapproved rules", () => {
    const s: Spec = { ...roas, rules: roas.rules.map((r) => ({ ...r, status: "proposed" as const })) };
    expect(() => compileSpec(s, 1)).toThrow(CompileError);
  });
  it("compiled module matches interpreter", async () => {
    const art = compileSpec(roas, 1);
    const mod = await loadModule(art.source);
    for (const input of [{ revenue: 4850, ad_spend: 1520 }, { revenue: 100, ad_spend: 0 }, { revenue: "12", ad_spend: 4 }, { revenue: -1, ad_spend: 3 }, { revenue: 10 }, { revenue: 1, ad_spend: 1, extra: 1 }, null]) {
      expect(mod.run(input)).toEqual(interpret(roas, input));
    }
    expect(mod.run({ revenue: 4850, ad_spend: 1520 })).toMatchObject({ ok: true, result: { roas: 3.19 }, passed: true });
    expect(mod.run({ revenue: 100, ad_spend: 0 })).toMatchObject({ ok: false, error: { code: "RULE_VIOLATION", rule: "R1" } });
  });
  it("emits only used ops and no imports", () => {
    const art = compileSpec(roas, 1);
    expect(art.opsUsed).toEqual(["div", "gt", "gte", "round"]);
    expect(art.source).not.toMatch(/\bimport\b|require\(/);
  });
});
