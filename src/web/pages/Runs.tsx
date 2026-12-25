import { useApp } from "../App";

export function RunsPage() {
  const { state, go } = useApp();
  const runs = state!.runs;
  const names = new Map(state!.tools.map((t) => [t.slug, t]));
  const api = runs.filter((r) => r.via === "api").length;
  return (
    <>
      <header className="page-head">
        <div>
          <h1><span className="n">{runs.length}</span> runs, <span className="n">0</span> AI calls</h1>
          <p>Every run of every tool, with the exact version and inputs. {api ? `${api} came in over the API.` : "Calls to the HTTP endpoint appear here too."}</p>
        </div>
      </header>
      {runs.length ? (
        <div className="table-scroll"><table className="ruled" style={{ marginTop: 18 }}>
          <colgroup><col style={{ width: 130 }} /><col style={{ width: "22%" }} /><col style={{ width: 70 }} /><col style={{ width: 70 }} /><col /><col style={{ width: 150 }} /></colgroup>
          <thead><tr><th>No.</th><th>Tool</th><th>Ver.</th><th>Via</th><th>Result</th><th>When</th></tr></thead>
          <tbody>
            {runs.map((r) => {
              const t = names.get(r.slug);
              const o = r.output;
              const result = o.ok
                ? o.checks?.length
                  ? o.passed ? "Passes every rule" : `Broke ${o.checks.filter((c: any) => !c.passed && c.severity === "error").map((c: any) => c.id).join(", ")}`
                  : Object.entries(o.result).map(([k, v]) => `${k} ${typeof v === "string" && v.length > 40 ? v.slice(0, 40) + "…" : v}`).join(" · ")
                : `${o.error.code}: ${o.error.message}`;
              return (
                <tr key={r.id} className={o.ok && o.passed !== false ? "" : "fail"}>
                  <td><span className="serial">{r.id}</span></td>
                  <td><a href={`#/tools/${r.slug}`} onClick={(e) => { e.preventDefault(); go(`#/tools/${r.slug}`); }}>{t?.name ?? r.slug}</a></td>
                  <td className="mono">v{r.version}</td>
                  <td>{r.via === "api" ? <span className="tag carbon">API</span> : <span className="tag plain">App</span>}</td>
                  <td style={{ color: o.ok && o.passed !== false ? "var(--ink)" : "var(--rule)", overflowWrap: "anywhere" }}>{result}</td>
                  <td>{new Date(r.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      ) : (
        <div className="empty" style={{ marginTop: 20 }}>
          <p>No runs yet. Open a tool and run it, or call its endpoint.</p>
          <button className="btn primary" onClick={() => go("#/tools")}>Go to tools</button>
        </div>
      )}
    </>
  );
}
