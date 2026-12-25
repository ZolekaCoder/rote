import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Conversation } from "../discovery/parse";
import { api, AppState, fmtDate } from "./api";
import { Icon } from "./icons";
import { HistoryPage } from "./pages/History";
import { OpportunitiesPage } from "./pages/Opportunities";
import { RunsPage } from "./pages/Runs";
import { ToolsPage } from "./pages/Tools";

interface Ctx {
  state: AppState | null;
  refresh: () => Promise<AppState | null>;
  go: (hash: string) => void;
  openConversation: (id: string) => void;
  toast: (msg: string) => void;
}
const AppCtx = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppCtx);

function useHash() {
  const [hash, setHash] = useState(location.hash || "#/");
  useEffect(() => {
    const on = () => setHash(location.hash || "#/");
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return hash;
}

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastMsg, setToast] = useState<string | null>(null);
  const [conv, setConv] = useState<{ id: string; data: Conversation | null; error?: string } | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const hash = useHash();

  const refresh = useCallback(async () => {
    try {
      const s = await api.state();
      setState(s);
      setLoadError(null);
      return s;
    } catch (e) {
      setLoadError((e as Error).message);
      return null;
    }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const toast = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast((t) => (t === m ? null : t)), 2600);
  }, []);
  const go = useCallback((h: string) => { location.hash = h; }, []);
  const openConversation = useCallback((id: string) => {
    setConv({ id, data: null });
    dlg.current?.showModal();
    api.conversation(id).then((data) => setConv({ id, data }), (e) => setConv({ id, data: null, error: e.message }));
  }, []);

  const [, route, ...rest] = hash.replace(/^#/, "").split("/");
  const page = route || (state?.workspace ? "opportunities" : "history");
  useEffect(() => {
    document.title = `${page[0].toUpperCase()}${page.slice(1)} · Rote`;
  }, [page]);

  const s = state;
  const automatable = s?.opportunities.filter((o) => o.automatable).length ?? 0;
  return (
    <AppCtx.Provider value={{ state, refresh, go, openConversation, toast }}>
      <div className="shell">
        <aside className="rail">
          <a className="wordmark" href="#/">Rote<i>.</i></a>
          <nav className="nav" aria-label="Main">
            <a href="#/history" aria-current={page === "history" ? "page" : undefined}>
              <Icon name="history" /> History <span className="count">{s?.conversationCount || ""}</span>
              {s?.workspace ? <span className="sub">conversations imported</span> : null}
            </a>
            <a href="#/opportunities" aria-current={page === "opportunities" ? "page" : undefined}>
              <Icon name="list" /> Opportunities <span className="count">{s?.workspace ? automatable : ""}</span>
            </a>
            <a href="#/tools" aria-current={page === "tools" ? "page" : undefined}>
              <Icon name="tool" /> Tools <span className="count">{s?.tools.length || ""}</span>
            </a>
            <a href="#/runs" aria-current={page === "runs" ? "page" : undefined}>
              <Icon name="runs" /> Runs <span className="count">{s?.runs.length || ""}</span>
            </a>
          </nav>
          <div className="rail-foot">
            {s?.workspace ? (
              <div className="engine">
                <span className="box-label">Workspace</span>
                <span>{s.workspace.name}</span>
                <span className="muted">Imported {fmtDate(s.workspace.importedAt)}</span>
              </div>
            ) : null}
            <div className="engine">
              <span className="box-label">Discovery</span>
              <span><span className={`dot ${s?.claude.state === "ready" ? "" : "off"}`} />{s?.claude.state === "ready" ? `Claude · ${s.model}` : "Offline"}</span>
              {s && s.claude.state !== "ready" ? <span className="muted" style={{ fontSize: 11.5 }}>{s.claude.state === "rejected" ? "API key rejected" : s.claude.state === "no-key" ? "No API key set" : "Claude unreachable"}</span> : null}
              <span className="muted" style={{ fontSize: 11.5 }}>Tools never use AI</span>
            </div>
          </div>
        </aside>
        <main className="main" id="main">
          {loadError && !s ? (
            <div className="notice error" role="alert"><Icon name="alert" /><div><b>Can't reach Rote's server.</b> {loadError} Start it with <code>npm run dev</code>, then <button className="btn small" onClick={refresh}>Try again</button></div></div>
          ) : !s ? (
            <div style={{ display: "grid", gap: 10, maxWidth: 520 }}><div className="skeleton" style={{ width: "60%", height: 22 }} /><div className="skeleton" /><div className="skeleton" style={{ width: "80%" }} /></div>
          ) : page === "history" ? (
            <HistoryPage />
          ) : page === "opportunities" ? (
            <OpportunitiesPage selected={rest[0]} />
          ) : page === "tools" ? (
            <ToolsPage selected={rest[0]} tab={rest[1]} />
          ) : page === "runs" ? (
            <RunsPage />
          ) : (
            <HistoryPage />
          )}
        </main>
      </div>
      <dialog className="drawer" ref={dlg} onClose={() => setConv(null)} onClick={(e) => { if (e.target === dlg.current) dlg.current?.close(); }} aria-label="Conversation">
        {conv ? (
          <>
            <div className="drawer-head">
              <div>
                <span className="serial">{conv.id}</span>
                <h2 style={{ marginTop: 4 }}>{conv.data?.title ?? "Loading…"}</h2>
                {conv.data ? <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>{fmtDate(conv.data.createdAt)} · {conv.data.messages.length} messages · from {conv.data.source === "chatgpt" ? "ChatGPT export" : conv.data.source === "claude" ? "Claude export" : "pasted text"}</p> : null}
              </div>
              <button className="btn small" onClick={() => dlg.current?.close()} aria-label="Close conversation"><Icon name="x" /></button>
            </div>
            <div className="msgs">
              {conv.error ? <div className="notice error"><Icon name="alert" />{conv.error}</div> : null}
              {conv.data?.messages.map((m, i) => (
                <div key={i} className={`msg ${m.role}`}>
                  <span className="who">{m.role === "user" ? "You asked" : "AI answered"}</span>
                  <div className="body">{m.text}</div>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </dialog>
      {toastMsg ? <div className="toast" role="status">{toastMsg}</div> : null}
    </AppCtx.Provider>
  );
}
