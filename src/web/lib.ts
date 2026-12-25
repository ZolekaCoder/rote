import { parseFormula, refsOf } from "../engine/formula";
import type { Field, Output, Param, Rule, Spec } from "../engine/spec";

/** Values the person typed, as strings keyed by input name. */
export type Values = Record<string, string>;

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function initialValues(fields: Field[], from?: Record<string, unknown>): Values {
  return Object.fromEntries(
    fields.map((f) => {
      const v = from ? from[f.name] : f.example;
      return [f.name, v === undefined || v === null ? "" : String(v)];
    }),
  );
}

/** Turn typed strings into the JSON a tool expects. Empty optional fields are left out. */
export function toInput(fields: Field[], values: Values) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.name] ?? "";
    if (v === "") continue;
    if (f.type === "number" || f.type === "integer") out[f.name] = /^\s*-?(\d+\.?\d*|\.\d+)\s*$/.test(v.replace(/,/g, "")) ? Number(v.replace(/,/g, "")) : v;
    else if (f.type === "boolean") out[f.name] = v === "true";
    else out[f.name] = v;
  }
  return out;
}

export const keyOf = (values: Values) => JSON.stringify(values);

const num = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function fmtValue(format: Output["format"] | undefined, v: unknown) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") {
    if (format === "currency") return money.format(v);
    if (format === "percent") return `${num.format(v)}%`;
    if (format === "ratio") return `${num.format(v)}×`;
    return num.format(v);
  }
  return String(v);
}

/** "Ad spend 1,520 · Revenue 4,850 · …": the inputs a result belongs to, so it can never be mistaken for another. */
export function inputSummary(fields: Field[], input: Record<string, unknown>) {
  return fields
    .filter((f) => input[f.name] !== undefined && input[f.name] !== "")
    .map((f) => {
      const v = input[f.name];
      const shown = typeof v === "number" ? num.format(v) : typeof v === "boolean" ? (v ? "yes" : "no") : String(v);
      return `${cleanLabel(f.label)}: ${shown.length > 48 ? shown.slice(0, 46) + "…" : shown}`;
    })
    .join(" · ");
}

export const cleanLabel = (label: string) => label.replace(/\s*\(optional\)\s*$/i, "");

export type Verdict =
  | { kind: "clear"; title: string }
  | { kind: "warn"; title: string }
  | { kind: "problem"; title: string }
  | { kind: "incomplete"; title: string; missing: string[] }
  | { kind: "invalid"; title: string }
  | { kind: "error"; title: string };

/** One verdict per result. Warnings are never reported as "all clear". */
export function verdictOf(out: any, fields: Field[], values?: Values): Verdict {
  if (!out) return { kind: "error", title: "No result" };
  if (!out.ok) {
    const e = out.error;
    if (e.code === "VALIDATION_ERROR" && e.fields?.length) {
      const missing = e.fields.filter((f: any) => (values ? (values[f.field] ?? "") === "" : /required/i.test(f.message)));
      if (missing.length === e.fields.length) {
        const names = missing.map((f: any) => cleanLabel(fields.find((x) => x.name === f.field)?.label ?? f.field));
        return { kind: "incomplete", title: `Fill in ${listJoin(names)} to see the result`, missing: names };
      }
      return { kind: "invalid", title: "Some values need fixing" };
    }
    if (e.code === "RULE_VIOLATION") return { kind: "problem", title: e.message };
    return { kind: "error", title: e.message || "This can't be worked out for these values" };
  }
  const checks = (out.checks ?? []).filter((c: any) => !c.skipped);
  const errors = checks.filter((c: any) => !c.passed && c.severity === "error").length;
  const warnings = checks.filter((c: any) => !c.passed && c.severity === "warning").length;
  if (errors) return { kind: "problem", title: `${plural(errors, "problem")} found${warnings ? `, ${plural(warnings, "warning")}` : ""}` };
  if (warnings) return { kind: "warn", title: `OK, with ${plural(warnings, "warning")}` };
  return { kind: "clear", title: checks.length ? "All clear" : "Done" };
}

export function listJoin(xs: string[]) {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** Field-level messages for values that were typed but are wrong. Empty required fields are summarised, not shouted at. */
export function fieldErrors(out: any, values: Values) {
  const m = new Map<string, string>();
  if (out && !out.ok && out.error.fields) for (const f of out.error.fields) if ((values[f.field] ?? "") !== "") m.set(f.field, f.message);
  return m;
}

/** Which of the user's numbers a rule depends on. */
export function paramsOfRule(rule: Rule, params: Param[]) {
  const names = new Set<string>();
  for (const src of [rule.when, rule.assert]) {
    if (!src.trim()) continue;
    try {
      refsOf(parseFormula(src), names);
    } catch {
      /* a formula being edited may not parse yet */
    }
  }
  return params.filter((p) => names.has(p.name));
}

export type RuleKind = "blocks" | "flags" | "warns";
export const ruleKind = (r: Rule): RuleKind => (r.kind === "precondition" ? "blocks" : r.severity === "warning" ? "warns" : "flags");
export const RULE_KIND_TEXT: Record<RuleKind, string> = {
  blocks: "Stops with a message",
  flags: "Flags a problem",
  warns: "Gives a warning",
};

/** Plain-language differences between a draft and the tool that is live now. */
export function describeChanges(live: Spec, draft: Spec): string[] {
  const out: string[] = [];
  if (live.name !== draft.name) out.push(`Name: ${live.name} → ${draft.name}`);
  for (const p of draft.params) {
    const before = live.params.find((x) => x.name === p.name);
    if (before && String(before.value) !== String(p.value)) out.push(`${p.label}: ${before.value} → ${p.value}`);
  }
  for (const r of draft.rules) {
    const before = live.rules.find((x) => x.id === r.id);
    if (!before) {
      out.push(`New rule: ${r.description}`);
      continue;
    }
    const was = before.status === "rejected", now = r.status === "rejected";
    if (!was && now) out.push(`No longer checked: ${r.description}`);
    else if (was && !now) out.push(`Checked again: ${r.description}`);
    else if (before.description !== r.description || before.when !== r.when || before.assert !== r.assert || before.message !== r.message) out.push(`Rule changed: ${r.description}`);
  }
  for (const o of draft.outputs) {
    const before = live.outputs.find((x) => x.name === o.name);
    if (before && before.formula !== o.formula) out.push(`How ${o.label} is worked out`);
  }
  return out;
}

/** Past cases a person can tell apart: same inputs or same visible label count once. */
export function distinctExamples<E extends { note: string; input: Record<string, unknown> }>(examples: E[]): E[] {
  const seen = new Set<string>();
  return examples.filter((e) => {
    const a = JSON.stringify(e.input), b = e.note.trim().toLowerCase();
    if (seen.has(a) || seen.has(b)) return false;
    seen.add(a); seen.add(b);
    return true;
  });
}
