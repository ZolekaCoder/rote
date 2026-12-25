import { useEffect, useState } from "react";
import { api, LibraryView } from "../api";
import { useApp } from "../App";
import { CopyLine, ErrorNotice } from "../components";

/** Your library and the one connector that serves it to other AI apps. */
export function ConnectPage() {
  const { toast } = useApp();
  const [lib, setLib] = useState<LibraryView | null>(null);
  const [error, setError] = useState("");
  const [reveal, setReveal] = useState(false);
  useEffect(() => { api.library().then(setLib, (e) => setError(e.message)); }, []);

  if (error) return <ErrorNotice>{error}</ErrorNotice>;
  if (!lib) return <div className="loading-skel" aria-hidden="true"><div className="skeleton" style={{ width: "40%", height: 26 }} /><div className="skeleton" /></div>;

  const shownToken = reveal ? lib.token : `${lib.token.slice(0, 9)}${"•".repeat(16)}`;
  const claudeCode = `claude mcp add --transport http rote ${lib.mcpUrl} --header "Authorization: Bearer ${lib.token}"`;
  const desktop = JSON.stringify({ mcpServers: { rote: { command: "rote", args: ["mcp"] } } }, null, 2);
  const first = lib.tools[0];
  const curlList = `curl -s ${lib.restUrl} -H "Authorization: Bearer ${lib.token}"`;
  const curlRun = first ? `curl -s ${lib.restUrl}/${first.name} -H "Authorization: Bearer ${lib.token}" -H "content-type: application/json" -d '{…}'` : "";

  async function remove(name: string) {
    try { setLib(await api.libraryRemove(name)); toast(`Removed ${name} from your library`); } catch (e) { toast((e as Error).message); }
  }
  async function rotate() {
    if (!confirm("Make a new token? Apps using the old one stop working until you give them the new one.")) return;
    try { setLib(await api.rotateToken()); setReveal(true); toast("New token made"); } catch (e) { toast((e as Error).message); }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Use your tools in AI apps</h1>
        <p>Connect Claude, or any app that speaks MCP, once. It sees every tool in your library, and new ones as you add them. Calling a tool runs the program Rote built, not an AI, so the same values always give the same answer.</p>
      </header>

      <section className="section">
        <h2>Your library</h2>
        {lib.tools.length ? (
          <table className="ruled">
            <thead><tr><th>Name in other apps</th><th>Tool</th><th>Version</th><th><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>
              {lib.tools.map((t) => (
                <tr key={t.name}>
                  <td><code>{t.name}</code></td>
                  <td>{t.title}{t.workspace !== "mine" ? <span className="muted small"> · {t.workspace} workspace</span> : null}</td>
                  <td>v{t.version}</td>
                  <td><button className="btn small" onClick={() => remove(t.name)}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>Nothing here yet. Open one of your tools, go to <b>Use it elsewhere</b> and choose <b>Add to my library</b>.</p>
        )}
        <p className="muted small">Tools always run at their newest tested version. After you add or remove one, apps that are already connected see the change when they next refresh their tool list; some only refresh when you start a new chat.</p>
      </section>

      <section className="section">
        <h2>Connection</h2>
        <p>Your connector address</p>
        <CopyLine text={lib.mcpUrl} label="Copy address" />
        <p>Your token, which apps send to prove they are you</p>
        <div className="copyline">
          <code translate="no">{shownToken}</code>
          <button className="btn small" onClick={() => setReveal(!reveal)}>{reveal ? "Hide" : "Show"}</button>
        </div>
        <p className="muted small">Keep the token private: anyone with it who can reach this computer can run your library tools. It does not open your chats.</p>
        <div><button className="btn small quiet" onClick={rotate}>Make a new token</button></div>
      </section>

      <section className="section">
        <h2>Connect an app</h2>
        <h3>Claude Code</h3>
        <p className="small">Run this once in a terminal. Rote must be running.</p>
        <CopyLine text={claudeCode} label="Copy command" />
        <h3>Claude Desktop</h3>
        <p className="small">Add this to <code>claude_desktop_config.json</code> (Settings, Developer, Edit config) and restart Claude. Desktop starts Rote itself, so no token is needed.</p>
        <pre className="code">{desktop}</pre>
        <h3>Other MCP apps</h3>
        <p className="small">Use Streamable HTTP at the address above, with the header <code>Authorization: Bearer</code> and your token.</p>
        <h3>Claude on the web</h3>
        <p className="small">claude.ai connects from Anthropic’s servers, so it needs a public HTTPS address. Rote only answers on this computer. To use it there, put Rote behind a tunnel you trust and set <code>ROTE_PUBLIC_URL</code> to that address.</p>
      </section>

      <details className="disclose block">
        <summary>Call your library without MCP</summary>
        <div className="disclose-body dev">
          <p className="small">The same tools over plain HTTP, with the same token. JSON in, JSON out: 200 with results and rule checks, 422 with a field-level error.</p>
          <h3>List your tools and their input schemas</h3>
          <CopyLine text={curlList} label="Copy command" />
          {first ? (<><h3>Run one</h3><CopyLine text={curlRun} label="Copy command" /></>) : null}
        </div>
      </details>
    </div>
  );
}
