import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Conversation } from "../discovery/parse";
import { api, AppState, fmtDate } from "./api";
import { Icon } from "./icons";
import { useSound } from "./sound";
import { ActivityPage } from "./pages/Activity";
import { ConnectPage } from "./pages/Connect";
import { ChatsPage } from "./pages/Chats";
import { SetupPage } from "./pages/Setup";
import { SuggestionsPage } from "./pages/Suggestions";
import { ToolsPage } from "./pages/Tools";
import { WelcomePage } from "./pages/Welcome";

interface Ctx {
  state: AppState | null;
  refresh: () => Promise<AppState | null>;
  go: (hash: string) => void;
  openConversation: (id: string) => void;
  toast: (msg: string) => void;
}
const AppCtx = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppCtx);

/** One-shot hand-offs between pages (e.g. "use these inputs", "this tool was just created"). */
export const handoff: { inputs?: { slug: string; input: Record<string, unknown> }; created?: { slug: string; updated: boolean } } = {};

function useHash() {
  const [hash, setHash] = useState(location.hash || "#/");
  useEffect(() => {
    const on = () => {
      setHash(location.hash || "#/");
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return hash;
}

const LEGACY: Record<string, string> = { history: "chats", opportunities: "suggestions", runs: "activity" };

function SoundSwitch() {
  const [on, set] = useSound();
  return (
    <button className="sound-switch" aria-pressed={on} onClick={() => set(!on)}>
      <Icon name={on ? "sound" : "mute"} />
      <span>Stamp sounds {on ? "on" : "off"}</span>
    </button>
  );
}

/** Which workspace you're in. The example chats are made up and never mix with yours. */
function WorkspaceSwitch() {
  const { state, refresh, go } = useApp();
  const [other, setOther] = useState<{ id: string; name: string | null } | null>(null);
  useEffect(() => {
    api.workspaces().then((w) => setOther(w.list.find((x) => x.id !== w.active && (x.id === "mine" || x.name)) ?? null), () => {});
  }, [state?.workspaceId]);
  if (!state) return null;
  const switchTo = async (id: string) => {
    await api.setWorkspace(id);
    await refresh();
    go("#/");
  };
  return (
    <div className="ws">
      <p className="ws-name">{state.isDemo ? "Example workspace" : "Your workspace"}{state.isDemo ? <span> made-up chats</span> : null}</p>
      {other ? <button className="ws-switch" onClick={() => switchTo(other.id)}>{other.id === "example" ? "Open the example" : "Switch to yours"}</button> : null}
    </div>
  );
}

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastMsg, setToast] = useState<string>("");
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
    setTimeout(() => setToast((t) => (t === m ? "" : t)), 3200);
  }, []);
  const go = useCallback((h: string) => { location.hash = h; }, []);
  const openConversation = useCallback((id: string) => {
    setConv({ id, data: null });
    dlg.current?.showModal();
    api.conversation(id).then((data) => setConv({ id, data }), (e) => setConv({ id, data: null, error: e.message }));
  }, []);

  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  let [route, ...rest] = parts;
  if (route && LEGACY[route]) route = LEGACY[route];
  const s = state;
  const hasData = !!(s?.workspace || s?.tools.length);
  const remaining = s ? s.opportunities.filter((o) => o.automatable === true && !o.toolSlug).length : 0;
  const page = !s ? "loading" : !hasData && route !== "chats" ? "welcome" : route || (s.tools.length ? "tools" : "suggestions");

  useEffect(() => {
    const titles: Record<string, string> = { welcome: "Welcome", tools: "Your tools", suggestions: "Suggestions", chats: "Your chats", activity: "Activity", connect: "Use in AI apps" };
    document.title = `${titles[page] ?? "Rote"} · Rote`;
  }, [page]);

  const navItem = (key: string, label: string, icon: string, count?: number | string) => (
    <a href={`#/${key}`} aria-current={page === key ? "page" : undefined}>
      <span>{label}</span>
      {count ? <span className="count">{count}</span> : <span />}
    </a>
  );

  return (
    <AppCtx.Provider value={{ state, refresh, go, openConversation, toast }}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
      <div className={`shell ${hasData ? "" : "bare"}`}>
        <aside className="rail">
          <a className="wordmark" href="#/" translate="no">Rote<i>.</i></a>
          {hasData ? (
            <nav className="nav" aria-label="Main">
              {navItem("tools", "Your tools", "tool", s!.tools.length || "")}
              {navItem("suggestions", "Suggestions", "bulb", remaining || "")}
              {navItem("chats", "Your chats", "chat", s!.conversationCount || "")}
              {navItem("connect", "Use in AI apps", "plug")}
            </nav>
          ) : null}
          {hasData ? (
            <div className="rail-foot">
              <WorkspaceSwitch />
              <a href="#/activity" aria-current={page === "activity" ? "page" : undefined}>Activity</a>
              <SoundSwitch />
              <ul className="pads" aria-label="What the stamp colours mean">
                <li><i className="pad-clear" />All clear</li>
                <li><i className="pad-warn" />Warning</li>
                <li><i className="pad-problem" />Problem</li>
              </ul>
              {s?.workspace ? <p className="muted">Chats imported {fmtDate(s.workspace.importedAt)}</p> : null}
            </div>
          ) : null}
        </aside>
        <main className="main" id="main" tabIndex={-1}>
          {loadError && !s ? (
            <div className="notice error" role="alert"><Icon name="alert" /><div className="notice-body"><div><b>Rote isn’t responding.</b> {loadError}</div><button className="btn small" onClick={refresh}>Try again</button></div></div>
          ) : page === "loading" ? (
            <div className="loading-skel" aria-hidden="true"><div className="skeleton" style={{ width: "50%", height: 26 }} /><div className="skeleton" /><div className="skeleton" style={{ width: "80%" }} /></div>
          ) : page === "welcome" ? (
            <WelcomePage />
          ) : page === "tools" ? (
            <ToolsPage slug={rest[0]} tab={rest[1]} />
          ) : page === "suggestions" ? (
            rest[0] ? <SetupPage key={rest[0]} oppId={rest[0]} step={rest[1]} /> : <SuggestionsPage />
          ) : page === "chats" ? (
            <ChatsPage />
          ) : page === "connect" ? (
            <ConnectPage />
          ) : page === "activity" ? (
            <ActivityPage />
          ) : (
            <ToolsPage />
          )}
        </main>
      </div>
      <dialog className="drawer" ref={dlg} onClose={() => setConv(null)} onClick={(e) => { if (e.target === dlg.current) dlg.current?.close(); }} aria-label="Conversation">
        {conv ? (
          <>
            <div className="drawer-head">
              <div>
                <p className="muted">{conv.data ? `${fmtDate(conv.data.createdAt)} · ${conv.data.messages.length} messages` : "Loading…"}</p>
                <h2>{conv.data?.title ?? "Loading…"}</h2>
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
      <div className="toast-region" role="status" aria-live="polite">{toastMsg ? <div className="toast">{toastMsg}</div> : null}</div>
    </AppCtx.Provider>
  );
}
