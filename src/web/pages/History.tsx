import { useMemo, useRef, useState } from "react";
import { api, ApiError, fmtDate, Job, waitJob } from "../api";
import { useApp } from "../App";
import { ErrorNotice, Progress } from "../components";
import { Icon } from "../icons";

export function HistoryPage() {
  const { state, refresh, go, toast } = useApp();
  const [job, setJob] = useState<Job | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paste, setPaste] = useState("");
  const [over, setOver] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const claudeReady = state?.claude.state === "ready";
  const [engine, setEngine] = useState<"claude" | "offline">(claudeReady ? "claude" : "offline");

  async function run(label: string, start: () => Promise<{ jobId: string }>) {
    setError(null);
    setBusy(label);
    setJob(null);
    try {
      const { jobId } = await start();
      const j = await waitJob(jobId, setJob);
      if (j.status === "error") throw new Error(j.error);
      await refresh();
      if (j.note) toast(j.note);
      go("#/opportunities");
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 200 * 1024 * 1024) return setError("That file is over 200 MB. Export only conversations.json from the zip and try again.");
    if (f.name.endsWith(".zip")) return setError("Unzip the export first, then choose conversations.json from inside it.");
    const text = await f.text();
    run(`Importing ${f.name}`, () => api.importText(text, f.name.replace(/\.json$/, ""), engine));
  }

  const ws = state?.workspace;
  const members = useMemo(() => {
    const m = new Map<string, { id: string; name: string }>();
    state?.opportunities.forEach((o) => o.conversationIds.forEach((c) => m.set(c, { id: o.id, name: o.name })));
    return m;
  }, [state]);

  if (busy) {
    return (
      <>
        <header className="page-head"><div><h1>{busy}</h1><p>Rote reads your past chats and looks for requests you keep making.</p></div></header>
        <div style={{ maxWidth: 620, paddingTop: 22 }}><Progress job={job} title="Discovering recurring tasks" /></div>
      </>
    );
  }

  const importer = (
    <div className="import-grid">
      <div className="section" style={{ gap: 16 }}>
        {error ? <ErrorNotice>{error}</ErrorNotice> : null}
        <div
          className={`drop ${over ? "over" : ""}`}
          role="button"
          tabIndex={0}
          onClick={() => fileRef.current?.click()}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileRef.current?.click(); } }}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); onFile(e.dataTransfer.files[0]); }}
        >
          <Icon name="upload" size={22} />
          <h2>Drop conversations.json here</h2>
          <p className="muted">From a ChatGPT export (Settings → Data controls → Export data) or a Claude export (Settings → Privacy → Export data). Unzip it first.</p>
          <span className="btn small">Choose file</span>
          <input ref={fileRef} type="file" accept=".json,application/json,.txt,.md" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        <div className="field">
          <label htmlFor="paste">Or paste a few chats</label>
          <textarea id="paste" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"You: Make me a UTM link for https://…\nChatGPT: Here's your link…\n---\nYou: What's my ROAS if I spent 1,520 and made 4,850?\nChatGPT: …"} />
          <span className="help">Start lines with “You:” and “ChatGPT:” (or User / Assistant). Separate chats with a line of ---.</span>
        </div>
        <div className="actions">
          <button className="btn primary" disabled={!paste.trim()} onClick={() => run("Importing pasted chats", () => api.importText(paste, "Pasted chats", engine))}>Find recurring tasks</button>
          <span className="muted">or</span>
          <button className="btn" onClick={() => run("Importing sample history", () => api.importSample(engine))}>Use the sample history</button>
        </div>
      </div>
      <div className="section" style={{ gap: 14 }}>
        <div className="option">
          <span className="box-label">Sample history</span>
          <p><b>Kettle &amp; Crumb</b>: 312 conversations from a small sourdough-kit brand, June to December 2026, in ChatGPT's export format. <span className="muted">Synthetic: written for this demo, including a few wrong AI answers for the tests to catch.</span></p>
        </div>
        <div className="option">
          <span className="box-label">How discovery runs</span>
          <div className="seg" role="group" aria-label="Discovery engine">
            <button aria-pressed={engine === "claude"} disabled={!claudeReady} onClick={() => setEngine("claude")}>Claude ({state?.model})</button>
            <button aria-pressed={engine === "offline"} onClick={() => setEngine("offline")}>Offline</button>
          </div>
          <p className="muted" style={{ fontSize: 13 }}>
            {claudeReady
              ? "Claude groups your requests and drafts specs. Your chats are sent to Anthropic's API."
              : `${state?.claude.detail ?? ""} Offline discovery groups requests by wording and recognises five common marketing tasks. Nothing leaves this machine.`}
          </p>
        </div>
        <div className="how">
          <div><span className="serial">01</span><p><b>Find.</b> Requests you made three or more times, with the chats that prove it.</p></div>
          <div><span className="serial">02</span><p><b>Specify.</b> Inputs, formulas and business rules, taken from what you said.</p></div>
          <div><span className="serial">03</span><p><b>Approve.</b> Nothing compiles until you sign off each rule.</p></div>
          <div><span className="serial">04</span><p><b>Compile and test.</b> Real code, tested on your past chats and on inputs it has never seen.</p></div>
          <div><span className="serial">05</span><p><b>Run.</b> In the app, over HTTP, or exported. No AI, same answer every time.</p></div>
        </div>
      </div>
    </div>
  );

  if (!ws || showImport) {
    return (
      <>
        <header className="page-head">
          <div>
            <h1>Bring the chats you keep repeating</h1>
            <p>Rote finds the AI requests you make over and over, then turns the mechanical ones into tested tools that run without AI.</p>
          </div>
          {ws ? <button className="btn" onClick={() => setShowImport(false)}>Cancel</button> : null}
        </header>
        {ws ? <div className="notice warn" style={{ marginTop: 18 }}><Icon name="alert" /><span>A new import replaces the current history and opportunities. Compiled tools and their runs are kept.</span></div> : null}
        {importer}
      </>
    );
  }

  const convs = state!.opportunities;
  return (
    <>
      <header className="page-head">
        <div>
          <h1><span className="n">{state!.conversationCount}</span> conversations imported</h1>
          <p>{ws.name} · over {ws.months} months · grouped {ws.engine === "claude" ? `by Claude (${state!.model})` : "offline"} on {fmtDate(ws.importedAt)}</p>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => setShowImport(true)}><Icon name="upload" /> Import again</button>
          <button className="btn primary" onClick={() => go("#/opportunities")}>Review opportunities <Icon name="arrow" /></button>
        </div>
      </header>
      <HistoryLedger members={members} groups={convs.length} />
    </>
  );
}

