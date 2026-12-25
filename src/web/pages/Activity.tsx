import { useEffect, useState } from "react";
import type { Spec } from "../../engine/spec";
import { api } from "../api";
import { handoff, useApp } from "../App";
import { HistoryRow } from "./Tools";

/** Everything every tool has done, newest first. Reached from Your tools, not a top-level destination. */
export function ActivityPage() {
  const { state, go } = useApp();
  const s = state!;
  const [specs, setSpecs] = useState<Record<string, Spec>>({});
  useEffect(() => {
    Promise.all(s.tools.map((t) => api.tool(t.slug).then((d) => [t.slug, d.spec] as const, () => null))).then((xs) =>
      setSpecs(Object.fromEntries(xs.filter(Boolean) as [string, Spec][])),
    );
  }, [s.tools.length]);
  const runs = [...s.runs].reverse();
  return (
    <div className="page">
      <a className="back" href="#/tools">Your tools</a>
      <header className="page-head">
        <h1>Activity</h1>
        <p>Every result you saved and every answer given to another app, newest first. None of them used AI.</p>
      </header>
      {runs.length ? (
        <ul className="history">
          {runs.map((r) => (
            <HistoryRow
              key={r.id}
              run={r}
              spec={specs[r.slug]}
              toolName={s.tools.find((t) => t.slug === r.slug)?.name ?? r.slug}
              onReuse={s.tools.some((t) => t.slug === r.slug) ? () => { handoff.inputs = { slug: r.slug, input: r.input ?? {} }; go(`#/tools/${r.slug}`); } : undefined}
            />
          ))}
        </ul>
      ) : (
        <div className="empty"><p>Nothing yet. Use a tool and save the result, or call it from another app.</p><a className="btn" href="#/tools">Your tools</a></div>
      )}
    </div>
  );
}
