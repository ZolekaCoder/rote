import { useEffect, useMemo, useRef, useState } from "react";
import type { Rule, Spec } from "../../engine/spec";
import { ago, api, ApiError, Draft, fmtDate, Job, OppView, waitJob } from "../api";
import { useApp } from "../App";
import { ErrorNotice, Progress, Strip } from "../components";
import { Icon } from "../icons";

type Filter = "all" | "awaiting" | "compiled";

export function OpportunitiesPage({ selected }: { selected?: string }) {
  const { state, go } = useApp();
  const [filter, setFilter] = useState<Filter>("all");
  const [showUnjudged, setShowUnjudged] = useState(false);
  if (!state!.workspace) {
    return (
      <>
        <header className="page-head"><div><h1>No history yet</h1><p>Import your AI chats first. Rote will list the tasks you repeat here.</p></div></header>
        <div className="empty" style={{ marginTop: 20 }}><p>Opportunities come from your own history: each one cites the conversations it was found in.</p><button className="btn primary" onClick={() => go("#/history")}>Import history</button></div>
      </>
    );
  }
  const opps = state!.opportunities;
  const auto = opps.filter((o) => o.automatable === true);
  const judged = opps.filter((o) => o.automatable === false);
  const unjudged = opps.filter((o) => o.automatable === null);
  const visible = (o: OppView) => (filter === "all" ? true : filter === "awaiting" ? o.stage === "specified" : o.stage === "compiled" || o.stage === "tested");
  const current = opps.find((o) => o.id === selected) ?? auto[0] ?? opps[0];
  const recurring = auto.length + judged.length;

  const Row = (o: OppView) => (
    <a key={o.id} href={`#/opportunities/${o.id}`} className={`row ${o.automatable === true ? "" : "dim"} ${o.stage === "tested" || o.stage === "compiled" ? "compiled" : ""}`} aria-current={o.id === current?.id ? "true" : undefined}>
      <span className="serial">{o.id}</span>
      <span>
        <span className="t">{o.name}</span>
        <span className="meta">
          <span><b>{o.count}</b> conversations</span>
          <span>{ago(o.lastSeen)}</span>
          {o.automatable === true ? (o.stage === "tested" ? <span className="tag pink">Tool ready</span> : o.stage === "compiled" ? <span className="tag pink">Compiled</span> : o.stage === "specified" ? <span className="tag canary">{o.approved}/{o.ruleCount} rules</span> : o.stage === "approved" ? <span className="tag canary">Ready to compile</span> : <span>Deterministic</span>) : o.automatable === false ? <span className="tag plain">Needs judgment</span> : <span className="tag plain">Not judged</span>}
        </span>
      </span>
      <span className="end">{o.automatable === true ? `~${Math.round(o.callsPerMonth)}/mo` : o.automatable === false ? <span style={{ fontFamily: "var(--ui)", color: "var(--ink-3)" }}>keep AI</span> : ""}</span>
    </a>
  );

  return (
    <>
      <header className="page-head">
        <div>
          <h1><span className="n">{recurring}</span> recurring tasks found in <span className="n">{state!.conversationCount}</span> conversations</h1>
          <p>{state!.workspace.name} · {auto.length} can become tools · {judged.length} need judgment each time</p>
        </div>
        <div className="seg" role="group" aria-label="Filter">
          {(["all", "awaiting", "compiled"] as Filter[]).map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === "all" ? `All ${recurring}` : f === "awaiting" ? "Awaiting approval" : "Compiled"}</button>
          ))}
        </div>
      </header>
      <div className="workspace">
        <div className="ledger" role="navigation" aria-label="Opportunities">
          <div className="ledger-head"><span>No.</span><span>Task · evidence · last seen</span><span style={{ textAlign: "right" }}>AI calls / mo</span></div>
          {auto.filter(visible).map(Row)}
          {filter === "all" && judged.length ? <div className="ledger-group">Needs judgment each time: keep using AI for these</div> : null}
          {filter === "all" ? judged.map(Row) : null}
          {filter === "all" && unjudged.length ? (
            <>
              <div className="ledger-group" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>{unjudged.length} more repeated requests, not judged offline</span>
                <button className="btn quiet small" onClick={() => setShowUnjudged((v) => !v)}>{showUnjudged ? "Hide" : "Show"}</button>
              </div>
              {showUnjudged ? unjudged.map(Row) : null}
            </>
          ) : null}
          {auto.filter(visible).length === 0 && filter !== "all" ? <div className="ledger-group">Nothing here yet. {filter === "awaiting" ? "Draft a spec to start approving rules." : "Compile an approved spec to see it here."}</div> : null}
        </div>
        {current ? <div className="detail-wrap" ref={(el) => { if (el && selected && window.innerWidth < 1180) el.scrollIntoView({ block: "start" }); }}><Detail key={current.id} opp={current} /></div> : null}
      </div>
    </>
  );
}

