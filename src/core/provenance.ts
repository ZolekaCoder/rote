/**
 * Provenance, modelled on W3C PROV-O (https://www.w3.org/TR/prov-o/).
 *
 * Why: a tool's answer is only as trustworthy as the chain behind it. The chain is
 *   conversations ─▶ opportunity ─▶ spec draft (grounded) ─▶ rule approvals (a person)
 *                ─▶ compiled tool (source hash) ─▶ test report
 * and each link has a responsible agent: Rote's offline engine, Claude, an external
 * agent, or the person who approved a rule. That is exactly PROV's Entity / Activity /
 * Agent triangle, so we record it with PROV terms and export JSON-LD that any PROV tool
 * can read. No dependency: it is an append-only list in the workspace store, and the
 * export is plain JSON.
 *
 * What it does not do: prove anything cryptographically, or record every run (runs
 * have their own log). It answers "where did this rule/number/test come from, and who
 * agreed to it?".
 */
export interface ProvRecord {
  id: string;
  kind: "entity" | "activity";
  type: string;
  at: string;
  attrs: Record<string, string | number | boolean>;
  /** "person" = a decision made in the app UI; "cli" = whoever ran the command (a person, or an agent they allowed to). */
  agent?: "rote" | "claude" | "external-agent" | "person" | "cli";
  generatedBy?: string;
  derivedFrom?: string[];
}

export class Provenance {
  private n = 0;
  constructor(private list: () => ProvRecord[]) {}

  activity(type: string, attrs: ProvRecord["attrs"] = {}, agent?: ProvRecord["agent"]): string {
    const who = agent ?? (attrs.engine === "claude" ? "claude" : attrs.engine === "external" ? "external-agent" : "rote");
    const id = `activity:${type}:${Date.now().toString(36)}${(this.n++).toString(36)}`;
    this.list().push({ id, kind: "activity", type, at: new Date().toISOString(), attrs, agent: who });
    return id;
  }

  entity(id: string, type: string, attrs: ProvRecord["attrs"], rel: { generatedBy?: string; derivedFrom?: string[] } = {}) {
    this.list().push({ id, kind: "entity", type, at: new Date().toISOString(), attrs, generatedBy: rel.generatedBy, derivedFrom: rel.derivedFrom && [...new Set(rel.derivedFrom)] });
  }

  /** Everything an entity depends on, transitively, plus the activities that made each. */
  lineage(rootId: string): ProvRecord[] {
    const all = this.list();
    const byId = new Map<string, ProvRecord>();
    for (const r of all) byId.set(r.id, r); // last write wins for re-recorded ids
    const out = new Map<string, ProvRecord>();
    const walk = (id: string) => {
      if (out.has(id)) return;
      const r = byId.get(id);
      if (!r) return;
      out.set(id, r);
      if (r.generatedBy) walk(r.generatedBy);
      r.derivedFrom?.forEach(walk);
    };
    walk(rootId);
    // Rule decisions are activities about a draft; include those for drafts in the chain.
    const drafts = [...out.values()].filter((r) => r.type === "Spec").map((r) => r.id.split("@")[0].replace("draft:", ""));
    for (const r of all) if (r.kind === "activity" && /^(approve|reject)-rule$/.test(r.type) && drafts.includes(String(r.attrs.opp))) out.set(r.id, r);
    return [...out.values()].sort((a, b) => a.at.localeCompare(b.at));
  }

  /** PROV-O as JSON-LD. Conversations appear as referenced entities (their text stays private). */
  toJsonLd(rootId: string) {
    const recs = this.lineage(rootId);
    const node = (r: ProvRecord) => ({
      "@id": `rote:${r.id}`,
      "@type": r.kind === "entity" ? ["prov:Entity", `rote:${r.type}`] : ["prov:Activity", `rote:${r.type}`],
      ...(r.kind === "entity" ? { "prov:generatedAtTime": r.at } : { "prov:startedAtTime": r.at, "prov:wasAssociatedWith": { "@id": `rote:agent/${r.agent}` } }),
      ...(r.generatedBy ? { "prov:wasGeneratedBy": { "@id": `rote:${r.generatedBy}` } } : {}),
      ...(r.derivedFrom?.length ? { "prov:wasDerivedFrom": r.derivedFrom.map((d) => ({ "@id": `rote:${d}` })) } : {}),
      ...Object.fromEntries(Object.entries(r.attrs).map(([k, v]) => [`rote:${k}`, v])),
    });
    const agents = [...new Set(recs.filter((r) => r.agent).map((r) => r.agent!))].map((a) => ({
      "@id": `rote:agent/${a}`,
      "@type": a === "person" ? ["prov:Agent", "prov:Person"] : a === "rote" ? ["prov:Agent", "prov:SoftwareAgent"] : ["prov:Agent", "prov:SoftwareAgent"],
      "rote:name": { rote: "Rote offline engine", claude: "Claude (Anthropic API)", "external-agent": "External agent (e.g. Claude Code)", person: "The person who approved the rules in the app", cli: "Whoever ran the rote command (a person, or an agent they allowed)" }[a],
    }));
    return {
      "@context": { prov: "http://www.w3.org/ns/prov#", rote: "urn:rote:", xsd: "http://www.w3.org/2001/XMLSchema#" },
      "@graph": [...agents, ...recs.map(node)],
    };
  }
}
