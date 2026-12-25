/**
 * Reference interpreter: walks the checked AST directly. It is the oracle the
 * compiled code is differentially tested against, and never ships in exports.
 */
import { Node } from "./formula";
import { opImpl } from "./ops";
import { Spec, checkSpec } from "./spec";
import { fmtMessage, validateInput } from "./validate";

export type RunResult =
  | { ok: true; result: Record<string, unknown>; checks: CheckResult[]; passed: boolean }
  | { ok: false; error: { code: string; message: string; fields?: { field: string; message: string }[]; rule?: string; at?: string } };

export interface CheckResult {
  id: string;
  description: string;
  severity: "error" | "warning";
  passed: boolean;
  skipped: boolean;
  message: string | null;
}

class OpFailure extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

function evalNode(n: Node, env: Record<string, any>): any {
  switch (n.k) {
    case "num":
    case "str":
    case "bool":
      return n.v;
    case "ref":
      return env[n.name];
    case "call": {
      // and / or / if are lazy, exactly like the generated code
      if (n.op === "and") return n.args.every((a) => !!evalNode(a, env));
      if (n.op === "or") return n.args.some((a) => !!evalNode(a, env));
      if (n.op === "if") return evalNode(n.args[0], env) ? evalNode(n.args[1], env) : evalNode(n.args[2], env);
      const args = n.args.map((a) => evalNode(a, env));
      try {
        return opImpl(n.op)(...args);
      } catch (e: any) {
        if (e && typeof e.code === "string") throw new OpFailure(e.code, e.message);
        throw e;
      }
    }
  }
}

export function interpret(spec: Spec, input: unknown): RunResult {
  const checked = checkSpec(spec);
  if (checked.issues.length) throw new Error("Spec has issues: " + checked.issues.map((i) => i.message).join("; "));
  const active = spec.rules.filter((r) => r.status !== "rejected");
  const { errors, values } = validateInput(spec.inputs, input);
  if (errors.length) {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: errors.length === 1 ? errors[0].message : `${errors.length} inputs need attention`, fields: errors } };
  }
  const env: Record<string, any> = { ...values };
  for (const p of spec.params) env[p.name] = p.value;
  let at = "";
  try {
    for (const r of active.filter((r) => r.kind === "precondition")) {
      at = `rule ${r.id}`;
      const ast = checked.asts.rules[r.id];
      if (ast.when && !evalNode(ast.when, env)) continue;
      if (!evalNode(ast.assert, env)) return { ok: false, error: { code: "RULE_VIOLATION", rule: r.id, message: fmtMessage(r.message, env) } };
    }
    const result: Record<string, unknown> = {};
    for (const o of spec.outputs) {
      at = `output ${o.name}`;
      const v = evalNode(checked.asts.outputs[o.name], env);
      if (typeof v === "number" && !Number.isFinite(v)) return { ok: false, error: { code: "NON_FINITE_RESULT", message: `${o.label} could not be computed for these inputs`, at } };
      env[o.name] = v;
      result[o.name] = v;
    }
    const checks: CheckResult[] = [];
    for (const r of active.filter((r) => r.kind === "check")) {
      at = `rule ${r.id}`;
      const ast = checked.asts.rules[r.id];
      const applies = ast.when ? !!evalNode(ast.when, env) : true;
      const passed = applies ? !!evalNode(ast.assert, env) : true;
      checks.push({ id: r.id, description: r.description, severity: r.severity, passed, skipped: !applies, message: passed ? null : fmtMessage(r.message, env) });
    }
    return { ok: true, result, checks, passed: checks.every((c) => c.passed || c.severity === "warning") };
  } catch (e) {
    if (e instanceof OpFailure) return { ok: false, error: { code: e.code, message: e.message, at } };
    throw e;
  }
}
