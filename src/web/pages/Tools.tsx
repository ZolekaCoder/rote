import { useEffect, useMemo, useState } from "react";
import type { Field, Output } from "../../engine/spec";
import type { Category, TestOutcome } from "../../engine/testgen";
import { api, fmtDate, Run, ToolDetail } from "../api";
import { useApp } from "../App";
import { CopyLine, ErrorNotice, Strip } from "../components";
import { Icon } from "../icons";

const TABS = ["run", "tests", "api", "code", "versions"] as const;
type Tab = (typeof TABS)[number];

export function ToolsPage({ selected, tab }: { selected?: string; tab?: string }) {
  const { state, go } = useApp();
  const tools = state!.tools;
  const current = tools.find((t) => t.slug === selected) ?? tools[0];
  if (!tools.length) {
    const ready = state!.opportunities.find((o) => o.automatable && o.stage !== "found");
    return (
      <>
        <header className="page-head"><div><h1>No tools yet</h1><p>A tool appears here once you approve a spec's rules and compile it.</p></div></header>
        <div className="empty" style={{ marginTop: 20 }}>
          <p>Start from an opportunity: Rote drafts the spec from your chats, you approve each business rule, then it compiles and tests the code.</p>
          <button className="btn primary" onClick={() => go(ready ? `#/opportunities/${ready.id}` : "#/opportunities")}>Go to opportunities</button>
        </div>
      </>
    );
  }
  return (
    <>
      <header className="page-head">
        <div>
          <h1><span className="n">{tools.length}</span> tool{tools.length === 1 ? "" : "s"} compiled</h1>
          <p>Deterministic APIs built from your approved rules. They run here, over HTTP, or exported, with no AI and no API key.</p>
        </div>
      </header>
      <div className="workspace tools">
        <div className="ledger" role="navigation" aria-label="Tools">
          <div className="ledger-head" style={{ gridTemplateColumns: "70px 1fr 60px" }}><span>No.</span><span>Tool · tests · runs</span><span style={{ textAlign: "right" }}>Ver.</span></div>
          {tools.map((t) => (
            <a key={t.slug} href={`#/tools/${t.slug}`} className="row compiled" style={{ gridTemplateColumns: "70px 1fr 60px" }} aria-current={t.slug === current.slug ? "true" : undefined}>
              <span className="serial">{t.id}</span>
              <span>
                <span className="t">{t.name}</span>
                <span className="meta">
                  {t.tests.failed ? <span className="tag rule">{t.tests.failed} failing</span> : <span><b>{t.tests.passed}/{t.tests.total}</b> tests{t.tests.disagreements ? ` · ${t.tests.disagreements} differ from past AI` : ""}</span>}
                  <span><b>{t.runs}</b> run{t.runs === 1 ? "" : "s"}{t.apiRuns ? ` (${t.apiRuns} API)` : ""}</span>
                </span>
              </span>
              <span className="end">v{t.version}</span>
            </a>
          ))}
        </div>
        <ToolDetailView key={current.slug} slug={current.slug} tab={(TABS as readonly string[]).includes(tab ?? "") ? (tab as Tab) : "run"} />
      </div>
    </>
  );
}

