import { ago, OppView } from "../api";
import { useApp } from "../App";
import { Icon } from "../icons";
import { plural } from "../lib";
import { Die, Impressions, pictoFor } from "../stamp";

/**
 * Overview first (Shneiderman): every job Rote found in the person's own chats, each with one plain action.
 * Modelled on Watchtower's "here is what we found in your data, and the fix" rather than a pipeline ledger.
 */
export function SuggestionsPage() {
  const { state, openConversation, go } = useApp();
  const s = state!;
  if (!s.workspace) {
    return (
      <div className="page">
        <header className="page-head"><h1>No suggestions yet</h1><p>Suggestions come from your chats. Import them and Rote will list the jobs you keep repeating.</p></header>
        <a className="btn primary" href="#/chats">Import chats</a>
      </div>
    );
  }
  const auto = s.opportunities.filter((o) => o.automatable === true);
  const todo = auto.filter((o) => !o.toolSlug).sort((a, b) => b.count - a.count);
  const done = auto.filter((o) => o.toolSlug);
  const judged = s.opportunities.filter((o) => o.automatable === false);
  const unjudged = s.opportunities.filter((o) => o.automatable === null);
  const firstActionable = todo[0]?.id;

  const toolName = (o: OppView) => s.tools.find((t) => t.slug === o.toolSlug)?.name ?? "your tool";

  const card = (o: OppView) => {
    const inProgress = !o.toolSlug && o.stage !== "found";
    const sample = o.samples[0];
    return (
      <li key={o.id} className={`suggestion ${o.toolSlug ? "is-done" : ""} ${o.id === firstActionable ? "lifted" : ""}`}>
        <Die kind={pictoFor(o.name, o.key)} size="m" inked={!!o.toolSlug} />
        <div className="sg-main">
          <h2>{o.name}</h2>
          {o.askedAt?.length ? <Impressions kind={pictoFor(o.name, o.key)} dates={o.askedAt} /> : null}
          <p className="sg-meta">
            You asked <b>{plural(o.count, "time")}</b>
            {o.lastSeen ? <>, most recently {ago(o.lastSeen)}</> : null}
            {o.callsPerMonth >= 1 ? <> · about {Math.round(o.callsPerMonth)} a month</> : null}
          </p>
          {sample ? (
            <button className="quote" onClick={() => openConversation(sample.conversationId)}>
              <span>“{sample.quote}”</span>
              <span className="quote-open">Read chat</span>
            </button>
          ) : null}
        </div>
        <div className="sg-act">
          {o.toolSlug ? (
            <>
              <span className="state done"><Icon name="check" size={14} /> Now a tool</span>
              <a className="btn" href={`#/tools/${o.toolSlug}`}>Open {toolName(o)}</a>
            </>
          ) : inProgress ? (
            <>
              <span className="state">{o.approved} of {o.ruleCount} rules checked</span>
              <button className={`btn ${o.id === firstActionable ? "primary" : ""}`} onClick={() => go(`#/suggestions/${o.id}`)}>Continue setting up</button>
            </>
          ) : (
            <button className={`btn ${o.id === firstActionable ? "primary" : ""}`} onClick={() => go(`#/suggestions/${o.id}`)}>Turn into a tool <Icon name="arrow" size={14} /></button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>{todo.length ? `${todo.length === 1 ? "1 job" : `${todo.length} jobs`} from your chats could become tools` : "Every job Rote found is now a tool"}</h1>
        <p>
          Rote read {s.conversationCount} chats{s.workspace.source === "sample" ? " (the Kettle & Crumb examples)" : ""} and found requests you made again and again that have one right answer. A tool answers them instantly, the same way every time, without AI.
        </p>
      </header>

      {todo.length ? <ul className="suggestions">{todo.map(card)}</ul> : null}
      {done.length ? (
        <>
          <h2 className="group-title">Already tools</h2>
          <ul className="suggestions">{done.map(card)}</ul>
        </>
      ) : null}

      {judged.length ? (
        <details className="disclose block">
          <summary>{plural(judged.length, "job")} where you should keep using AI</summary>
          <div className="disclose-body">
            <p className="muted">These need judgment each time, like writing captions, so there’s no single right answer to build a tool around.</p>
            <ul className="plain-list">
              {judged.map((o) => <li key={o.id}><b>{o.name}</b> · asked {plural(o.count, "time")}. {o.why}</li>)}
            </ul>
          </div>
        </details>
      ) : null}
      {unjudged.length ? (
        <details className="disclose block">
          <summary>{plural(unjudged.length, "other request")} you made more than once</summary>
          <div className="disclose-body">
            <p className="muted">
              Rote couldn’t tell whether these have one right answer.
              {s.claude.state !== "ready" ? " With Claude connected (see Your chats), it can judge them too." : ""}
            </p>
            <ul className="plain-list">
              {unjudged.map((o) => <li key={o.id}><b>{o.name}</b> · {plural(o.count, "time")}</li>)}
            </ul>
          </div>
        </details>
      ) : null}
    </div>
  );
}
