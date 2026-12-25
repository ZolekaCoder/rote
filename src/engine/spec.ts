import { z } from "zod";
import { FormulaError, Node, parseFormula } from "./formula";
import { OP_INDEX, VType } from "./ops";

export const FIELD_TYPES = ["number", "integer", "text", "date", "url", "choice", "boolean"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const SourceRef = z.object({
  conversationId: z.string(),
  quote: z.string().describe("Short verbatim quote from the user's history supporting this"),
});

export const FieldZ = z.object({
  name: z.string().describe("snake_case identifier"),
  label: z.string(),
  type: z.enum(FIELD_TYPES),
  required: z.boolean(),
  choices: z.array(z.string()).describe("Allowed values when type is choice, else empty"),
  min: z.number().nullable().describe("Lowest valid value for number/integer inputs (a data-validity bound, not a business rule), else null"),
  help: z.string().describe("One line shown under the input"),
  example: z.union([z.string(), z.number(), z.boolean()]),
});

export const ParamZ = z.object({
  name: z.string().describe("snake_case identifier used in formulas"),
  label: z.string(),
  type: z.enum(["number", "text", "date"]),
  value: z.union([z.number(), z.string()]),
  evidence: z.array(SourceRef),
});

export const RuleZ = z.object({
  id: z.string().describe("R1, R2, ..."),
  kind: z.enum(["check", "precondition"]).describe("check = reported in the result (validation tools); precondition = input is rejected when it fails (calculators)"),
  severity: z.enum(["error", "warning"]),
  description: z.string().describe("Plain-language rule a non-programmer can approve"),
  when: z.string().describe("Formula: rule applies only when true. Empty string = always"),
  assert: z.string().describe("Formula that must be true"),
  message: z.string().describe("Shown when the rule fails. May include {name} placeholders for inputs/params/outputs"),
  evidence: z.array(SourceRef),
});

export const OutputZ = z.object({
  name: z.string(),
  label: z.string(),
  formula: z.string(),
  format: z.enum(["number", "currency", "percent", "ratio", "text", "url", "date", "boolean"]),
});

export const ExampleZ = z.object({
  conversationId: z.string(),
  note: z.string(),
  input: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  expected: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).describe("What the assistant answered in history: output names and/or rule ids (true = passed)"),
});

export const SpecZ = z.object({
  name: z.string(),
  slug: z.string().describe("kebab-case, used in the endpoint path"),
  summary: z.string(),
  inputs: z.array(FieldZ),
  params: z.array(ParamZ),
  rules: z.array(RuleZ),
  outputs: z.array(OutputZ),
  examples: z.array(ExampleZ),
});

export type Field = z.infer<typeof FieldZ>;
export type Param = z.infer<typeof ParamZ>;
export type Rule = z.infer<typeof RuleZ> & { status?: "proposed" | "approved" | "rejected" };
export type Output = z.infer<typeof OutputZ>;
export type Example = z.infer<typeof ExampleZ>;
export type Spec = Omit<z.infer<typeof SpecZ>, "rules"> & { rules: Rule[] };

export interface SpecIssue {
  where: string;
  message: string;
}

export function fieldVType(t: FieldType): VType {
  switch (t) {
    case "number":
    case "integer":
      return "number";
    case "boolean":
      return "boolean";
    case "date":
      return "date";
    default:
      return "string";
  }
}

export interface Checked {
  issues: SpecIssue[];
  asts: {
    rules: Record<string, { when: Node | null; assert: Node }>;
    outputs: Record<string, Node>;
  };
  types: Record<string, VType>;
}

const IDENT = /^[a-z][a-z0-9_]*$/;
const RESERVED = new Set(["and", "or", "not", "true", "false", "input", "out", "params"]);

