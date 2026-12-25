import { useEffect, useMemo, useRef, useState } from "react";
import type { Spec } from "../../engine/spec";
import type { Category, TestOutcome } from "../../engine/testgen";
import { api, fmtDateTime, LibraryView, Run, ToolDetail } from "../api";
import { handoff, useApp } from "../App";
import { CopyButton, CopyLine, ErrorNotice, InputsForm, ResultPanel, summaryText } from "../components";
import { Icon } from "../icons";
import { press } from "../sound";
import { Die, Impressions, PictoKind, pictoFor } from "../stamp";
import { distinctExamples, initialValues, inputSummary, keyOf, paramsOfRule, plural, RULE_KIND_TEXT, ruleKind, toInput, Values, verdictOf } from "../lib";

const TABS = [
  { key: "use", label: "Use" },
  { key: "checks", label: "What it checks" },
  { key: "share", label: "Use it elsewhere" },
  { key: "history", label: "History" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export function ToolsPage({ slug, tab }: { slug?: string; tab?: string }) {
  const { state } = useApp();
  const tool = slug ? state!.tools.find((t) => t.slug === slug) : undefined;
  if (slug && tool) return <ToolView key={slug} slug={slug} tab={(TABS.map((t) => t.key) as string[]).includes(tab ?? "") ? (tab as Tab) : "use"} />;
  return <Gallery missing={slug && !tool ? slug : undefined} />;
}

/** Home once tools exist: what you own and can use right now (Shortcuts' "My Shortcuts"). */
function Gallery({ missing }: { missing?: string }) {
  const { state } = useApp();
  const s = state!;
  const remaining = s.opportunities.filter((o) => o.automatable === true && !o.toolSlug);
  return (
    <div className="page">
      <header className="page-head">
        <h1>Your tools</h1>
        <p>Fill in the values and get the answer straight away. Same answer every time, no AI.</p>
      </header>
      {missing ? <div className="notice warn"><Icon name="alert" /><span>There’s no tool called “{missing}” any more.</span></div> : null}
      {remaining.length ? (
        <div className="notice plain">
          <div className="notice-body">
            <span><b>{remaining.length === 1 ? "1 more job" : `${remaining.length} more jobs`} from your chats could become tools,</b> starting with “{remaining.sort((a, b) => b.count - a.count)[0].name}”.</span>
            <a className="btn small" href="#/suggestions">See suggestions</a>
          </div>
        </div>
      ) : null}
      {s.tools.length ? (
        <ul className="tool-list">
          {s.tools.map((t) => (
            <li key={t.slug}>
              <a href={`#/tools/${t.slug}`} className="tool-row">
                <Die kind={pictoFor(t.name, t.slug)} size="m" />
                <span className="tr-main">
                  <span className="tr-name">{t.name}</span>
                  <span className="tr-sum">{t.summary}</span>
                </span>
                <span className="tr-meta">
                  {t.tests.failed ? <span className="bad">{plural(t.tests.failed, "test")} failing</span> : <span>Tested</span>}
                  <span>{t.runs ? `Used ${plural(t.runs, "time")}` : "Not used yet"}</span>
                </span>
                <span className="tr-go">Use <Icon name="chev" size={14} /></span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <p><b>No tools yet.</b> Pick a job from your suggestions, check its rules, and it becomes a tool here.</p>
          <a className="btn primary" href="#/suggestions">See suggestions</a>
        </div>
      )}
      {s.tools.length ? <p className="muted"><a href="#/activity">See everything your tools have done</a></p> : null}
    </div>
  );
}

function ToolView({ slug, tab }: { slug: string; tab: Tab }) {
  const { refresh, state } = useApp();
  const [tool, setTool] = useState<ToolDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [created] = useState(() => (handoff.created?.slug === slug ? handoff.created : undefined));
  useEffect(() => () => { if (handoff.created?.slug === slug) handoff.created = undefined; }, [slug]);
  const load = () => api.tool(slug).then(setTool, (e) => setError(e.message));
  useEffect(() => { load(); }, [slug]);
  if (error) return <div className="page"><ErrorNotice onRetry={load}>{error}</ErrorNotice></div>;
  if (!tool) return <div className="page loading-skel" aria-hidden="true"><div className="skeleton" style={{ height: 28, width: "40%" }} /><div className="skeleton" style={{ height: 240 }} /></div>;
  const r = tool.report;
  const asked = state?.opportunities.find((o) => o.id === tool.oppId)?.askedAt;
  return (
    <div className="page">
      <a className="back" href="#/tools"><Icon name="back" size={16} /> Your tools</a>
      <header className="tool-head">
        <FreshDie kind={pictoFor(tool.name, tool.slug)} fresh={!!created} />
        <div>
          <h1>{tool.name}</h1>
          <p>{tool.summary}</p>
          {asked?.length ? (
            <div className="tool-asked">
              <Impressions kind={pictoFor(tool.name, tool.slug)} dates={asked} />
              <span>Asked {plural(asked.length, "time")} in your chats before it was a tool</span>
            </div>
          ) : null}
        </div>
      </header>
      {created ? <CreatedBanner tool={tool} updated={created.updated} /> : (
        <p className="trust">
          <Icon name="check" size={14} />
          {r.failed ? <span className="bad">{plural(r.failed, "test")} failing: check “What it checks” before relying on it.</span> : <span>Tested on {plural(r.byCategory.history.total, "past answer")} from your chats and {r.fuzz.runs} made-up cases. No AI involved.</span>}
        </p>
      )}
      <nav className="tabs" aria-label={`${tool.name} sections`}>
        {TABS.map((t) => (
          <a key={t.key} href={`#/tools/${slug}${t.key === "use" ? "" : `/${t.key}`}`} aria-current={tab === t.key ? "page" : undefined}>{t.label}</a>
        ))}
      </nav>
      {tab === "use" ? <UseTab tool={tool} onSaved={() => { load(); refresh(); }} /> : tab === "checks" ? <ChecksTab tool={tool} /> : tab === "share" ? <ShareTab tool={tool} /> : <HistoryTab tool={tool} />}
    </div>
  );
}

/** The tool's stamp. When it was just made, it is pressed onto the page once, with the one big thud Rote makes. */
function FreshDie({ kind, fresh }: { kind: PictoKind; fresh: boolean }) {
  useEffect(() => { if (fresh) press("big"); }, [fresh]);
  return <span className={`tool-die ${fresh ? "fresh" : ""}`}><Die kind={kind} size="l" /></span>;
}

/** The moment a tool is made: say what it can do and how well, in the person's terms (Amershi G1, G2). */
function CreatedBanner({ tool, updated }: { tool: ToolDetail; updated: boolean }) {
  const r = tool.report;
  const h = r.byCategory.history;
  const matched = r.outcomes.filter((o) => o.category === "history" && o.status === "pass").length;
  const fuzzOk = r.fuzz.mismatches + r.fuzz.crashes + r.fuzz.nondeterministic === 0;
  return (
    <div className={`notice ${r.failed ? "error" : "success"}`} role="status">
      <Icon name={r.failed ? "alert" : "check"} />
      <div>
        <b>{updated ? `${tool.name} is updated.` : `${tool.name} is ready to use.`}</b>{" "}
        Rote tested it on your chats first: it gives the same answer as before in {matched} of {plural(h.total, "past case")}
        {r.disagreements ? <>, and differs in {r.disagreements}, where your AI’s old answer looks wrong (<a href={`#/tools/${tool.slug}/checks`}>see which</a>)</> : null}.
        {" "}{r.byCategory.boundary.passed === r.byCategory.boundary.total && r.byCategory.invalid.passed === r.byCategory.invalid.total ? "It also handled every limit and bad value correctly" : "Some limits or bad values were not handled as expected"}{fuzzOk ? `, and stayed consistent across ${r.fuzz.runs} made-up cases` : `, and went wrong on some made-up cases`}.
        {r.failed ? <> {plural(r.failed, "test")} failed, so check “What it checks” before relying on it.</> : null}
      </div>
    </div>
  );
}

function dedupExamples(spec: Spec) {
  return distinctExamples(spec.examples);
}

/**
 * Use: the result is computed by the real tool for exactly the values on screen, as you type.
 * It is never seeded from an older run, so it cannot describe different inputs.
 */
function UseTab({ tool, onSaved }: { tool: ToolDetail; onSaved: () => void }) {
  const { toast } = useApp();
  const spec = tool.spec;
  const examples = useMemo(() => dedupExamples(spec), [spec]);
  const [values, setValues] = useState<Values>(() => {
    const h = handoff.inputs?.slug === tool.slug ? handoff.inputs.input : undefined;
    handoff.inputs = undefined;
    return initialValues(spec.inputs, h ?? examples[0]?.input);
  });
  const [result, setResult] = useState<{ key: string; run: Run } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const key = keyOf(values);
  const input = useMemo(() => toInput(spec.inputs, values), [values, spec]);
  const seq = useRef(0);

  useEffect(() => {
    const my = ++seq.current;
    const t = setTimeout(() => {
      api.preview(tool.slug, input).then(
        (run) => { if (my === seq.current) { setResult({ key, run }); setError(null); } },
        (e) => { if (my === seq.current) setError(e.message); },
      );
    }, 180);
    return () => clearTimeout(t);
  }, [key]);

  const out = result?.run.output;
  const updating = !result || result.key !== key;
  const matching = examples.find((e) => keyOf(initialValues(spec.inputs, e.input)) === key);
  const v = out ? verdictOf(out, spec.inputs, values) : null;
  const canSave = !updating && out && v && v.kind !== "incomplete" && v.kind !== "invalid";

  async function save() {
    setSaving(true);
    try {
      await api.run(tool.slug, input);
      toast("Saved to this tool’s history");
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="use-grid">
      <div className="use-form">
        {examples.length ? (
          <div className="cases" role="group" aria-label="Past cases from your chats">
            <span className="cases-label">Fill in a case from your chats:</span>
            {examples.slice(0, 6).map((e, i) => (
              <button key={i} className="chip" aria-pressed={e === matching} onClick={() => setValues(initialValues(spec.inputs, e.input))}>{e.note}</button>
            ))}
            <button className="chip quiet" onClick={() => setValues(Object.fromEntries(spec.inputs.map((f) => [f.name, ""])))}>Clear all</button>
          </div>
        ) : null}
        <InputsForm fields={spec.inputs} values={values} onChange={setValues} errors={out && !updating ? fieldErrorsFor(out, values) : new Map()} idPrefix="use" />
      </div>
      <div>
        {error ? <ErrorNotice>{error}</ErrorNotice> : null}
        {out ? (
          <ResultPanel
            spec={spec}
            out={out}
            input={updating ? input : (result!.run.input as Record<string, unknown>)}
            values={values}
            updating={updating}
            actions={
              <>
                <button className="btn primary" disabled={!canSave || saving} onClick={save}>{saving ? "Saving…" : "Save to history"}</button>
                {canSave ? <CopyButton text={summaryText(spec, input, out)} label="Copy summary" /> : null}
              </>
            }
          />
        ) : (
          <div className="result updating"><div className="result-sheet"><p className="muted">Working it out…</p></div></div>
        )}
      </div>
    </div>
  );
}

function fieldErrorsFor(out: any, values: Values) {
  const m = new Map<string, string>();
  if (!out.ok && out.error.fields) for (const f of out.error.fields) if ((values[f.field] ?? "") !== "") m.set(f.field, f.message);
  return m;
}

function parsePairs(s: string) {
  const m = new Map<string, string>();
  for (const part of s.split(/, (?=[a-z_]+ = |R\d+ )/)) {
    const a = part.match(/^([a-z_]+) = (.*)$/) ?? part.match(/^(R\d+) (passes|fails)$/);
    if (a) m.set(a[1], a[2]);
  }
  return m;
}

/** Only what differs between the past AI answer and the tool, in the person's labels. */
function differences(spec: Spec, expected: string, actual: string) {
  const e = parsePairs(expected), a = parsePairs(actual);
  return [...e.entries()]
    .filter(([k, v]) => a.get(k) !== v)
    .map(([k, v]) => {
      const o = spec.outputs.find((x) => x.name === k);
      const r = spec.rules.find((x) => x.id === k);
      const label = o?.label ?? r?.description ?? k;
      const fmt = (x?: string) => (x === "passes" ? "OK" : x === "fails" ? "a problem" : x ?? "—");
      return { label, ai: fmt(v), rote: fmt(a.get(k)) };
    });
}

/** "roas = 3.48, R5 fails" → "ROAS 3.48 · CAC ceiling: problem", in the person's labels. */
function humanize(spec: Spec, s: string) {
  if (!s) return "—";
  return s
    .split(/, (?=[a-z_]+ = |R\d+ )/)
    .map((part) => {
      const m = part.match(/^([a-z_]+) = (.*)$/);
      if (m) {
        const o = spec.outputs.find((x) => x.name === m[1]);
        return `${o?.label ?? m[1]}: ${m[2]}`;
      }
      const r = part.match(/^(R\d+) (passes|fails)$/);
      if (r) {
        const rule = spec.rules.find((x) => x.id === r[1]);
        return `${rule?.description ?? r[1]}: ${r[2] === "passes" ? "OK" : "problem"}`;
      }
      return part.replace(/[A-Z_]{6,}/g, (c) => c.toLowerCase().replace(/_/g, " "));
    })
    .join("\n");
}

const CAT: Record<Category, string> = { history: "From your chats", boundary: "At your limits", invalid: "Bad values", unseen: "Made-up cases" };

function ChecksTab({ tool }: { tool: ToolDetail }) {
  const { openConversation } = useApp();
  const spec = tool.spec;
  const r = tool.report;
  const kept = spec.rules.filter((x) => x.status !== "rejected");
  const dropped = spec.rules.filter((x) => x.status === "rejected");
  const differing = r.outcomes.filter((o) => o.status === "disagree");
  const failing = r.outcomes.filter((o) => o.status === "fail");
  const fuzzOk = r.fuzz.mismatches + r.fuzz.crashes + r.fuzz.nondeterministic === 0;
  const [showAll, setShowAll] = useState(false);
  return (
    <div className="tab-body">
      <section className="section">
        <div className="section-head">
          <h2>What it checks</h2>
          <a className="btn small" href={`#/suggestions/${tool.oppId}`}><Icon name="edit" size={14} /> Change rules or numbers</a>
        </div>
        <ul className="rule-list">
          {kept.map((x) => {
            const ps = paramsOfRule(x, spec.params);
            return (
              <li key={x.id}>
                <span className={`kind ${ruleKind(x)}`}>{RULE_KIND_TEXT[ruleKind(x)]}</span>
                <span className="rl-desc">{x.description}</span>
                {ps.length ? <span className="rl-uses">{ps.map((p) => `${p.label}: ${p.value}`).join(" · ")}</span> : null}
              </li>
            );
          })}
        </ul>
        {dropped.length ? <p className="muted small">You chose not to check: {dropped.map((x) => x.description).join("; ")}.</p> : null}
      </section>

      <section className="section">
        <h2>How we know it’s right</h2>
        <ul className="proof">
          <li className={failing.some((o) => o.category === "history") ? "bad" : ""}>
            <b>Your past answers.</b> Rote re-ran {plural(r.byCategory.history.total, "case")} from your chats. {r.disagreements ? `${r.outcomes.filter((o) => o.category === "history" && o.status === "pass").length} match what your AI said; ${r.disagreements} differ (see below).` : "Every one matches what your AI said."}
          </li>
          <li className={r.byCategory.boundary.passed < r.byCategory.boundary.total ? "bad" : ""}>
            <b>Your limits.</b> {r.byCategory.boundary.passed} of {r.byCategory.boundary.total} cases right at, just under and just over each limit you set.
          </li>
          <li className={r.byCategory.invalid.passed < r.byCategory.invalid.total ? "bad" : ""}>
            <b>Bad values.</b> {r.byCategory.invalid.passed} of {r.byCategory.invalid.total} cases with missing or wrong values got a clear message instead of a wrong answer.
          </li>
          <li className={fuzzOk ? "" : "bad"}>
            <b>Made-up cases.</b> {fuzzOk ? `${r.fuzz.runs} random cases it had never seen: the same answer every time, and never a crash.` : `${r.fuzz.mismatches + r.fuzz.crashes + r.fuzz.nondeterministic} of ${r.fuzz.runs} random cases went wrong.`}
          </li>
        </ul>

        {differing.length ? (
          <div className="past differs">
            <p><b>Where Rote and your AI disagree.</b> Rote worked these out from the rules you approved. Read each chat to see which answer is right; past AI answers can contain mistakes.</p>
            <ul className="disagree-list">
              {differing.map((o) => (
                <li key={o.id}>
                  <span className="dl-case">{o.source?.note ?? o.name}</span>
                  {differences(spec, o.expected, o.actual).map((d) => <span key={d.label}>{d.label}: your AI said <b>{d.ai}</b>, Rote gives <b>{d.rote}</b></span>)}
                  {o.source ? <button className="link small" onClick={() => openConversation(o.source!.conversationId)}>Read the chat</button> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {failing.length ? <ErrorNotice>{plural(failing.length, "test")} failed. The tool still runs, but look at the failing cases below before relying on it.</ErrorNotice> : null}

        <details className="disclose" open={showAll} onToggle={(e) => setShowAll((e.target as HTMLDetailsElement).open)}>
          <summary>See all {r.total} test cases</summary>
          {showAll ? (
            <div className="disclose-body">
              <div className="table-scroll">
                <table className="ruled">
                  <thead><tr><th>Kind</th><th>Case</th><th>Expected</th><th>Tool gave</th><th>Result</th></tr></thead>
                  <tbody>
                    {r.outcomes.map((o: TestOutcome) => (
                      <tr key={o.id} className={o.status}>
                        <td>{CAT[o.category]}</td>
                        <td>{o.source?.note ?? o.name}</td>
                        <td className="pre">{humanize(spec, o.expected)}</td>
                        <td className="pre">{humanize(spec, o.actual)}</td>
                        <td>{o.status === "pass" ? "As expected" : o.status === "disagree" ? "Differs from past AI" : <span className="bad">Failed</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted small">Every case also compares the tool with a separate reference version of the same rules. Made-up cases use seed {r.fuzz.seed}, so the test can be repeated exactly.</p>
            </div>
          ) : null}
        </details>
      </section>
    </div>
  );
}

/** Save the tool to your library so Claude and other AI apps can call it through your connector. */
function LibrarySection({ tool }: { tool: ToolDetail }) {
  const { state, toast } = useApp();
  const [lib, setLib] = useState<LibraryView | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.library().then(setLib, () => setLib(null)); }, [tool.slug]);
  const entry = lib?.tools.find((t) => t.slug === tool.slug && t.workspace === state?.workspaceId);
  async function toggle() {
    setBusy(true);
    try {
      if (entry) { setLib(await api.libraryRemove(entry.name)); toast(`Removed ${tool.name} from your library`); }
      else { setLib(await api.libraryAdd(tool.slug)); toast(`Added ${tool.name} to your library`); }
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  }
  return (
    <section className="section">
      <h2>In Claude and other AI apps</h2>
      <p>{entry ? <>This tool is in your library as <code>{entry.name}</code>. Apps connected to Rote can call it; the AI asks it for the answer instead of working it out.</> : "Add it to your library and any AI app connected to Rote can call it. The app sends values and gets this tool’s exact answer, with its checks."}</p>
      <div className="row-actions">
        <button className={`btn ${entry ? "" : "primary"}`} onClick={toggle} disabled={busy || !lib} aria-pressed={!!entry}>{entry ? "Remove from my library" : "Add to my library"}</button>
        <a className="btn quiet" href="#/connect">How to connect</a>
      </div>
    </section>
  );
}

function ShareTab({ tool }: { tool: ToolDetail }) {
  const url = `${location.origin}/t/${tool.slug}`;
  const example = JSON.stringify(Object.fromEntries(tool.spec.inputs.map((f) => [f.name, f.example])));
  const curl = `curl -s ${url} -H 'content-type: application/json' -d '${example.replace(/'/g, "'\\''")}'`;
  const [showCode, setShowCode] = useState(false);
  return (
    <div className="tab-body">
      <LibrarySection tool={tool} />
      <section className="section">
        <h2>From other apps</h2>
        <p>Spreadsheets, automation apps like Zapier, or your website can send values to this web address and get the answer back.</p>
        <CopyLine text={`POST ${url}`} label="Copy address" />
        <p className="muted small">This address needs no token, so only programs on this computer can reach it while Rote answers on localhost. Your library’s address and token are on the Connect page.</p>
      </section>
      <section className="section">
        <h2>Take it with you</h2>
        <p>Download the tool as a small program that runs anywhere, without Rote or AI. It comes with its tests.</p>
        <div><a className="btn" href={`/api/tools/${tool.slug}/export`} download><Icon name="download" size={14} /> Download {tool.name}</a></div>
      </section>
      <details className="disclose block">
        <summary>Details for developers</summary>
        <div className="disclose-body dev">
          <h3>Call it from a terminal</h3>
          <CopyLine text={curl} label="Copy command" />
          <p className="small">JSON in, JSON out. 200 with results and rule checks; 422 with a field-level error code. <a href={`/t/${tool.slug}/openapi.json`} target="_blank" rel="noreferrer">OpenAPI 3.1 description <Icon name="external" size={12} /></a></p>
          <h3>What’s in the download</h3>
          <p className="small"><code>tool.mjs</code> (no dependencies), <code>server.mjs</code>, <code>tool.test.mjs</code> with the pinned test cases (<code>node --test</code>), JSON Schemas, OpenAPI and the approved rules.</p>
          <h3>Input schema</h3>
          <pre className="code">{JSON.stringify(tool.openapi?.paths?.[`/t/${tool.slug}`]?.post?.requestBody?.content?.["application/json"]?.schema ?? {}, null, 2)}</pre>
          <h3>Generated code</h3>
          <p className="small">Built from {tool.opsUsed.length} library operations ({tool.opsUsed.join(", ")}). This is the exact file the address runs and the download contains.</p>
          {showCode ? <pre className="code">{tool.source}</pre> : <button className="btn small" onClick={() => setShowCode(true)}>Show code</button>}
          <h3>Versions</h3>
          <table className="ruled">
            <thead><tr><th>Version</th><th>Created</th><th>Tests</th><th>Fingerprint</th></tr></thead>
            <tbody>
              {[...tool.versions].reverse().map((v) => (
                <tr key={v.version}><td>{v.version}{v.version === tool.version ? " (in use)" : ""}</td><td>{fmtDateTime(v.compiledAt)}</td><td>{v.total - v.failed} of {v.total}</td><td><code>{v.sourceHash}</code></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function HistoryTab({ tool }: { tool: ToolDetail }) {
  const { go } = useApp();
  if (!tool.recentRuns.length) {
    return <div className="empty"><p>Nothing here yet. Results you save, and every answer given to other apps, appear here.</p></div>;
  }
  return (
    <div className="tab-body">
      <ul className="history">
        {tool.recentRuns.map((r) => <HistoryRow key={r.id} run={r} spec={tool.spec} onReuse={() => { handoff.inputs = { slug: tool.slug, input: r.input ?? {} }; go(`#/tools/${tool.slug}`); }} />)}
      </ul>
    </div>
  );
}

export function HistoryRow({ run, spec, onReuse, toolName }: { run: Run; spec?: Spec; onReuse?: () => void; toolName?: string }) {
  const v = spec ? verdictOf(run.output, spec.inputs) : null;
  const ok = run.output?.ok && v?.kind !== "problem";
  return (
    <li className="h-row">
      <span className={`verdict-icon ${v?.kind ?? (run.output?.ok ? "clear" : "error")}`} aria-hidden="true"><Icon name={ok ? (v?.kind === "warn" ? "alert" : "check") : "x"} size={14} /></span>
      <div className="h-main">
        <span className="h-title">{toolName ? <b>{toolName}: </b> : null}{v?.title ?? (run.output?.ok ? "Done" : run.output?.error?.message)}</span>
        <span className="h-for">{spec && run.input && typeof run.input === "object" ? inputSummary(spec.inputs, run.input) || "No values" : null}</span>
      </div>
      <span className="h-when">{fmtDateTime(run.at)}<br /><span className="muted">{run.via === "api" ? "From another app" : "Saved in Rote"}{run.version ? ` · version ${run.version}` : ""}</span></span>
      {onReuse && run.input && typeof run.input === "object" ? <button className="btn small" onClick={onReuse}>Use these values</button> : <span />}
    </li>
  );
}