function ToolDetailView({ slug, tab }: { slug: string; tab: Tab }) {
  const { refresh, go } = useApp();
  const [tool, setTool] = useState<ToolDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => api.tool(slug).then(setTool, (e) => setError(e.message));
  useEffect(() => { load(); }, [slug]);
  if (error) return <ErrorNotice onRetry={load}>{error}</ErrorNotice>;
  if (!tool) return <section className="sheet"><div className="skeleton" style={{ height: 28, width: "50%" }} /><div className="skeleton" style={{ height: 300 }} /></section>;
  const r = tool.report;
  return (
    <section className="sheet" aria-label={tool.name}>
      <div className="sheet-head">
        <div>
          <h2>{tool.name}</h2>
          <p className="who">{tool.summary}</p>
        </div>
        <div style={{ textAlign: "right" }}>
          <span className="serial">No. {tool.id} · v{tool.version}</span>
          <p className="mono muted" style={{ fontSize: 11.5, marginTop: 2 }}>#{tool.sourceHash} · {fmtDate(tool.compiledAt)}</p>
        </div>
      </div>
      <Strip stage={r.failed ? "compiled" : "tested"} approved={tool.spec.rules.filter((x) => x.status !== "proposed").length} total={tool.spec.rules.length} tests={{ passed: r.total - r.failed, total: r.total, failed: r.failed }} />
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => go(`#/tools/${slug}/${t}`)}>
            {t === "run" ? "Run" : t === "tests" ? "Tests" : t === "api" ? "API & export" : t === "code" ? "Generated code" : "Versions"}
            {t === "tests" ? <span className="count">{r.total - r.failed}/{r.total}</span> : t === "run" ? <span className="count">{tool.recentRuns.length || ""}</span> : null}
          </button>
        ))}
      </div>
      {tab === "run" ? <RunTab tool={tool} onRan={() => { load(); refresh(); }} /> : tab === "tests" ? <TestsTab tool={tool} /> : tab === "api" ? <ApiTab tool={tool} /> : tab === "code" ? <CodeTab tool={tool} /> : <VersionsTab tool={tool} />}
    </section>
  );
}

function initialValues(fields: Field[]) {
  return Object.fromEntries(fields.map((f) => [f.name, f.example === undefined || f.example === null ? "" : String(f.example)]));
}

function toInput(fields: Field[], values: Record<string, string>) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.name] ?? "";
    if (v === "") continue;
    if (f.type === "number" || f.type === "integer") out[f.name] = /^\s*-?(\d+\.?\d*|\.\d+)\s*$/.test(v) ? Number(v) : v;
    else if (f.type === "boolean") out[f.name] = v === "true";
    else out[f.name] = v;
  }
  return out;
}

function fmtOut(o: Output | undefined, v: unknown) {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") {
    if (o?.format === "currency") return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (o?.format === "percent") return `${v}%`;
    if (o?.format === "ratio") return `${v}×`;
    return String(v);
  }
  return String(v);
}

