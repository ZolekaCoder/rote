import { useRef, useState } from "react";
import { api, ApiError, Job, waitJob } from "../api";
import { useApp } from "../App";
import { ErrorNotice, Progress } from "../components";
import { Icon } from "../icons";

/** Import chats (file, paste or the example set), show named progress, then land on what was found. */
export function useImport() {
  const { state, refresh, go, toast } = useApp();
  const claudeReady = state?.claude.state === "ready";
  const [engine, setEngine] = useState<"claude" | "offline">(claudeReady ? "claude" : "offline");
  const [job, setJob] = useState<Job | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      go("#/suggestions");
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function fromFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 200 * 1024 * 1024) return setError("That file is over 200\u00a0MB. Open the export, take out conversations.json, and choose that file instead.");
    if (f.name.endsWith(".zip")) return setError("That’s the whole export (.zip). Unzip it first, then choose conversations.json from inside.");
    const text = await f.text();
    run(`Reading ${f.name}`, () => api.importText(text, f.name.replace(/\.json$/, ""), engine));
  }
  const fromText = (text: string) => run("Reading your pasted chats", () => api.importText(text, "Pasted chats", engine));
  // The example chats live in their own workspace; if it is already set up, just open it.
  const sample = async () => {
    const list = await api.workspaces().catch(() => null);
    if (list?.list.find((w) => w.id === "example")?.name) {
      await api.setWorkspace("example");
      await refresh();
      go("#/suggestions");
      return;
    }
    return run("Reading the example chats", () => api.importSample(engine));
  };
  return { engine, setEngine, claudeReady, job, busy, error, fromFile, fromText, sample };
}
export type Importer = ReturnType<typeof useImport>;

export function ImportProgress({ imp }: { imp: Importer }) {
  return (
    <div className="narrow">
      <Progress job={imp.job} title={imp.busy ?? "Reading your chats"} />
      <p className="muted" style={{ marginTop: 12 }}>Rote is looking for requests you made again and again. This usually takes a few seconds.</p>
    </div>
  );
}

export function OwnChats({ imp, primary = true }: { imp: Importer; primary?: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [paste, setPaste] = useState("");
  return (
    <div className="own-chats">
      {imp.error ? <ErrorNotice>{imp.error}</ErrorNotice> : null}
      <label
        className={`drop ${over ? "over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); imp.fromFile(e.dataTransfer.files[0]); }}
      >
        <Icon name="upload" size={22} />
        <span className="drop-title">Drop your chat export here</span>
        <span className="muted">The <code>conversations.json</code> file from ChatGPT or Claude</span>
        <span className={`btn ${primary ? "primary" : ""}`}>Choose file</span>
        <input ref={fileRef} type="file" accept=".json,application/json,.txt,.md" className="sr-only" onChange={(e) => imp.fromFile(e.target.files?.[0])} />
      </label>
      <details className="disclose">
        <summary>How do I get my chats?</summary>
        <div className="disclose-body">
          <p><b>ChatGPT:</b> Settings → Data controls → Export data. You’ll get an email with a zip; unzip it and choose <code>conversations.json</code>.</p>
          <p><b>Claude:</b> Settings → Privacy → Export data. Unzip it and choose <code>conversations.json</code>.</p>
        </div>
      </details>
      <details className="disclose">
        <summary>Paste a few chats instead</summary>
        <div className="disclose-body">
          <div className="field">
            <label htmlFor="paste">Your chats</label>
            <textarea id="paste" name="paste" autoComplete="off" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"You: Make me a UTM link for https://…\nChatGPT: Here’s your link…\n---\nYou: What’s my ROAS if I spent 1,520 and made 4,850?\nChatGPT: …"} />
            <span className="help">Start each line with “You:” or “ChatGPT:”. Put a line of --- between chats.</span>
          </div>
          <button className="btn" disabled={!paste.trim()} onClick={() => imp.fromText(paste)}>Find my repeated jobs</button>
        </div>
      </details>
    </div>
  );
}

export function PrivacyLine({ imp }: { imp: Importer }) {
  if (!imp.claudeReady) return <p className="privacy"><Icon name="check" size={14} /> Your chats stay on this computer. Rote reads them here, without AI.</p>;
  return (
    <div className="privacy">
      <Icon name="alert" size={14} />
      <span>
        {imp.engine === "claude" ? "Rote sends your chats to Claude (Anthropic) to understand them. " : "Your chats stay on this computer. Rote will only recognise common marketing jobs. "}
        <button className="link" onClick={() => imp.setEngine(imp.engine === "claude" ? "offline" : "claude")}>{imp.engine === "claude" ? "Keep them on this computer instead" : "Use Claude instead"}</button>
      </span>
    </div>
  );
}