/** Static checks: names, references, op arity and types. A spec with issues does not compile. */
export function checkSpec(spec: Spec): Checked {
  const issues: SpecIssue[] = [];
  const types: Record<string, VType> = {};
  const asts: Checked["asts"] = { rules: {}, outputs: {} };

  const declare = (name: string, t: VType, where: string) => {
    if (!IDENT.test(name)) issues.push({ where, message: `"${name}" must be lowercase letters, digits and underscores` });
    else if (RESERVED.has(name) || OP_INDEX[name]) issues.push({ where, message: `"${name}" is a reserved word` });
    else if (types[name]) issues.push({ where, message: `"${name}" is defined twice` });
    else types[name] = t;
  };

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(spec.slug)) issues.push({ where: "slug", message: "Slug must be kebab-case" });
  for (const f of spec.inputs) {
    declare(f.name, fieldVType(f.type), `input ${f.name}`);
    if (f.type === "choice" && f.choices.length === 0) issues.push({ where: `input ${f.name}`, message: "A choice input needs at least one option" });
  }
  for (const p of spec.params) {
    declare(p.name, p.type === "number" ? "number" : p.type === "date" ? "date" : "string", `param ${p.name}`);
    if (p.type === "number" && typeof p.value !== "number") issues.push({ where: `param ${p.name}`, message: "Value must be a number" });
  }

  const typeOf = (n: Node, where: string, scope: Record<string, VType>): VType => {
    switch (n.k) {
      case "num": return "number";
      case "str": return "string";
      case "bool": return "boolean";
      case "ref": {
        const t = scope[n.name];
        if (!t) { issues.push({ where, message: `Unknown name "${n.name}"` }); return "any"; }
        return t;
      }
      case "call": {
        const def = OP_INDEX[n.op];
        if (!def) { issues.push({ where, message: `Unknown operation "${n.op}"` }); return "any"; }
        const min = def.args.length;
        if (n.args.length < min || (!def.rest && n.args.length > min)) {
          issues.push({ where, message: `${n.op}() takes ${def.rest ? `at least ${min}` : min} argument${min === 1 ? "" : "s"}, got ${n.args.length}` });
        }
        const argTypes = n.args.map((a) => typeOf(a, where, scope));
        argTypes.forEach((t, i) => {
          const want = def.args[Math.min(i, def.args.length - 1)];
          if (want === "any" || t === "any") return;
          const ok = want === t || (want === "string" && t === "date");
          if (!ok) issues.push({ where, message: `${n.op}() expects ${want} for argument ${i + 1}, got ${t}` });
        });
        if (["gt", "gte", "lt", "lte", "eq", "neq"].includes(n.op) && argTypes.length === 2) {
          const [a, b] = argTypes;
          if (a !== "any" && b !== "any" && a !== b) issues.push({ where, message: `Cannot compare ${a} with ${b}` });
          if (["gt", "gte", "lt", "lte"].includes(n.op) && (a === "boolean" || a === "string")) issues.push({ where, message: `Cannot order ${a} values with ${n.op}` });
        }
        if (n.op === "if" && argTypes.length === 3) {
          const [, a, b] = argTypes;
          if (a !== "any" && b !== "any" && a !== b) issues.push({ where, message: `Both branches of if() must have the same type (${a} vs ${b})` });
          return a === "any" ? b : a;
        }
        return def.returns === "same" ? "any" : def.returns;
      }
    }
  };

  const parse = (src: string, where: string): Node | null => {
    try {
      return parseFormula(src);
    } catch (e) {
      if (e instanceof FormulaError) issues.push({ where, message: `${e.message} (at character ${e.pos + 1})` });
      else throw e;
      return null;
    }
  };

  // outputs are computed in order and may reference earlier outputs
  const scope: Record<string, VType> = { ...types };
  const ruleScope: Record<string, VType> = { ...types };
  for (const o of spec.outputs) {
    const where = `output ${o.name}`;
    const ast = parse(o.formula, where);
    if (!ast) continue;
    const t = typeOf(ast, where, scope);
    asts.outputs[o.name] = ast;
    declare(o.name, t, where);
    scope[o.name] = t;
  }
  // rules see inputs, params and outputs (outputs are computed before checks; preconditions see inputs+params only)
  const seenIds = new Set<string>();
  for (const r of spec.rules) {
    const where = `rule ${r.id}`;
    if (seenIds.has(r.id)) issues.push({ where, message: "Duplicate rule id" });
    seenIds.add(r.id);
    const sc = r.kind === "precondition" ? ruleScope : scope;
    const assert = parse(r.assert, where);
    const when = r.when.trim() ? parse(r.when, where) : null;
    if (assert) {
      const t = typeOf(assert, where, sc);
      if (t !== "boolean" && t !== "any") issues.push({ where, message: `Rule must be a yes/no condition, got ${t}` });
    }
    if (when) {
      const t = typeOf(when, where, sc);
      if (t !== "boolean" && t !== "any") issues.push({ where, message: `"Applies when" must be a yes/no condition, got ${t}` });
    }
    if (assert) asts.rules[r.id] = { when, assert };
  }
  if (spec.outputs.length === 0 && spec.rules.length === 0) issues.push({ where: "spec", message: "A tool needs at least one output or rule" });
  return { issues, asts, types: scope };
}
