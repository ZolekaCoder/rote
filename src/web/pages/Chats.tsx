import { useMemo, useState } from "react";
import { api, fmtDate } from "../api";
import { useApp } from "../App";
import { Icon } from "../icons";
import { plural } from "../lib";
import { ImportProgress, OwnChats, PrivacyLine, useImport } from "./Import";
import { WelcomePage } from "./Welcome";

/** The data behind the suggestions: browse it, bring more, choose how it's read, or start fresh. */
export function ChatsPage() {
  const { state, refresh, go, toast, openConversation } = useApp();
  const s = state!;
  const imp = useImport();
  const [importing, setImporting] = useState(false);
  const [q, setQ] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const rows = useMemo(
    () =>
      s.opportunities
        .filter((o) => o.automatable !== null)
        .flatMap((o) => o.samples.map((x) => ({ ...x, opp: o })))
        .filter((r) => !q || `${r.title} ${r.quote} ${r.opp.name}`.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")),
    [s.opportunities, q],
  );
  if (!s.workspace && !s.tools.length) return <WelcomePage />;
  if (imp.busy) return <ImportProgress imp={imp} />;

  const claude = s.claude.state;
  return (
    <div className="page">
      <header className="page-head">
        <h1>Your chats</h1>
        {s.workspace ? (
          <p>{s.conversationCount} chats{s.workspace.source === "sample" ? " from the Kettle & Crumb examples" : ` from ${s.workspace.name}`}, covering {s.workspace.months} months. Imported {fmtDate(s.workspace.importedAt)}.</p>
        ) : <p>No chats imported. Your tools still work.</p>}
      </header>

      <section className="section">
        <div className="section-head">
          <h2>Bring in chats</h2>
          {!importing ? <button className="btn small" onClick={() => setImporting(true)}><Icon name="upload" size={14} /> Import chats</button> : <button className="btn small" onClick={() => setImporting(false)}>Cancel</button>}
        </div>
        {importing ? (
          <>
            {s.workspace ? <div className="notice warn"><Icon name="alert" /><span>Importing replaces your current chats and suggestions. Your tools and their history are kept.</span></div> : null}
            <OwnChats imp={imp} primary={false} />
            <PrivacyLine imp={imp} />
            <p className="small">Or <button className="link" onClick={imp.sample}>use the example chats</button>.</p>
          </>
        ) : null}
      </section>

      <section className="section">
        <h2>How Rote reads your chats</h2>
        {claude === "ready" ? (
          <p>With Claude ({s.model}), which can recognise any kind of repeated job. Your chats are sent to Anthropic when you import them. You can choose to keep them on this computer each time you import.</p>
        ) : (
          <>
            <p>On this computer, without AI. Rote recognises common marketing jobs (promo checks, tracking links, ad returns, discount codes and A/B tests) and groups other repeated requests by their wording.</p>
            <p className="muted small">
              To let Claude recognise any kind of job, set an Anthropic API key (<code>ANTHROPIC_API_KEY</code>) where Rote runs, then restart it.
              {claude === "rejected" ? " The key Rote found was rejected." : claude === "unreachable" ? " Rote couldn’t reach Anthropic." : ""}
            </p>
          </>
        )}
        <p className="muted small">Either way, your tools never use AI.</p>
      </section>

      {s.workspace ? (
        <section className="section">
          <h2>Chats behind your suggestions</h2>
          <div className="field search">
            <label htmlFor="q">Search</label>
            <input id="q" name="q" type="search" autoComplete="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} placeholder="utm, roas, promo…" />
          </div>
          <ul className="chat-list">
            {rows.slice(0, 120).map((r) => (
              <li key={r.conversationId}>
                <button className="chat-row" onClick={() => openConversation(r.conversationId)}>
                  <span className="cr-date">{fmtDate(r.date)}</span>
                  <span className="cr-quote">“{r.quote}”</span>
                  <span className="cr-job">{r.opp.name}</span>
                </button>
              </li>
            ))}
            {!rows.length ? <li className="muted">No chats match “{q}”.</li> : null}
          </ul>
          {rows.length > 120 ? <p className="muted small">Showing 120 of {rows.length}. Search to narrow them down.</p> : null}
        </section>
      ) : null}

      <section className="section danger-zone">
        <h2>Start fresh</h2>
        <p>Delete all chats, suggestions, tools and history from Rote. Downloaded tools keep working.</p>
        {confirmReset ? (
          <div className="confirm">
            <span>This can’t be undone. Delete everything, including {plural(s.tools.length, "tool")}?</span>
            <button className="btn danger" onClick={async () => { await api.reset(); await refresh(); toast("Everything was deleted"); go("#/"); }}>Delete everything</button>
            <button className="btn" onClick={() => setConfirmReset(false)}>Cancel</button>
          </div>
        ) : (
          <button className="btn danger" onClick={() => setConfirmReset(true)}>Delete everything…</button>
        )}
      </section>
    </div>
  );
}