function RunTab({ tool, onRan }: { tool: ToolDetail; onRan: () => void }) {
  const fields = tool.spec.inputs;
  const [values, setValues] = useState<Record<string, string>>(() => initialValues(fields));
  const [run, setRun] = useState<Run | null>(tool.recentRuns[0] ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(0);
  const fieldErrors = useMemo(() => {
    const m = new Map<string, string>();
    if (run && !run.output.ok && run.output.error.fields) for (const f of run.output.error.fields) m.set(f.field, f.message);
    return m;
  }, [run]);

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const r = await api.run(tool.slug, toInput(fields, values));
      setRun(r);
      setFlash((x) => x + 1);
      onRan();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const out = run?.output;
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <form className="section" onSubmit={(e) => { e.preventDefault(); go(); }} noValidate>
        <span className="box-label" style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Inputs</span>
          {tool.spec.examples.length ? (
            <select aria-label="Load a past case" style={{ maxWidth: "62%", minWidth: 0, textOverflow: "ellipsis", border: 0, background: "transparent", color: "var(--carbon)", fontSize: 12, textTransform: "none", letterSpacing: 0, cursor: "pointer" }} value="" onChange={(e) => {
              const ex = tool.spec.examples[Number(e.target.value)];
              if (ex) setValues({ ...Object.fromEntries(fields.map((f) => [f.name, ""])), ...Object.fromEntries(Object.entries(ex.input).map(([k, v]) => [k, String(v)])) });
            }}>
              <option value="">Load a case from your chats…</option>
              {tool.spec.examples.map((ex, i) => <option key={i} value={i}>{ex.note}</option>)}
            </select>
          ) : null}
        </span>
        <div className="grid-form">
          {fields.map((f) => {
            const err = fieldErrors.get(f.name);
            const id = `in-${f.name}`;
            return (
              <div key={f.name} className={`field ${err ? "invalid" : ""}`} style={f.type === "text" || f.type === "url" ? { gridColumn: "1 / -1" } : undefined}>
                <label htmlFor={id}>{f.label}{f.required ? "" : " (optional)"}</label>
                {f.type === "choice" ? (
                  <select id={id} value={values[f.name]} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} aria-invalid={!!err}>
                    <option value="">Choose…</option>
                    {f.choices.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                ) : f.type === "boolean" ? (
                  <select id={id} value={values[f.name]} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}><option value="">Choose…</option><option value="true">Yes</option><option value="false">No</option></select>
                ) : (
                  <input id={id} type={f.type === "date" ? "date" : "text"} inputMode={f.type === "number" || f.type === "integer" ? "decimal" : f.type === "url" ? "url" : undefined} value={values[f.name]} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} aria-invalid={!!err} aria-describedby={err ? `${id}-err` : undefined} />
                )}
                {err ? <span className="err" id={`${id}-err`}>{err}</span> : f.help ? <span className="help">{f.help}</span> : null}
              </div>
            );
          })}
        </div>
        <div className="actions">
          <button className="btn primary" type="submit" disabled={busy}>{busy ? "Running…" : `Run ${tool.name}`}</button>
          <button className="btn" type="button" onClick={() => setValues(initialValues(fields))}>Reset</button>
          <span className="note">Runs v{tool.version} locally. No AI call.</span>
        </div>
      </form>
      {error ? <ErrorNotice>{error}</ErrorNotice> : null}
      {run && out ? (
        <div className="receipt" key={flash}>
          <div className={flash ? "flash" : ""}>
            <div className="r-head">
              <span className="serial">No. {run.id}</span>
              {out.ok ? (
                tool.spec.rules.some((r) => r.kind === "check" && r.status === "approved") ? <span className={`verdict ${out.passed ? "ok" : "bad"}`}>{out.passed ? "Passes every rule" : `${out.checks.filter((c: any) => !c.passed && c.severity === "error").length} rule${out.checks.filter((c: any) => !c.passed && c.severity === "error").length === 1 ? "" : "s"} broken`}</span> : <span className="verdict ok">Computed</span>
              ) : (
                <span className="verdict bad">{out.error.code === "VALIDATION_ERROR" ? "Check the inputs" : out.error.code === "RULE_VIOLATION" ? `Rejected by ${out.error.rule}` : "Couldn't compute"}</span>
              )}
              <span className="mono muted" style={{ fontSize: 11.5 }}>v{run.version} · {run.via === "api" ? "via API" : "in app"} · {run.ms < 1 ? "<1" : run.ms} ms</span>
            </div>
            {out.ok ? (
              <>
                {Object.keys(out.result).length ? (
                  <div className="outs">
                    {Object.entries(out.result).map(([k, v]) => {
                      const o = tool.spec.outputs.find((x) => x.name === k);
                      const wide = typeof v === "string" && v.length > 24;
                      return (
                        <div key={k} className={`out ${wide ? "wide" : ""}`}>
                          <div className="box-label" style={{ textTransform: "none", letterSpacing: 0, fontWeight: 500, fontSize: 11 }}>{o?.label ?? k}</div>
                          <div className="v">{fmtOut(o, v)}</div>
                          {wide ? <div style={{ marginTop: 8 }}><CopyLine text={String(v)} /></div> : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
                <div className="checks">
                  {out.checks.map((c: any) => (
                    <div key={c.id} className={`c ${c.skipped ? "skip" : c.passed ? "" : c.severity === "warning" ? "warnc" : "fail"}`}>
                      <span style={{ color: c.passed ? "var(--carbon)" : "var(--rule)" }}>{c.skipped ? <Icon name="minus" size={14} /> : c.passed ? <Icon name="check" size={15} /> : <Icon name={c.severity === "warning" ? "alert" : "x"} size={15} />}</span>
                      <span className="serial">{c.id}</span>
                      <div>{c.description}{c.skipped ? <span className="muted"> · doesn't apply here</span> : null}{c.message ? <div className="m">{c.message}</div> : null}</div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div style={{ padding: "10px 12px" }}>
                <p><b className="mono" style={{ color: "var(--rule)" }}>{out.error.code}</b> {out.error.message}</p>
                {out.error.fields ? <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{out.error.fields.map((f: any) => <li key={f.field + f.message}><code>{f.field}</code>: {f.message}</li>)}</ul> : null}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="empty"><p className="muted">Run the tool to get a numbered receipt. Every run is logged under Runs with its exact inputs and version.</p></div>
      )}
    </div>
  );
}

const CAT: Record<Category, { label: string; blurb: string }> = {
  history: { label: "From your chats", blurb: "Inputs you gave before, checked against what the AI answered then" },
  boundary: { label: "Boundaries", blurb: "At, just inside and just outside every approved limit" },
  invalid: { label: "Bad input", blurb: "Missing, malformed and unknown fields must fail clearly" },
  unseen: { label: "Never seen", blurb: "Generated inputs: same as the reference, twice, never a crash" },
};

function TestsTab({ tool }: { tool: ToolDetail }) {
  const r = tool.report;
  const [cat, setCat] = useState<Category | "all">("all");
  const rows = r.outcomes.filter((o) => cat === "all" || o.category === cat);
  const { openConversation } = useApp();
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="tally" role="group" aria-label="Filter tests by kind">
        {(Object.keys(CAT) as Category[]).map((c) => (
          <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(cat === c ? "all" : c)}>
            <span className="box-label">{CAT[c].label}</span>
            <div className={`v ${r.byCategory[c].passed < r.byCategory[c].total ? "bad" : ""}`}>{c === "unseen" ? r.fuzz.runs : `${r.byCategory[c].passed}/${r.byCategory[c].total}`}</div>
            <p>{c === "unseen" ? `${r.fuzz.mismatches + r.fuzz.crashes + r.fuzz.nondeterministic === 0 ? "all match the reference" : "problems found"}` : CAT[c].blurb}</p>
          </button>
        ))}
      </div>
      {r.disagreements ? (
        <div className="notice warn"><Icon name="alert" /><span><b>The tool disagrees with {r.disagreements} past AI answer{r.disagreements === 1 ? "" : "s"}.</b> Rote recomputed them from your approved rules. Read the chat to see which was right; past answers don't fail the build.</span></div>
      ) : null}
      {r.failed ? <ErrorNotice>{r.failed} test{r.failed === 1 ? "" : "s"} failed. The tool still runs, but check the failing cases before relying on it.</ErrorNotice> : null}
      {cat !== "all" ? <p style={{ fontSize: 13 }}>Showing {CAT[cat].label.toLowerCase()} · <button className="btn quiet small" onClick={() => setCat("all")}>Show all {r.total}</button></p> : null}
      <table className="ruled">
        <colgroup><col style={{ width: 60 }} /><col style={{ width: "28%" }} /><col style={{ width: "22%" }} /><col /><col style={{ width: 128 }} /></colgroup>
        <thead><tr><th>No.</th><th>Case</th><th>Expected</th><th>Tool gave</th><th>Result</th></tr></thead>
        <tbody>
          {rows.map((o: TestOutcome) => (
            <tr key={o.id} className={o.status === "fail" ? "fail" : o.status === "disagree" ? "disagree" : ""}>
              <td><span className="serial">{o.id}</span></td>
              <td>
                {o.name}
                {o.source ? <div><button className="btn quiet small" style={{ padding: 0, minHeight: 0 }} onClick={() => openConversation(o.source!.conversationId)}>{o.source.conversationId}</button></div> : null}
                {o.input && o.category !== "history" ? <div className="mono muted" style={{ fontSize: 11, marginTop: 2 }}>{JSON.stringify(o.input).slice(0, 110)}{JSON.stringify(o.input).length > 110 ? "…" : ""}</div> : null}
              </td>
              <td className="mono">{o.expected.split(", ").map((x, i) => <div key={i}>{x}</div>)}</td>
              <td className="mono">{o.actual.split(/, (?=[a-z_]+ = |R\d+ )/).map((x, i) => <div key={i}>{x}</div>)}{o.detail && o.status !== "pass" ? <div style={{ color: "var(--rule)", fontFamily: "var(--ui)", fontSize: 12, marginTop: 4 }}>{o.detail}</div> : null}</td>
              <td>{o.status === "pass" ? <span className="tag carbon">Pass</span> : o.status === "disagree" ? <span className="tag canary">Past AI differs</span> : <span className="tag rule">Fail</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted" style={{ fontSize: 12 }}>Every case also checks that the compiled code returns exactly what the reference interpreter returns for the approved spec. Generated inputs use seed {r.fuzz.seed}, so this report can be reproduced.</p>
    </div>
  );
}

function ApiTab({ tool }: { tool: ToolDetail }) {
  const url = `${location.origin}/t/${tool.slug}`;
  const example = JSON.stringify(Object.fromEntries(tool.spec.inputs.map((f) => [f.name, f.example])));
  const curl = `curl -s ${url} -H 'content-type: application/json' -d '${example.replace(/'/g, "'\\''")}'`;
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div className="section">
        <span className="box-label">Endpoint</span>
        <CopyLine text={`POST ${url}`} />
        <p className="muted" style={{ fontSize: 12.5 }}>JSON in, JSON out. 200 with results and rule checks; 422 with a field-level error code. No key, no AI.</p>
      </div>
      <div className="section">
        <span className="box-label">Try it from a terminal</span>
        <CopyLine text={curl} />
      </div>
      <div className="section">
        <span className="box-label">Take it with you</span>
        <div className="actions">
          <a className="btn primary" href={`/api/tools/${tool.slug}/export`} download><Icon name="download" /> Download package (.zip)</a>
          <a className="btn" href={`/t/${tool.slug}/openapi.json`} target="_blank" rel="noreferrer">OpenAPI 3.1 <Icon name="external" size={14} /></a>
        </div>
        <p className="muted" style={{ fontSize: 12.5 }}>The package holds <code>tool.mjs</code> (no dependencies), <code>server.mjs</code>, <code>tool.test.mjs</code> with {tool.report.total - 1} pinned cases (<code>node --test</code>), JSON Schemas, OpenAPI and the approved spec.</p>
      </div>
      <div className="section">
        <span className="box-label">Input schema</span>
        <pre className="code">{JSON.stringify(tool.openapi?.paths?.[`/t/${tool.slug}`]?.post?.requestBody?.content?.["application/json"]?.schema ?? {}, null, 2)}</pre>
      </div>
    </div>
  );
}

function CodeTab({ tool }: { tool: ToolDetail }) {
  const lines = tool.source.split("\n");
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <p className="muted" style={{ fontSize: 13 }}>Compiled from the approved spec using {tool.opsUsed.length} library operations: <span className="mono carbon">{tool.opsUsed.join(", ")}</span>. This is the exact file the API runs and the export contains.</p>
      <pre className="code" aria-label="Generated source">
        {lines.map((l, i) => <div key={i} className={l.trim().startsWith("//") ? "cm" : undefined}>{l || " "}</div>)}
      </pre>
    </div>
  );
}

function VersionsTab({ tool }: { tool: ToolDetail }) {
  return (
    <table className="ruled">
      <thead><tr><th>Version</th><th>Compiled</th><th>Tests</th><th>Source hash</th></tr></thead>
      <tbody>
        {[...tool.versions].reverse().map((v) => (
          <tr key={v.version}>
            <td className="mono">v{v.version}{v.version === tool.version ? " (live)" : ""}</td>
            <td>{new Date(v.compiledAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
            <td className="mono">{v.total - v.failed}/{v.total}</td>
            <td className="mono">#{v.sourceHash}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
