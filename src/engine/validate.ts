/**
 * Input validation semantics, written once as plain JavaScript source so the
 * generated module and the reference interpreter share the same contract.
 * (The differential tests still exercise both code paths end to end.)
 */
export const VALIDATE_SRC = String.raw`function validateInput(fields, input) {
  const errors = [];
  const values = {};
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return { errors: [{ field: "(body)", message: "Send a JSON object with the tool's inputs" }], values };
  }
  const known = new Set(fields.map((f) => f.name));
  for (const key of Object.keys(input)) {
    if (!known.has(key)) errors.push({ field: key, message: "Unknown field. Expected one of: " + fields.map((f) => f.name).join(", ") });
  }
  for (const f of fields) {
    let v = input[f.name];
    const empty = v === undefined || v === null || (typeof v === "string" && v.trim() === "");
    if (empty) {
      if (f.required) errors.push({ field: f.name, message: f.label + " is required" });
      values[f.name] = f.type === "text" || f.type === "url" || f.type === "choice" ? "" : null;
      continue;
    }
    switch (f.type) {
      case "number":
      case "integer": {
        if (typeof v === "string" && /^\s*-?(\d+\.?\d*|\.\d+)\s*$/.test(v)) v = Number(v);
        if (typeof v !== "number" || !Number.isFinite(v)) { errors.push({ field: f.name, message: f.label + " must be a number" }); break; }
        if (f.type === "integer" && !Number.isInteger(v)) { errors.push({ field: f.name, message: f.label + " must be a whole number" }); break; }
        if (f.min !== null && f.min !== undefined && v < f.min) { errors.push({ field: f.name, message: f.label + " must be at least " + f.min }); break; }
        values[f.name] = v;
        break;
      }
      case "boolean": {
        if (v === "true" || v === "false") v = v === "true";
        if (typeof v !== "boolean") { errors.push({ field: f.name, message: f.label + " must be true or false" }); break; }
        values[f.name] = v;
        break;
      }
      case "date": {
        const s = typeof v === "string" ? v.trim() : "";
        const ok = /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
        if (!ok) { errors.push({ field: f.name, message: f.label + " must be a date like 2026-03-01" }); break; }
        values[f.name] = s;
        break;
      }
      case "url": {
        const s = typeof v === "string" ? v.trim() : "";
        let ok = false;
        try { const u = new URL(s); ok = u.protocol === "https:" || u.protocol === "http:"; } catch {}
        if (!ok) { errors.push({ field: f.name, message: f.label + " must be a web address starting with https://" }); break; }
        values[f.name] = s;
        break;
      }
      case "choice": {
        if (typeof v !== "string" || !f.choices.includes(v)) { errors.push({ field: f.name, message: f.label + " must be one of: " + f.choices.join(", ") }); break; }
        values[f.name] = v;
        break;
      }
      default: {
        if (typeof v !== "string") { errors.push({ field: f.name, message: f.label + " must be text" }); break; }
        values[f.name] = v;
      }
    }
  }
  return { errors, values };
}`;

export const FMT_SRC = String.raw`function fmtMessage(tpl, env) {
  return tpl.replace(/\{([a-z][a-z0-9_]*)\}/g, (m, k) => {
    if (!(k in env)) return m;
    const v = env[k];
    if (typeof v === "number") return String(Math.round(v * 10000) / 10000);
    return String(v);
  });
}`;

export type ValidateFn = (fields: any[], input: unknown) => { errors: { field: string; message: string }[]; values: Record<string, any> };
export const validateInput: ValidateFn = new Function(`"use strict"; ${VALIDATE_SRC}; return validateInput;`)();
export const fmtMessage: (tpl: string, env: Record<string, any>) => string = new Function(`"use strict"; ${FMT_SRC}; return fmtMessage;`)();