function Evidence({ opp, limit = 4 }: { opp: OppView; limit?: number }) {
  const { openConversation } = useApp();
  return (
    <div className="section">
      <span className="box-label"><span>Evidence · seen in {opp.count} chats{opp.firstSeen ? ` since ${fmtDate(opp.firstSeen)}` : ""}</span><span className="muted" style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}>Open a chat to read it</span></span>
      <div className="evidence">
        {opp.samples.slice(0, limit).map((s) => (
          <button key={s.conversationId} className="q" onClick={() => openConversation(s.conversationId)}>
            <span>“{s.quote}”</span>
            <span className="d">{fmtDate(s.date)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Detail({ opp }: { opp: OppView }) {
  const { state, refresh, toast, go } = useApp();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loading, setLoading] = useState(opp.stage !== "found");
  const [job, setJob] = useState<Job | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [compileIssues, setCompileIssues] = useState<{ where: string; message: string }[]>([]);
  const claudeReady = state!.claude.state === "ready";

  useEffect(() => {
    if (opp.stage === "found") return;
    api.getDraft(opp.id).then(setDraft, (e) => setError(e.message)).finally(() => setLoading(false));
  }, [opp.id]);

  async function startDraft() {
    setError(null);
    setDrafting(true);
    try {
      const { jobId } = await api.draft(opp.id, claudeReady ? "claude" : "offline");
      const j = await waitJob(jobId, setJob);
      if (j.status === "error") throw new Error(j.error);
      if (j.note) toast(j.note);
      setDraft(await api.getDraft(opp.id));
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDrafting(false);
    }
  }

  // persist edits (debounced); server re-checks every formula
  const saveTimer = useRef<number | null>(null);
  function update(spec: Spec, immediate = false) {
    setDraft((d) => (d ? { ...d, spec } : d));
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const doSave = async () => {
      try {
        const d = await api.saveDraft(opp.id, spec);
        setDraft((cur) => (cur ? { ...cur, issues: d.issues, spec: { ...cur.spec, rules: cur.spec.rules.map((r) => ({ ...r, status: d.spec.rules.find((x) => x.id === r.id)?.status ?? r.status })) } } : d));
        refresh();
      } catch (e) {
        setError(e instanceof ApiError ? `${e.message}${e.body?.details ? `: ${e.body.details.join("; ")}` : ""}` : (e as Error).message);
      }
    };
    if (immediate) doSave();
    else saveTimer.current = window.setTimeout(doSave, 350);
  }

  async function compile(approveRest: boolean) {
    if (!draft) return;
    setCompiling(true);
    setError(null);
    setCompileIssues([]);
    try {
      if (approveRest) {
        const spec = { ...draft.spec, rules: draft.spec.rules.map((r) => (r.status === "proposed" || !r.status ? { ...r, status: "approved" as const } : r)) };
        setDraft({ ...draft, spec });
        await api.saveDraft(opp.id, spec);
      }
      const res = await api.compile(opp.id);
      await refresh();
      toast(`Compiled v${res.version}: ${res.report.passed} of ${res.report.total} tests pass${res.report.failed ? `, ${res.report.failed} fail` : ""}`);
      go(`#/tools/${res.slug}/tests`);
    } catch (e) {
      if (e instanceof ApiError && e.body?.issues) setCompileIssues(e.body.issues);
      setError((e as Error).message);
    } finally {
      setCompiling(false);
    }
  }

  const head = (
    <div className="sheet-head">
      <div>
        <h2>{draft?.spec.name && opp.stage !== "found" ? draft.spec.name : opp.name}</h2>
        <p className="who">{draft ? draft.spec.summary : opp.why}</p>
      </div>
      <span className="serial">No. {opp.id}</span>
    </div>
  );

  if (opp.automatable !== true) {
    return (
      <section className="sheet" aria-label={opp.name}>
        {head}
        <div className="notice"><Icon name="edit" /><div><b>{opp.automatable === false ? "Keep using AI for this." : "Not judged yet."}</b> {opp.why}</div></div>
        <Evidence opp={opp} />
        <p className="muted" style={{ fontSize: 13 }}>About {Math.round(opp.callsPerMonth)} requests a month. Rote only compiles tasks with one right answer, so this stays with your AI assistant.</p>
      </section>
    );
  }

  if (drafting) {
    return (
      <section className="sheet">
        {head}
        <Progress job={job} title={claudeReady ? "Drafting a spec with Claude" : "Drafting a spec from your history"} />
        <Strip stage="found" />
      </section>
    );
  }

  if (loading) {
    return <section className="sheet">{head}<div className="skeleton" style={{ height: 160 }} /><div className="skeleton" style={{ height: 240 }} /></section>;
  }

  if (!draft) {
    return (
      <section className="sheet" aria-label={opp.name}>
        {head}
        {error ? <ErrorNotice onRetry={startDraft}>{error}</ErrorNotice> : null}
        <Evidence opp={opp} />
        <div className="section">
          <span className="box-label">Why this can be a tool</span>
          <p>{opp.why}</p>
          <p className="muted" style={{ fontSize: 13 }}>You asked about {Math.round(opp.callsPerMonth)} times a month{opp.lastSeen ? `, most recently ${ago(opp.lastSeen)}` : ""}. As a tool, each of those becomes an instant run with no AI call.</p>
        </div>
        <Strip stage="found" />
        <div className="actions">
          <button className="btn primary" onClick={startDraft}>Draft a spec from these chats</button>
          <span className="note">{claudeReady ? `Claude (${state!.model}) reads the chats. You approve every rule.` : "Offline: values are lifted from your own words. You approve every rule."}</span>
        </div>
      </section>
    );
  }

  return <SpecSheet opp={opp} draft={draft} update={update} compile={compile} compiling={compiling} error={error} compileIssues={compileIssues} onRedraft={startDraft} />;
}

function SpecSheet({ opp, draft, update, compile, compiling, error, compileIssues, onRedraft }: { opp: OppView; draft: Draft; update: (s: Spec, immediate?: boolean) => void; compile: (approveRest: boolean) => void; compiling: boolean; error: string | null; compileIssues: { where: string; message: string }[]; onRedraft: () => void }) {
  const { state, openConversation, go } = useApp();
  const spec = draft.spec;
  const tool = state!.tools.find((t) => t.oppId === opp.id);
  const [editing, setEditing] = useState<string | null>(null);
  const decided = spec.rules.filter((r) => r.status === "approved" || r.status === "rejected").length;
  const pending = spec.rules.filter((r) => !r.status || r.status === "proposed");
  const issuesBy = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const i of draft.issues) m.set(i.where, [...(m.get(i.where) ?? []), i.message]);
    return m;
  }, [draft.issues]);
  const setRule = (id: string, patch: Partial<Rule>, immediate = true) => update({ ...spec, rules: spec.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }, immediate);
  const stage = tool ? (tool.tests.failed ? "compiled" : "tested") : pending.length ? "specified" : "approved";

  return (
    <section className="sheet" aria-label={spec.name}>
      <div className="sheet-head">
        <div>
          <h2>{spec.name}</h2>
          <p className="who">{spec.summary}</p>
          <p className="ai-label" style={{ marginTop: 6 }}>
            <Icon name="file" size={14} />
            {draft.engine === "claude" ? `Proposed by Claude from ${opp.count} chats${draft.repairs ? `, fixed ${draft.repairs}× by the type checker` : ""}. Check each rule before approving.` : `Proposed offline from ${opp.count} chats. Values come from your own words; check each rule.`}
          </p>
        </div>
        <span className="serial">No. {opp.id}</span>
      </div>

      <Evidence opp={opp} limit={2} />

      <div className="section">
        <span className="box-label">Inputs · what you fill in each time</span>
        <div className="grid-form">
          {spec.inputs.map((f) => (
            <div className="field" key={f.name}>
              <span className="box-label">{f.name}{f.required ? "" : " (optional)"}</span>
              <span className="carbon mono">{f.type === "choice" ? f.choices.join(" | ") : f.type}{f.min !== null ? ` ≥ ${f.min}` : ""}</span>
            </div>
          ))}
        </div>
      </div>

      {spec.params.length ? (
        <div className="section">
          <span className="box-label">Your numbers · edit any value the rules use</span>
          <div className="grid-form">
            {spec.params.map((p, i) => (
              <div className="field" key={p.name}>
                <label htmlFor={`p-${p.name}`}>{p.label}</label>
                <input
                  id={`p-${p.name}`}
                  value={String(p.value)}
                  inputMode={p.type === "number" ? "decimal" : undefined}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const value = p.type === "number" ? (raw.trim() === "" || Number.isNaN(Number(raw)) ? (raw as unknown as number) : Number(raw)) : raw;
                    update({ ...spec, params: spec.params.map((x, j) => (j === i ? { ...x, value } : x)) });
                  }}
                />
                {p.evidence[0] ? (
                  <button className="help" style={{ border: 0, background: "none", padding: 0, textAlign: "left", cursor: "pointer" }} onClick={() => openConversation(p.evidence[0].conversationId)}>
                    From you: “{p.evidence[0].quote.length > 90 ? p.evidence[0].quote.slice(0, 88) + "…" : p.evidence[0].quote}”
                  </button>
                ) : <span className="help">Default; not found in your chats</span>}
                {issuesBy.get(`param ${p.name}`)?.map((m) => <span key={m} className="err">{m}</span>)}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className={`copy ${pending.length ? "" : tool ? "pinkc" : "clear"}`}>
        <div className="copy-sheet">
          <div className="copy-head">
            <span className="box-label">Business rules · {pending.length ? `${pending.length} awaiting your approval` : "all decided"}</span>
            <span className="serial">No. {opp.id}</span>
          </div>
          {spec.rules.map((r) => {
            const st = r.status ?? "proposed";
            const issues = issuesBy.get(`rule ${r.id}`);
            return (
              <div key={r.id} className={`rule-row ${st}`}>
                <button className="check" role="checkbox" aria-checked={st === "approved"} aria-label={`Approve ${r.id}: ${r.description}`} onClick={() => setRule(r.id, { status: st === "approved" ? "proposed" : "approved" })}>
                  {st === "approved" ? <Icon name="check" size={14} /> : null}
                </button>
                <span className="serial" style={{ paddingTop: 2 }}>{r.id}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="desc">{r.description} {r.severity === "warning" ? <span className="tag plain" style={{ marginLeft: 4 }}>Warning</span> : null} {r.kind === "precondition" ? <span className="tag plain" style={{ marginLeft: 4 }}>Rejects input</span> : null}</div>
                  <div className="formula">{r.when ? <span className="when">when {r.when}: </span> : null}{r.assert}</div>
                  {r.evidence[0] ? (
                    <div className="ev">You said <q>{r.evidence[0].quote}</q> · <button className="btn quiet small" style={{ padding: 0, minHeight: 0, height: "auto" }} onClick={() => openConversation(r.evidence[0].conversationId)}>{r.evidence.length > 1 ? `${r.evidence.length} chats` : "open chat"}</button></div>
                  ) : null}
                  {issues?.map((m) => <div key={m} className="issue">{m}</div>)}
                </div>
                <div className="acts">
                  {st === "approved" ? <span className="tag carbon">Approved</span> : st === "rejected" ? <span className="tag rule">Left out</span> : <span className="tag canary">Awaiting</span>}
                  <button className="btn quiet small" aria-label={`Edit ${r.id}`} onClick={() => setEditing(editing === r.id ? null : r.id)}><Icon name="edit" size={14} /></button>
                  <button className="btn quiet small" aria-label={st === "rejected" ? `Restore ${r.id}` : `Leave out ${r.id}`} title={st === "rejected" ? "Restore" : "Leave this rule out"} onClick={() => setRule(r.id, { status: st === "rejected" ? "proposed" : "rejected" })}><Icon name={st === "rejected" ? "minus" : "x"} size={14} /></button>
                </div>
                {editing === r.id ? (
                  <div className="edit-formula">
                    <div className="grid-form" style={{ gridTemplateColumns: "1fr" }}>
                      <div className="field"><label htmlFor={`d-${r.id}`}>Rule, in words</label><input id={`d-${r.id}`} value={r.description} onChange={(e) => setRule(r.id, { description: e.target.value }, false)} /></div>
                      <div className="field"><label htmlFor={`w-${r.id}`}>Applies when (leave empty for always)</label><input id={`w-${r.id}`} value={r.when} onChange={(e) => setRule(r.id, { when: e.target.value }, false)} /></div>
                      <div className="field"><label htmlFor={`a-${r.id}`}>Must be true</label><input id={`a-${r.id}`} value={r.assert} onChange={(e) => setRule(r.id, { assert: e.target.value }, false)} /></div>
                      <div className="field"><label htmlFor={`m-${r.id}`}>Message when it fails · use {"{name}"} for values</label><input id={`m-${r.id}`} value={r.message} onChange={(e) => setRule(r.id, { message: e.target.value }, false)} /></div>
                    </div>
                    <p className="muted" style={{ fontSize: 12 }}>Formulas can use inputs, your numbers, outputs and: {state!.ops.map((o) => o.name).join(", ")}. A changed rule needs approval again.</p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <div className="section">
        <span className="box-label">Outputs · computed in this order</span>
        <div className="grid-form" style={{ gridTemplateColumns: "1fr" }}>
          {spec.outputs.map((o) => (
            <div className="field" key={o.name}>
              <span className="box-label">{o.label}</span>
              <span className="carbon mono">{o.name} = {o.formula}</span>
              {issuesBy.get(`output ${o.name}`)?.map((m) => <span key={m} className="err">{m}</span>)}
            </div>
          ))}
        </div>
        <p className="muted" style={{ fontSize: 12.5 }}>{spec.examples.length} past answers from your chats become tests, alongside boundary, invalid and never-seen inputs.</p>
      </div>

      {draft.issues.filter((i) => !i.where.startsWith("rule") && !i.where.startsWith("param") && !i.where.startsWith("output")).map((i) => <ErrorNotice key={i.where + i.message}>{i.where}: {i.message}</ErrorNotice>)}
      {error ? <ErrorNotice>{error}{compileIssues.length ? <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{compileIssues.map((i) => <li key={i.where + i.message}>{i.where}: {i.message}</li>)}</ul> : null}</ErrorNotice> : null}

      <div className="dock">
      <Strip stage={stage as any} approved={decided} total={spec.rules.length} tests={tool ? { passed: tool.tests.passed, total: tool.tests.total, failed: tool.tests.failed } : undefined} />
      <div className="actions">
        {draft.issues.length ? (
          <button className="btn primary" disabled>Fix {draft.issues.length} issue{draft.issues.length === 1 ? "" : "s"} to compile</button>
        ) : pending.length ? (
          <button className="btn primary" disabled={compiling} onClick={() => compile(true)}>{compiling ? "Compiling…" : `Approve ${pending.length} rule${pending.length === 1 ? "" : "s"} & compile`}</button>
        ) : (
          <button className="btn primary" disabled={compiling} onClick={() => compile(false)}>{compiling ? "Compiling…" : tool ? `Compile v${tool.version + 1}` : "Compile"}</button>
        )}
        {tool ? <button className="btn" onClick={() => go(`#/tools/${tool.slug}`)}>Open tool <Icon name="arrow" /></button> : <button className="btn" onClick={onRedraft}>Redraft</button>}
        <span className="note">{pending.length ? `Approves ${pending.map((r) => r.id).join(", ")} as written. ` : ""}Compiles to a deterministic API. No AI at run time.</span>
      </div>
      </div>
    </section>
  );
}
