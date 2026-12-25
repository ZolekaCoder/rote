import { useEffect, useState } from "react";
import type { Job, Stage } from "./api";
import { Icon } from "./icons";

const STAGES: { key: Stage; label: string }[] = [
  { key: "found", label: "Found" },
  { key: "specified", label: "Specified" },
  { key: "approved", label: "Rules approved" },
  { key: "compiled", label: "Compiled" },
  { key: "tested", label: "Tested" },
];

/** The lifecycle strip: five fixed cells, identical on every screen. */
export function Strip({ stage, approved, total, tests, compact }: { stage: Stage; approved?: number; total?: number; tests?: { passed: number; total: number; failed: number }; compact?: boolean }) {
  const at = STAGES.findIndex((s) => s.key === stage);
  // "compiled" with failing tests leaves the strip waiting on Tested
  const reached = (i: number) => i <= at && !(i === 4 && tests && tests.failed > 0);
  const current = STAGES.findIndex((_, i) => !reached(i));
  return (
    <div className={`strip ${compact ? "compact" : ""}`} role="list" aria-label="Tool lifecycle">
      {STAGES.map((s, i) => {
        const done = reached(i);
        const now = i === current;
        let v: string = done ? "Done" : "Not yet";
        if (s.key === "approved" && total) v = `${approved ?? 0} / ${total}`;
        if (s.key === "tested" && tests) v = tests.failed ? `${tests.failed} failing` : `${tests.passed} / ${tests.total}`;
        return (
          <div key={s.key} role="listitem" className={`${done ? "" : "todo"} ${now ? `now ${i >= 3 ? "pinkc" : ""}` : ""}`} aria-current={now ? "step" : undefined}>
            <div className="k"><span className="long">{i + 1} {s.label}</span><span className="short">{i + 1} {s.label.split(" ").pop()}</span></div>
            <div className="v">{done && !(s.key === "approved" && total) && !(s.key === "tested" && tests) ? <Icon name="check" size={14} /> : null}{v}</div>
          </div>
        );
      })}
    </div>
  );
}

/** Generative-AI loading: named stages and elapsed time, never a bare spinner. */
export function Progress({ job, title }: { job: Job | null; title: string }) {
  const [t0] = useState(() => Date.now());
  const [, tick] = useState(0);
  useEffect(() => {
    const i = setInterval(() => tick((x) => x + 1), 500);
    return () => clearInterval(i);
  }, []);
  const secs = Math.floor((Date.now() - t0) / 1000);
  return (
    <div className="progress" role="status" aria-live="polite">
      <div className="p-head"><b>{title}</b><span className="mono muted">{secs}s</span></div>
      <ol>
        {(job?.steps ?? [{ label: "Starting", state: "active" as const }]).map((s, i) => (
          <li key={i} className={s.state}>
            <span className="tick">{s.state === "done" ? <Icon name="check" size={14} /> : s.state === "active" ? <span className="pulse" /> : <Icon name="minus" size={12} />}</span>
            <span>{s.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ErrorNotice({ children, onRetry }: { children: React.ReactNode; onRetry?: () => void }) {
  return (
    <div className="notice error" role="alert">
      <Icon name="alert" />
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <div>{children}</div>
        {onRetry ? <button className="btn small" onClick={onRetry}>Try again</button> : null}
      </div>
    </div>
  );
}

export function CopyLine({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="copyline">
      <code>{text}</code>
      <button
        onClick={() => {
          navigator.clipboard.writeText(text).then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          });
        }}
      >
        {done ? "Copied" : label}
      </button>
    </div>
  );
}