function HistoryLedger({ members, groups }: { members: Map<string, { id: string; name: string }>; groups: number }) {
  const { state, openConversation, go } = useApp();
  const [q, setQ] = useState("");
  const [onlyRepeat, setOnlyRepeat] = useState(true);
  const opps = state!.opportunities;
  const ids = useMemo(() => {
    const all = new Set<string>();
    opps.forEach((o) => o.samples.forEach((s) => all.add(s.conversationId)));
    return all;
  }, [opps]);
  const rows = opps
    .flatMap((o) => o.samples.map((s) => ({ ...s, opp: o })))
    .filter((r) => !q || `${r.title} ${r.quote}`.toLowerCase().includes(q.toLowerCase()))
    .filter((r) => !onlyRepeat || r.opp.automatable !== null);
  return (
    <div style={{ paddingTop: 20, display: "grid", gap: 14 }}>
      <div className="actions">
        <div className="field" style={{ width: 320 }}>
          <label htmlFor="q">Search evidence</label>
          <input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="utm, roas, promo…" />
        </div>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={onlyRepeat} onChange={(e) => setOnlyRepeat(e.target.checked)} /> Recognised tasks only</label>
        <span className="note">{ids.size} sample chats across {groups} groups · {members.size} chats belong to a group</span>
      </div>
      <table className="ruled">
        <colgroup><col style={{ width: 110 }} /><col style={{ width: 90 }} /><col /><col style={{ width: 260 }} /></colgroup>
        <thead><tr><th>No.</th><th>Date</th><th>What you asked</th><th>Recurring task</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.conversationId}>
              <td><button className="btn quiet small" style={{ padding: 0 }} onClick={() => openConversation(r.conversationId)}><span className="serial">{r.conversationId}</span></button></td>
              <td className="mono">{fmtDate(r.date)}</td>
              <td>{r.quote}</td>
              <td><a href={`#/opportunities/${r.opp.id}`} onClick={(e) => { e.preventDefault(); go(`#/opportunities/${r.opp.id}`); }}><span className="serial">{r.opp.id}</span> {r.opp.name}</a></td>
            </tr>
          ))}
          {!rows.length ? <tr><td colSpan={4} className="muted">No chats match “{q}”.</td></tr> : null}
        </tbody>
      </table>
    </div>
  );
}
