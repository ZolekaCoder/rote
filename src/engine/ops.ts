/**
 * The operation library. Every generated tool is assembled from these.
 *
 * Each op carries its implementation as JavaScript source. The compiler
 * copies the source of only the ops a spec uses into the generated module
 * (so exported tools have zero dependencies), and the reference interpreter
 * evaluates the same source. Ops are pure and deterministic: no clock, no
 * randomness, no I/O.
 */
export type VType = "number" | "string" | "boolean" | "date" | "any";

export interface OpDef {
  name: string;
  /** Argument types. `rest` repeats the last type for variadic ops. */
  args: VType[];
  rest?: boolean;
  returns: VType | "same";
  doc: string;
  example: string;
  src: string;
}

const E = (code: string, msg: string) => `{ const e = new Error(${msg}); e.code = ${JSON.stringify(code)}; throw e; }`;

export const OPS: OpDef[] = [
  // arithmetic
  { name: "add", args: ["number", "number"], returns: "number", doc: "a + b", example: "revenue + other", src: `(a, b) => a + b` },
  { name: "sub", args: ["number", "number"], returns: "number", doc: "a - b", example: "revenue - cost", src: `(a, b) => a - b` },
  { name: "mul", args: ["number", "number"], returns: "number", doc: "a × b", example: "price * qty", src: `(a, b) => a * b` },
  {
    name: "div", args: ["number", "number"], returns: "number", doc: "a ÷ b; fails clearly when b is 0", example: "revenue / ad_spend",
    src: `(a, b) => { if (b === 0) ${E("DIVISION_BY_ZERO", "'Cannot divide by zero'")} return a / b; }`,
  },
  {
    name: "round", args: ["number", "number"], returns: "number", doc: "Round half away from zero to n decimals", example: "round(roas, 2)",
    src: `(x, n) => { const f = Math.pow(10, n); const r = Math.round((Math.abs(x) * f) + 1e-9) / f; return x < 0 ? -r : r; }`,
  },
  { name: "round_up", args: ["number"], returns: "number", doc: "Round up to a whole number (e.g. each started 30-day period)", example: "round_up(days_late / 30)", src: `(x) => Math.ceil(x - 1e-9)` },
  { name: "round_down", args: ["number"], returns: "number", doc: "Round down to a whole number (e.g. complete boxes)", example: "round_down(items / per_box)", src: `(x) => Math.floor(x + 1e-9)` },
  { name: "abs", args: ["number"], returns: "number", doc: "Absolute value", example: "abs(delta)", src: `(x) => Math.abs(x)` },
  { name: "min", args: ["number", "number"], rest: true, returns: "number", doc: "Smallest value", example: "min(a, b)", src: `(...xs) => Math.min(...xs)` },
  { name: "max", args: ["number", "number"], rest: true, returns: "number", doc: "Largest value", example: "max(a, b)", src: `(...xs) => Math.max(...xs)` },
  { name: "sqrt", args: ["number"], returns: "number", doc: "Square root", example: "sqrt(x)", src: `(x) => { if (x < 0) ${E("INVALID_ARGUMENT", "'Cannot take the square root of a negative number'")} return Math.sqrt(x); }` },
  { name: "percent", args: ["number", "number"], returns: "number", doc: "part ÷ whole × 100; fails clearly when whole is 0", example: "percent(clicks, impressions)", src: `(p, w) => { if (w === 0) ${E("DIVISION_BY_ZERO", "'Cannot compute a percentage of zero'")} return p / w * 100; }` },
  // statistics (deterministic closed forms)
  {
    name: "normal_cdf", args: ["number"], returns: "number", doc: "Standard normal cumulative probability Φ(z)", example: "normal_cdf(z)",
    src: `(z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989422804014327 * Math.exp(-z * z / 2); const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z >= 0 ? 1 - p : p; }`,
  },
  // comparison & logic
  { name: "eq", args: ["any", "any"], returns: "boolean", doc: "equal", example: "channel == \"email\"", src: `(a, b) => a === b` },
  { name: "neq", args: ["any", "any"], returns: "boolean", doc: "not equal", example: "a != b", src: `(a, b) => a !== b` },
  { name: "gt", args: ["any", "any"], returns: "boolean", doc: "greater than (numbers or dates)", example: "end_date > start_date", src: `(a, b) => a > b` },
  { name: "gte", args: ["any", "any"], returns: "boolean", doc: "greater or equal", example: "x >= 0", src: `(a, b) => a >= b` },
  { name: "lt", args: ["any", "any"], returns: "boolean", doc: "less than", example: "x < 10", src: `(a, b) => a < b` },
  { name: "lte", args: ["any", "any"], returns: "boolean", doc: "less or equal", example: "discount_percent <= max_discount", src: `(a, b) => a <= b` },
  { name: "and", args: ["boolean", "boolean"], rest: true, returns: "boolean", doc: "all true", example: "a and b", src: `(...xs) => xs.every(Boolean)` },
  { name: "or", args: ["boolean", "boolean"], rest: true, returns: "boolean", doc: "any true", example: "a or b", src: `(...xs) => xs.some(Boolean)` },
  { name: "not", args: ["boolean"], returns: "boolean", doc: "negation", example: "not a", src: `(a) => !a` },
  { name: "if", args: ["boolean", "any", "any"], returns: "same", doc: "if(cond, then, else)", example: "if(channel == \"tiktok\", 40, 60)", src: `(c, a, b) => (c ? a : b)` },
  { name: "in_list", args: ["any", "string"], rest: true, returns: "boolean", doc: "value is one of the listed values", example: "in_list(channel, \"email\", \"site\")", src: `(x, ...xs) => xs.includes(x)` },
  // text
  { name: "len", args: ["string"], returns: "number", doc: "Number of characters", example: "len(headline)", src: `(s) => Array.from(s).length` },
  { name: "word_count", args: ["string"], returns: "number", doc: "Number of words", example: "word_count(subject)", src: `(s) => (s.trim().match(/\\S+/g) || []).length` },
  { name: "lower", args: ["string"], returns: "string", doc: "lowercase", example: "lower(code)", src: `(s) => s.toLowerCase()` },
  { name: "upper", args: ["string"], returns: "string", doc: "UPPERCASE", example: "upper(code)", src: `(s) => s.toUpperCase()` },
  { name: "trim", args: ["string"], returns: "string", doc: "remove surrounding spaces", example: "trim(name)", src: `(s) => s.trim()` },
  { name: "concat", args: ["any", "any"], rest: true, returns: "string", doc: "join values as text", example: "concat(a, \"-\", b)", src: `(...xs) => xs.map(String).join("")` },
  {
    name: "slugify", args: ["string"], returns: "string", doc: "lowercase-hyphenated, ASCII only (for UTM values)", example: "slugify(campaign)",
    src: `(s) => s.normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")`,
  },
  { name: "contains", args: ["string", "string"], returns: "boolean", doc: "text contains phrase (case-insensitive)", example: "contains(headline, \"free\")", src: `(s, t) => s.toLowerCase().includes(t.toLowerCase())` },
  {
    name: "contains_any", args: ["string", "string"], rest: true, returns: "boolean", doc: "text contains any phrase (case-insensitive, whole words)", example: "contains_any(copy, \"guaranteed\", \"cure\")",
    src: `(s, ...ts) => ts.some((t) => new RegExp("(^|[^a-z0-9])" + t.toLowerCase().replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&") + "($|[^a-z0-9])").test(s.toLowerCase()))`,
  },
  { name: "starts_with", args: ["string", "string"], returns: "boolean", doc: "text starts with", example: "starts_with(code, \"KC\")", src: `(s, t) => s.startsWith(t)` },
  { name: "matches", args: ["string", "string"], returns: "boolean", doc: "text fully matches a pattern (regular expression)", example: "matches(code, \"^[A-Z0-9]{4,12}$\")", src: `(s, p) => { if (s.length > 1000) ${E("INVALID_ARGUMENT", "'Text is too long to check against a pattern (over 1000 characters)'")} return new RegExp(p).test(s); }` },
  // urls
  {
    name: "url_host", args: ["string"], returns: "string", doc: "host of a URL, without www.", example: "url_host(landing_url)",
    src: `(u) => { let h; try { h = new URL(u).hostname; } catch { ${E("INVALID_URL", "'Not a valid URL: ' + u")} } return h.replace(/^www\\./, ""); }`,
  },
  {
    name: "url_scheme", args: ["string"], returns: "string", doc: "scheme of a URL (https, http)", example: "url_scheme(landing_url)",
    src: `(u) => { try { return new URL(u).protocol.replace(":", ""); } catch { ${E("INVALID_URL", "'Not a valid URL: ' + u")} } }`,
  },
  {
    name: "with_query", args: ["string", "string", "any"], rest: true, returns: "string", doc: "add query parameters: with_query(url, key1, value1, key2, value2, ...); empty values are skipped, existing keys are replaced",
    example: "with_query(landing_url, \"utm_source\", source)",
    src: `(u, ...kv) => { let url; try { url = new URL(u); } catch { ${E("INVALID_URL", "'Not a valid URL: ' + u")} } if (kv.length % 2) ${E("INVALID_ARGUMENT", "'with_query needs key/value pairs'")} for (let i = 0; i < kv.length; i += 2) { const v = kv[i + 1]; if (v === null || v === undefined || v === "") continue; url.searchParams.set(String(kv[i]), String(v)); } return url.toString(); }`,
  },
  // dates (ISO yyyy-mm-dd, calendar arithmetic in UTC)
  {
    name: "days_between", args: ["date", "date"], returns: "number", doc: "whole days from a to b", example: "days_between(start_date, end_date)",
    src: `(a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000)`,
  },
  {
    name: "add_days", args: ["date", "number"], returns: "date", doc: "date plus n days", example: "add_days(start_date, 14)",
    src: `(d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10)`,
  },
  {
    name: "weekday", args: ["date"], returns: "string", doc: "day name of a date", example: "weekday(start_date)",
    src: `(d) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(d + "T00:00:00Z").getUTCDay()]`,
  },
];

export const OP_INDEX: Record<string, OpDef> = Object.fromEntries(OPS.map((o) => [o.name, o]));

/** Live implementations for the interpreter, created from the same source the compiler emits. */
const cache = new Map<string, (...a: any[]) => any>();
export function opImpl(name: string): (...a: any[]) => any {
  let fn = cache.get(name);
  if (!fn) {
    const def = OP_INDEX[name];
    if (!def) throw new Error(`Unknown op ${name}`);
    fn = new Function(`"use strict"; return (${def.src});`)() as (...a: any[]) => any;
    cache.set(name, fn);
  }
  return fn;
}

/** A compact catalogue for prompts and the UI. */
export function opCatalogText(): string {
  return OPS.map((o) => `${o.name}(${o.args.join(", ")}${o.rest ? ", ..." : ""}) -> ${o.returns === "same" ? "type of branches" : o.returns}: ${o.doc}. e.g. ${o.example}`).join("\n");
}
