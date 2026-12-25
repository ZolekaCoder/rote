import { useEffect, useMemo, useRef, useState } from "react";
import type { Rule, Spec } from "../../engine/spec";
import { interpret } from "../../engine/interpret";
import { ago, api, ApiError, Draft, Job, OppView, ToolDetail, waitJob } from "../api";
import { handoff, useApp } from "../App";
import { ErrorNotice, InputsForm, Progress, ResultPanel, Steps } from "../components";
import { Icon } from "../icons";
import { press } from "../sound";
import { DecisionMark } from "../stamp";
import { cleanLabel, describeChanges, distinctExamples, fmtValue, initialValues, keyOf, paramsOfRule, plural, RULE_KIND_TEXT, ruleKind, toInput, Values } from "../lib";

const STEP_LABELS = ["Check the rules", "Try it"];

/**
 * Turning a suggestion into a tool, as staged disclosure (Nielsen 2006): two labelled steps,
 * each with one job. The AI's draft is shown as a proposal the person decides on rule by rule (Amershi G9, G16).
 */
export function SetupPage({ oppId, step }: { oppId: string; step?: string }) {
  const { state, refresh, toast, go, openConversation } = useApp();
  const opp = state!.opportunities.find((o) => o.id === oppId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [live, setLive] = useState<ToolDetail | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const claudeReady = state!.claude.state === "ready";

  async function startDraft() {
    if (!opp) return;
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

  useEffect(() => {
    if (!opp || opp.automatable !== true) return setLoading(false);
    if (opp.toolSlug) api.tool(opp.toolSlug).then(setLive, () => {});
    // The click on "Turn into a tool" is the request: draft straight away rather than asking again.
    if (opp.stage === "found") { setLoading(false); startDraft(); return; }
    api.getDraft(opp.id).then(
      (d) => { setDraft(d); setLoading(false); },
      () => { setLoading(false); startDraft(); },
    );
  }, [oppId]);

  // Save edits shortly after typing stops; the server re-checks every rule.
  const saveTimer = useRef<number | null>(null);
  function update(spec: Spec, immediate = false) {
    setDraft((d) => (d ? { ...d, spec } : d));
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const doSave = async () => {
      try {
        const d = await api.saveDraft(opp!.id, spec);
        setDraft((cur) => (cur ? { ...cur, issues: d.issues, spec: { ...cur.spec, rules: cur.spec.rules.map((r) => ({ ...r, status: d.spec.rules.find((x) => x.id === r.id)?.status ?? r.status })) } } : d));
        refresh();
      } catch (e) {
        setError(e instanceof ApiError ? `${e.message}${e.body?.details ? `: ${e.body.details.join("; ")}` : ""}` : (e as Error).message);
      }
    };
    if (immediate) doSave();
    else saveTimer.current = window.setTimeout(doSave, 400);
  }

  if (!opp) {
    return (
      <div className="page">
        <header className="page-head"><h1>This suggestion is gone</h1><p>It may have been replaced when you imported chats again.</p></header>
        <a className="btn" href="#/suggestions">Back to suggestions</a>
      </div>
    );
  }

  const back = opp.toolSlug && live ? (
    <a className="back" href={`#/tools/${opp.toolSlug}/checks`}><Icon name="back" size={14} /> {live.name}</a>
  ) : (
    <a className="back" href="#/suggestions"><Icon name="back" size={14} /> Suggestions</a>
  );

  if (opp.automatable !== true) {
    return (
      <div className="page narrow">
        {back}
        <header className="page-head"><h1>{opp.name}</h1><p>{opp.why}</p></header>
        <p>Rote only makes tools for jobs with one right answer, so keep using your AI assistant for this one.</p>
      </div>
    );
  }

  if (drafting || (loading && !draft)) {
    return (
      <div className="page narrow">
        {back}
        <header className="page-head"><h1>{opp.name}</h1><p>Rote is reading the {plural(opp.count, "chat")} where you asked for this, to work out the inputs, results and rules.</p></header>
        <Progress job={job} title={claudeReady ? "Claude is drafting the rules" : "Drafting the rules from your chats"} />
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="page narrow">
        {back}
        <header className="page-head"><h1>{opp.name}</h1></header>
        <ErrorNotice onRetry={startDraft}>{error ?? "The draft couldn’t be loaded."}</ErrorNotice>
      </div>
    );
  }

  const changes = live ? describeChanges(live.spec, draft.spec) : [];
  const common = { opp, draft, live, changes, update, back, openConversation, error, setError };
  return step === "try" ? <TryStep {...common} onDone={async (slug, updated) => { handoff.created = { slug, updated }; await refresh(); go(`#/tools/${slug}`); }} /> : <RulesStep {...common} onRedraft={startDraft} onNext={() => go(`#/suggestions/${opp.id}/try`)} />;
}

type Common = {
  opp: OppView;
  draft: Draft;
  live: ToolDetail | null;
  changes: string[];
  update: (s: Spec, immediate?: boolean) => void;
  back: React.ReactNode;
  openConversation: (id: string) => void;
  error: string | null;
  setError: (e: string | null) => void;
};

function SetupHead({ opp, draft, live, changes, at }: Pick<Common, "opp" | "draft" | "live" | "changes"> & { at: number }) {
  return (
    <>
      <Steps at={at} labels={STEP_LABELS} />
      {live ? (
        <div className={`notice ${changes.length ? "warn" : ""}`} role="status">
          <Icon name={changes.length ? "alert" : "check"} />
          <div>
            {changes.length ? (
              <>
                <b>Changed, not live yet.</b> {live.name} still uses the old version until you update it.
                <ul className="change-list">{changes.map((c) => <li key={c}>{c}</li>)}</ul>
              </>
            ) : (
              <><b>{live.name} is using these rules.</b> Anything you change here only takes effect when you update the tool.</>
            )}
          </div>
        </div>
      ) : at > 0 ? null : (
        <p className="ai-note">
          <span>
            {draft.engine === "claude" ? "Claude drafted this" : "Rote drafted this"} from the {plural(opp.count, "chat")} where you asked for it{opp.lastSeen ? ` (most recently ${ago(opp.lastSeen)})` : ""}. The numbers come from what you said. Check each rule: nothing is used until you keep it.
          </span>
        </p>
      )}
    </>
  );
}

function RulesStep({ opp, draft, live, changes, update, back, openConversation, error, onRedraft, onNext }: Common & { onRedraft: () => void; onNext: () => void }) {
  const spec = draft.spec;
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmRedraft, setConfirmRedraft] = useState(false);
  const decided = spec.rules.filter((r) => r.status === "approved" || r.status === "rejected").length;
  const undecided = spec.rules.length - decided;
  const issuesBy = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const i of draft.issues) m.set(i.where, [...(m.get(i.where) ?? []), i.message]);
    return m;
  }, [draft.issues]);
  const usedParams = new Set(spec.rules.flatMap((r) => paramsOfRule(r, spec.params).map((p) => p.name)));
  const otherParams = spec.params.filter((p) => !usedParams.has(p.name));

  const setRule = (id: string, patch: Partial<Rule>, immediate = true) => update({ ...spec, rules: spec.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }, immediate);

  /** Changing a number changes what the rules that use it mean, so those rules are asked again. */
  function setParam(name: string, raw: string) {
    const p = spec.params.find((x) => x.name === name)!;
    const value = p.type === "number" ? (raw.trim() === "" || Number.isNaN(Number(raw)) ? (raw as unknown as number) : Number(raw)) : raw;
    const params = spec.params.map((x) => (x.name === name ? { ...x, value } : x));
    const rules = spec.rules.map((r) => (r.status === "approved" && paramsOfRule(r, [p]).length ? { ...r, status: "proposed" as const } : r));
    update({ ...spec, params, rules });
  }

  const paramInput = (name: string, showSource = true) => {
    const p = spec.params.find((x) => x.name === name)!;
    const issues = issuesBy.get(`param ${p.name}`);
    return (
      <div className="inline-param" key={p.name}>
        <label htmlFor={`p-${p.name}`}>{p.label}</label>
        <input id={`p-${p.name}`} name={p.name} autoComplete="off" spellCheck={false} inputMode={p.type === "number" ? "decimal" : undefined} value={String(p.value)} onChange={(e) => setParam(p.name, e.target.value)} aria-invalid={!!issues} />
        {!showSource ? null : p.evidence[0] ? (
          <button className="link small" onClick={() => openConversation(p.evidence[0].conversationId)}>From your chat: “{p.evidence[0].quote.length > 70 ? p.evidence[0].quote.slice(0, 68) + "…" : p.evidence[0].quote}”</button>
        ) : <span className="muted small">A starting value: you didn’t mention one</span>}
        {issues?.map((m) => <span key={m} className="err">{m}</span>)}
      </div>
    );
  };

  const otherIssues = draft.issues.filter((i) => !/^(rule|param|output)/.test(i.where));
  const canContinue = undecided === 0 && draft.issues.length === 0;

  return (
    <div className="page setup">
      {back}
      <header className="page-head">
        <h1>{spec.name}</h1>
        <p>{spec.summary}</p>
      </header>
      <SetupHead opp={opp} draft={draft} live={live} changes={changes} at={0} />

      <section className="io" aria-label="What the tool takes and gives">
        <div><h3>You fill in</h3><p>{spec.inputs.map((f) => cleanLabel(f.label)).join(" · ")}</p></div>
        <div><h3>You get</h3><p>{spec.outputs.length ? spec.outputs.map((o) => o.label).join(" · ") : "A check of every rule below"}</p></div>
        {spec.outputs.length ? (
          <details className="disclose">
            <summary>How the results are worked out</summary>
            <div className="disclose-body">
              <dl className="formulas">
                {spec.outputs.map((o) => (
                  <div key={o.name}><dt>{o.label}</dt><dd translate="no">{o.formula}</dd>{issuesBy.get(`output ${o.name}`)?.map((m) => <dd key={m} className="err">{m}</dd>)}</div>
                ))}
              </dl>
            </div>
          </details>
        ) : null}
      </section>

      <section className={`copy ${undecided ? "" : "clear"}`} aria-labelledby="rules-h">
        <div className="copy-sheet">
          <header className="copy-head">
            <h2 id="rules-h">What it should check</h2>
            <span className="muted">{undecided ? `${decided} of ${spec.rules.length} decided` : "All decided"}</span>
          </header>
          <ol className="rules">
            {spec.rules.map((r) => {
              const st = r.status ?? "proposed";
              const kind = ruleKind(r);
              const issues = issuesBy.get(`rule ${r.id}`);
              const params = paramsOfRule(r, spec.params);
              return (
                <li key={r.id} className={`rule ${st}`}>
                  <div className="rule-text">
                    <span className={`kind ${kind}`}>{RULE_KIND_TEXT[kind]}</span>
                    <h3>{r.description}</h3>
                    {params.length ? <div className="rule-params">{params.map((p) => paramInput(p.name, !r.evidence[0]))}</div> : null}
                    {r.evidence[0] ? (
                      <p className="said">
                        You said “{r.evidence[0].quote}” <button className="link small" onClick={() => openConversation(r.evidence[0].conversationId)}>Read chat</button>
                      </p>
                    ) : null}
                    {issues?.map((m) => <p key={m} className="err">{m}</p>)}
                  </div>
                  <div className="decide-col">
                  <div className="decide" role="group" aria-label={`Decide: ${r.description}`}>
                    <button aria-pressed={st === "approved"} onClick={() => { if (st !== "approved") press("tap"); setRule(r.id, { status: st === "approved" ? "proposed" : "approved" }); }}>
                      <Icon name="check" size={14} /> Keep
                    </button>
                    <button aria-pressed={st === "rejected"} onClick={() => { if (st !== "rejected") press("tap"); setRule(r.id, { status: st === "rejected" ? "proposed" : "rejected" }); }}>
                      <Icon name="x" size={14} /> Don’t check
                    </button>
                  </div>
                  <DecisionMark status={st} />
                  </div>
                  <div className="rule-more">
                    <button className="link small" aria-expanded={editing === r.id} onClick={() => setEditing(editing === r.id ? null : r.id)}>{editing === r.id ? "Done editing" : "Edit rule"}</button>
                  </div>
                  {editing === r.id ? <RuleEditor rule={r} spec={spec} onChange={(patch) => setRule(r.id, patch, false)} /> : null}
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {otherParams.length ? (
        <section className="section" aria-labelledby="other-h">
          <h2 id="other-h">Other values it uses</h2>
          <div className="rule-params">{otherParams.map((p) => paramInput(p.name))}</div>
        </section>
      ) : null}

      {otherIssues.map((i) => <ErrorNotice key={i.where + i.message}>{i.message}</ErrorNotice>)}
      {error ? <ErrorNotice>{error}</ErrorNotice> : null}

      <footer className="bar">
        <span className="bar-status" role="status">
          {draft.issues.length ? `Fix ${plural(draft.issues.length, "problem")} in the rules to continue` : undecided ? `Decide ${undecided === 1 ? "1 more rule" : `${undecided} more rules`} to continue` : changes.length || !live ? "Every rule decided" : "No changes yet"}
        </span>
        {confirmRedraft ? (
          <span className="confirm">
            Start over from your chats? Your changes to these rules will be lost.
            <button className="btn small danger" onClick={() => { setConfirmRedraft(false); onRedraft(); }}>Start over</button>
            <button className="btn small" onClick={() => setConfirmRedraft(false)}>Cancel</button>
          </span>
        ) : (
          <button className="btn quiet" onClick={() => setConfirmRedraft(true)}>Start over</button>
        )}
        <button className="btn primary" disabled={!canContinue} onClick={onNext}>Next: try it <Icon name="arrow" size={14} /></button>
      </footer>
    </div>
  );
}

function RuleEditor({ rule, spec, onChange }: { rule: Rule; spec: Spec; onChange: (p: Partial<Rule>) => void }) {
  const names = [...spec.inputs.map((f) => [f.name, cleanLabel(f.label)]), ...spec.params.map((p) => [p.name, p.label]), ...spec.outputs.map((o) => [o.name, o.label])];
  return (
    <div className="rule-editor">
      <p className="muted small">Changing a rule means deciding on it again.</p>
      <div className="field"><label htmlFor={`d-${rule.id}`}>The rule, in words</label><input id={`d-${rule.id}`} autoComplete="off" value={rule.description} onChange={(e) => onChange({ description: e.target.value })} /></div>
      <div className="field"><label htmlFor={`m-${rule.id}`}>Message when it isn’t met</label><input id={`m-${rule.id}`} autoComplete="off" value={rule.message} onChange={(e) => onChange({ message: e.target.value })} /><span className="help">Use {"{name}"} to show a value, e.g. {"{" + (spec.inputs[0]?.name ?? "value") + "}"}</span></div>
      <details className="disclose">
        <summary>Formula</summary>
        <div className="disclose-body">
          <div className="field"><label htmlFor={`w-${rule.id}`}>Only when (leave empty for always)</label><input id={`w-${rule.id}`} className="mono" autoComplete="off" spellCheck={false} value={rule.when} onChange={(e) => onChange({ when: e.target.value })} /></div>
          <div className="field"><label htmlFor={`a-${rule.id}`}>Must be true</label><input id={`a-${rule.id}`} className="mono" autoComplete="off" spellCheck={false} value={rule.assert} onChange={(e) => onChange({ assert: e.target.value })} /></div>
          <p className="muted small">Names you can use: {names.map(([n, l]) => <span key={n} className="name-chip"><code translate="no">{n}</code> {l}</span>)}</p>
        </div>
      </details>
    </div>
  );
}

function TryStep({ opp, draft, live, changes, update, back, openConversation, error, setError, onDone }: Common & { onDone: (slug: string, updated: boolean) => Promise<void> }) {
  const spec = draft.spec;
  const examples = useMemo(() => {
    return distinctExamples(spec.examples);
  }, [spec.examples]);
  const [values, setValues] = useState<Values>(() => initialValues(spec.inputs, examples[0]?.input));
  const [saving, setSaving] = useState(false);
  const [issues, setIssues] = useState<{ where: string; message: string }[]>([]);
  const input = useMemo(() => toInput(spec.inputs, values), [values, spec]);
  // Preview runs the reference interpreter on the draft: the same semantics the tool will be tested against.
  const out = useMemo(() => {
    try {
      return interpret(spec, input);
    } catch (e) {
      return { ok: false, error: { code: "PREVIEW", message: (e as Error).message } };
    }
  }, [spec, input]);
  const matching = examples.find((e) => keyOf(initialValues(spec.inputs, e.input)) === keyOf(values));
  const undecided = spec.rules.some((r) => !r.status || r.status === "proposed");

  async function create() {
    setSaving(true);
    setError(null);
    setIssues([]);
    try {
      const res = await api.compile(opp.id);
      await onDone(res.slug, !!live);
    } catch (e) {
      if (e instanceof ApiError && e.body?.issues) setIssues(e.body.issues);
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (undecided) {
    return (
      <div className="page narrow">
        {back}
        <Steps at={0} labels={STEP_LABELS} />
        <p>Some rules still need a decision before you can try the tool.</p>
        <a className="btn primary" href={`#/suggestions/${opp.id}`}>Back to the rules</a>
      </div>
    );
  }

  return (
    <div className="page setup">
      <a className="back" href={`#/suggestions/${opp.id}`}><Icon name="back" size={14} /> Back to the rules</a>
      <header className="page-head">
        <h1>Try it before you save it</h1>
        <p>This preview uses the rules you kept. Change any value and the result updates straight away.</p>
      </header>
      <SetupHead opp={opp} draft={draft} live={live} changes={changes} at={1} />

      <div className="use-grid">
        <div className="use-form">
          {examples.length ? (
            <div className="cases" role="group" aria-label="Past cases from your chats">
              <span className="cases-label">Try a case from your chats:</span>
              {examples.slice(0, 6).map((e, i) => (
                <button key={i} className="chip" aria-pressed={e === matching} onClick={() => setValues(initialValues(spec.inputs, e.input))}>{e.note}</button>
              ))}
            </div>
          ) : null}
          <InputsForm fields={spec.inputs} values={values} onChange={setValues} errors={new Map()} idPrefix="try" />
        </div>
        <div>
          <ResultPanel spec={spec} out={out} input={input} values={values} updating={false} label="Preview" />
          {matching ? <PastAnswer spec={spec} example={matching} out={out} openConversation={openConversation} /> : null}
        </div>
      </div>

      <section className="section name-it">
        <div className="field">
          <label htmlFor="tool-name">Name your tool</label>
          <input id="tool-name" autoComplete="off" value={spec.name} onChange={(e) => update({ ...spec, name: e.target.value })} />
        </div>
      </section>

      {error ? <ErrorNotice>{error}{issues.length ? <ul>{issues.map((i) => <li key={i.where + i.message}>{i.message}</li>)}</ul> : null}</ErrorNotice> : null}

      <footer className="bar">
        <span className="bar-status">{live ? (changes.length ? `${plural(changes.length, "change")} not live yet` : "No changes to save") : "Rote will build the tool and test it on your past chats and on hundreds of made-up cases."}</span>
        <button className="btn primary" disabled={saving || (!!live && !changes.length)} onClick={create}>
          {saving ? (live ? "Updating…" : "Creating…") : live ? `Update ${live.name}` : "Create tool"}
        </button>
      </footer>
    </div>
  );
}

/** Shows what the AI answered when this case came up before, next to Rote's answer (Amershi G2, G11). */
function PastAnswer({ spec, example, out, openConversation }: { spec: Spec; example: Spec["examples"][number]; out: any; openConversation: (id: string) => void }) {
  if (!out?.ok) return null;
  const rows = Object.entries(example.expected)
    .map(([k, v]) => {
      const o = spec.outputs.find((x) => x.name === k);
      if (o) {
        const mine = out.result[k];
        const same = typeof v === "number" && typeof mine === "number" ? Math.abs(v - mine) < 0.006 : String(v) === String(mine);
        return { k, label: o.label, ai: fmtValue(o.format, v), rote: fmtValue(o.format, mine), same };
      }
      const r = spec.rules.find((x) => x.id === k);
      const c = out.checks.find((x: any) => x.id === k);
      if (r && c && !c.skipped) return { k, label: r.description, ai: v ? "OK" : "Problem", rote: c.passed ? "OK" : "Problem", same: !!v === c.passed };
      return null;
    })
    .filter(Boolean) as { k: string; label: string; ai: string; rote: string; same: boolean }[];
  if (!rows.length) return null;
  const differ = rows.filter((r) => !r.same);
  return (
    <div className={`past ${differ.length ? "differs" : ""}`}>
      <p>
        <b>{differ.length ? "Different from what your AI said before." : "Same as what your AI said before."}</b>{" "}
        {differ.length ? "Read the chat to see which is right; past AI answers can contain mistakes." : null}{" "}
        <button className="link small" onClick={() => openConversation(example.conversationId)}>Read chat</button>
      </p>
      {differ.length ? (
        <ul>{differ.map((r) => <li key={r.k}>{r.label}: AI said <b>{r.ai}</b>, Rote gives <b>{r.rote}</b></li>)}</ul>
      ) : null}
    </div>
  );
}
