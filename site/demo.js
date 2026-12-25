// The hero die runs the real tool Rote exported (demo/tool.mjs), unchanged. No model, no network after load.
import { run, fields } from "./demo/tool.mjs";

const form = document.getElementById("demo");
const values = document.getElementById("values");
const checks = document.getElementById("checks");
const stamp = document.getElementById("stamp");
const ink = document.getElementById("stamp-ink");
const spec = await fetch("demo/spec.json").then((r) => r.json());

const num = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const show = (format, v) =>
  typeof v !== "number" ? String(v) : format === "currency" ? money.format(v) : format === "ratio" ? `${num.format(v)}×` : format === "percent" ? `${num.format(v)}%` : num.format(v);

function el(tag, attrs = {}, text = "") {
  const e = document.createElement(tag);
  Object.assign(e, attrs);
  if (text) e.textContent = text;
  return e;
}

let last = null;
function render(press) {
  const input = {};
  for (const f of fields) {
    const raw = form.elements[f.name].value.trim().replace(/,/g, "");
    input[f.name] = raw === "" ? "" : Number.isFinite(Number(raw)) ? Number(raw) : raw;
  }
  const res = run(input);
  values.replaceChildren();
  checks.replaceChildren();
  for (const f of fields) form.elements[f.name].removeAttribute("aria-invalid");

  let kind = "clear", word = "All clear";
  if (!res.ok) {
    kind = "problem";
    word = res.error.code === "VALIDATION_ERROR" ? "Check values" : "Problem";
    for (const fe of res.error.fields ?? []) form.elements[fe.field]?.setAttribute("aria-invalid", "true");
    checks.append(el("li", { className: "err" }, res.error.message));
  } else {
    for (const o of spec.outputs) values.append(el("dt", {}, o.label), el("dd", {}, show(o.format, res.result[o.name])));
    const failed = res.checks.filter((c) => !c.passed && !c.skipped);
    for (const c of res.checks.filter((c) => !c.skipped)) {
      const li = el("li");
      li.append(el("span", { className: c.passed ? "ok" : c.severity === "error" ? "bad" : "warn", ariaHidden: "true" }, c.passed ? "✓" : "!"), el("span", {}, c.passed ? c.description : `${c.description}: ${c.message}`));
      checks.append(li);
    }
    if (failed.some((c) => c.severity === "error")) (kind = "problem"), (word = failed.length > 1 ? `${failed.length} problems` : "Problem");
    else if (failed.length) (kind = "warn"), (word = `OK · ${failed.length === 1 ? "1 warning" : `${failed.length} warnings`}`);
  }

  ink.textContent = word;
  stamp.className = `stamp ${kind === "clear" ? "" : kind}`;
  stamp.hidden = false;
  // Press only when the verdict changes, as in the app: a stamp used all day stays quiet.
  if (press && last !== word) {
    stamp.classList.remove("pressing");
    void stamp.offsetWidth;
    stamp.classList.add("pressing");
  }
  last = word;
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  render(true);
});
render(false);

// Copy buttons on install commands.
for (const pre of document.querySelectorAll(".copy")) {
  const b = el("button", { type: "button", className: "copy-btn" }, "Copy");
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(pre.querySelector("code").textContent);
      b.textContent = "Copied";
    } catch {
      b.textContent = "Select and copy";
    }
    setTimeout(() => (b.textContent = "Copy"), 1600);
  });
  pre.append(b);
}
