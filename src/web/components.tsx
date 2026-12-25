import { useEffect, useRef, useState } from "react";
import type { Field, Spec } from "../engine/spec";
import type { Job } from "./api";
import { Icon } from "./icons";
import { VerdictStamp } from "./stamp";
import { cleanLabel, fieldErrors, fmtValue, inputSummary, Values, verdictOf } from "./lib";

/** AI work in progress: named stages and elapsed time, never a bare spinner. */
export function Progress({ job, title }: { job: Job | null; title: string }) {
  const [t0] = useState(() => Date.now());
  const [, tick] = useState(0);
  useEffect(() => {
    const i = setInterval(() => tick((x) => x + 1), 500);
    return () => clearInterval(i);
  }, []);
  const secs = Math.floor((Date.now() - t0) / 1000);
  return (
    <div className="progress" role="status" aria-live="polite">
      <div className="p-head"><b>{title}</b><span className="muted">{secs}s</span></div>
      <ol>
        {(job?.steps ?? [{ label: "Starting…", state: "active" as const }]).map((s, i) => (
          <li key={i} className={s.state}>
            <span className="tick" aria-hidden="true">{s.state === "done" ? <Icon name="check" size={14} /> : s.state === "active" ? <span className="pulse" /> : <span className="dot-pending" />}</span>
            <span>{s.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ErrorNotice({ children, onRetry }: { children: React.ReactNode; onRetry?: () => void }) {
  return (
    <div className="notice error" role="alert">
      <Icon name="alert" />
      <div className="notice-body">
        <div>{children}</div>
        {onRetry ? <button className="btn small" onClick={onRetry}>Try again</button> : null}
      </div>
    </div>
  );
}

export function CopyButton({ text, label = "Copy", className = "btn small" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}
    >
      {done ? <Icon name="check" size={14} /> : null}
      <span aria-live="polite">{done ? "Copied" : label}</span>
    </button>
  );
}

export function CopyLine({ text, label }: { text: string; label: string }) {
  return (
    <div className="copyline">
      <code translate="no">{text}</code>
      <CopyButton text={text} label={label} className="copyline-btn" />
    </div>
  );
}

/** Two steps, labelled, so people always know where they are and what is left. */
export function Steps({ at, labels }: { at: number; labels: string[] }) {
  return (
    <ol className="steps" aria-label="Setup steps">
      {labels.map((l, i) => (
        <li key={l} className={i < at ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}>
          <span className="n" aria-hidden="true">{i < at ? <Icon name="check" size={12} /> : i + 1}</span>
          {l}
        </li>
      ))}
    </ol>
  );
}

/** The inputs a tool takes, as a plain form. Errors appear only on values that were typed and are wrong. */
export function InputsForm({ fields, values, onChange, errors, idPrefix }: { fields: Field[]; values: Values; onChange: (v: Values) => void; errors: Map<string, string>; idPrefix: string }) {
  return (
    <div className="form-grid">
      {fields.map((f) => {
        const err = errors.get(f.name);
        const id = `${idPrefix}-${f.name}`;
        const set = (v: string) => onChange({ ...values, [f.name]: v });
        const wide = f.type === "text" || f.type === "url";
        return (
          <div key={f.name} className={`field ${err ? "invalid" : ""} ${wide ? "wide" : ""}`}>
            <label htmlFor={id}>
              {cleanLabel(f.label)}
              {f.required ? null : <span className="opt"> (optional)</span>}
            </label>
            {f.type === "choice" || f.type === "boolean" ? (
              <select id={id} name={f.name} value={values[f.name] ?? ""} onChange={(e) => set(e.target.value)} aria-invalid={!!err} aria-describedby={`${id}-note`}>
                <option value="">Choose…</option>
                {f.type === "boolean" ? (
                  <>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </>
                ) : (
                  f.choices.map((c) => <option key={c} value={c}>{c}</option>)
                )}
              </select>
            ) : (
              <input
                id={id}
                name={f.name}
                type={f.type === "date" ? "date" : f.type === "url" ? "url" : "text"}
                inputMode={f.type === "number" || f.type === "integer" ? "decimal" : undefined}
                autoComplete="off"
                spellCheck={f.type === "text" ? undefined : false}
                value={values[f.name] ?? ""}
                onChange={(e) => set(e.target.value)}
                aria-invalid={!!err}
                aria-describedby={`${id}-note`}
              />
            )}
            <span id={`${id}-note`} className={err ? "err" : "help"}>{err ?? f.help}</span>
          </div>
        );
      })}
    </div>
  );
}


export function summaryText(spec: Spec, input: Record<string, unknown>, out: any) {
  const v = verdictOf(out, spec.inputs);
  const lines = [`${spec.name}: ${v.title}`, `For: ${inputSummary(spec.inputs, input)}`];
  if (out?.ok) {
    for (const [k, val] of Object.entries(out.result)) {
      const o = spec.outputs.find((x) => x.name === k);
      lines.push(`${o?.label ?? k}: ${fmtValue(o?.format, val)}`);
    }
    for (const c of out.checks) if (!c.skipped) lines.push(`${c.passed ? "✓" : c.severity === "warning" ? "!" : "✗"} ${c.description}${c.message ? `: ${c.message}` : ""}`);
  }
  return lines.join("\n");
}

/**
 * The result for exactly the values on screen. It always states which inputs it belongs to,
 * and dims while it catches up, so it can never pass for a result of different inputs.
 */
export function ResultPanel({ spec, out, input, values, updating, label, actions }: { spec: Spec; out: any; input: Record<string, unknown>; values: Values; updating: boolean; label?: string; actions?: React.ReactNode }) {
  const v = verdictOf(out, spec.inputs, values);
  const errs = fieldErrors(out, values);
  const checks: any[] = out?.ok ? out.checks : [];
  const failed = checks.filter((c) => !c.skipped && !c.passed);
  const passed = checks.filter((c) => !c.skipped && c.passed);
  const skipped = checks.filter((c) => c.skipped);
  // On narrow screens the result sits below the form; while it is out of view, a strip keeps the verdict in sight.
  const ref = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const firstOut = out?.ok ? Object.entries(out.result)[0] : undefined;
  const firstSpec = firstOut ? spec.outputs.find((x) => x.name === firstOut[0]) : undefined;
  return (
    <>
    <section ref={ref} className={`result ${v.kind} ${updating ? "updating" : ""}`} aria-label="Result">
      <div className="result-sheet" aria-live="polite" aria-busy={updating}>
        <header className={`result-head ${v.kind === "incomplete" ? "" : "stamped"}`}>
          <div className="result-title">
            {/* The stamp is the visible verdict; the heading carries the same words for screen readers. */}
            <h3 className={v.kind === "incomplete" ? "" : "sr-only"}>{v.title}</h3>
            <p className="for">{label ? `${label} · ` : ""}{Object.keys(input).length ? `For ${inputSummary(spec.inputs, input)}` : "Nothing filled in yet"}</p>
            {updating ? <span className="updating-note">Updating…</span> : null}
          </div>
          <VerdictStamp kind={v.kind} count={v.kind === "warn" ? failed.filter((c) => c.severity === "warning").length : failed.filter((c) => c.severity !== "warning").length} />
        </header>

        {out?.ok && Object.keys(out.result).length ? (
          <div className="outs">
            {Object.entries(out.result).map(([k, val]) => {
              const o = spec.outputs.find((x) => x.name === k);
              const long = typeof val === "string" && val.length > 28;
              return (
                <div key={k} className={`out ${long ? "long" : ""}`}>
                  <span className="out-label">{o?.label ?? k}</span>
                  <span className="out-value" translate={long ? "no" : undefined}>{fmtValue(o?.format, val)}</span>
                  {long ? <CopyButton text={String(val)} label={`Copy ${o?.label.toLowerCase() ?? "value"}`} /> : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {v.kind === "invalid" ? (
          <ul className="problems">
            {[...errs.entries()].map(([f, m]) => <li key={f}><b>{cleanLabel(spec.inputs.find((x) => x.name === f)?.label ?? f)}:</b> {m}</li>)}
          </ul>
        ) : null}
        {v.kind === "problem" && !out?.ok ? (
          <p className="problem-why">{spec.rules.find((r) => r.id === out.error.rule)?.description ? `Rule: ${spec.rules.find((r) => r.id === out.error.rule)!.description}` : null}</p>
        ) : null}

        {checks.length ? (
          <ul className="checks">
            {[...failed, ...passed].map((c) => (
              <li key={c.id} className={c.passed ? "pass" : c.severity === "warning" ? "warn" : "fail"}>
                <span className="ci" aria-hidden="true"><Icon name={c.passed ? "check" : c.severity === "warning" ? "alert" : "x"} size={15} /></span>
                <div>
                  <span className="sr-only">{c.passed ? "Passed: " : c.severity === "warning" ? "Warning: " : "Problem: "}</span>
                  {c.description}
                  {!c.passed && c.message ? <div className="m">{c.message}</div> : null}
                </div>
              </li>
            ))}
            {skipped.length ? (
              <li className="skip">
                <span className="ci" aria-hidden="true"><Icon name="minus" size={14} /></span>
                <div>{skipped.length === 1 ? `“${skipped[0].description}” doesn’t apply to these values` : `${skipped.length} rules don’t apply to these values`}</div>
              </li>
            ) : null}
          </ul>
        ) : null}
        {actions ? <footer className="result-actions">{actions}</footer> : null}
      </div>
    </section>
    {!inView ? (
      <button className={`peek ${v.kind}`} onClick={() => ref.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
        <span className="peek-verdict">{v.title}</span>
        {firstOut && firstSpec && !(typeof firstOut[1] === "string" && String(firstOut[1]).length > 28) ? <span className="peek-value">{firstSpec.label} {fmtValue(firstSpec.format, firstOut[1])}</span> : null}
        <span className="peek-go">See result</span>
      </button>
    ) : null}
    </>
  );
}
