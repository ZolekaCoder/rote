/**
 * Offline discovery (no model): archetype vocabulary scoring, then TF-IDF
 * cosine clustering for whatever is left. Offline spec synthesis fills an
 * archetype template with values and examples lifted from the user's history.
 */
import type { Example, Spec } from "../engine/spec";
import { ARCHETYPES, Archetype } from "./archetypes";
import type { Conversation } from "./parse";

export interface Evidence {
  conversationId: string;
  title: string;
  date: string | null;
  quote: string;
}

export interface Opportunity {
  id: string;
  key: string;
  name: string;
  conversationIds: string[];
  count: number;
  firstSeen: string | null;
  lastSeen: string | null;
  automatable: boolean | null;
  why: string;
  callsPerMonth: number;
  samples: Evidence[];
  foundBy: "claude" | "offline" | "external";
}

const userText = (c: Conversation) => c.messages.filter((m) => m.role === "user").map((m) => m.text).join("\n");
const firstUser = (c: Conversation) => c.messages.find((m) => m.role === "user")?.text ?? "";

export function scoreArchetype(a: Archetype, text: string): number {
  const t = text.toLowerCase();
  let s = 0;
  for (const [term, w] of Object.entries(a.terms)) {
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^a-z0-9])${esc}($|[^a-z0-9])`).test(t)) s += w;
  }
  return s;
}

const STOP = new Set("a an and are as at be but by can do for from have how i in is it me my of on or our please so that the this to was we what with you your just need make help write give".split(" "));
function tokens(s: string): string[] {
  return s.toLowerCase().replace(/https?:\/\/\S+/g, " ").match(/[a-z][a-z0-9%/'-]{1,}/g)?.filter((w) => !STOP.has(w)) ?? [];
}

function tfidfClusters(docs: { id: string; text: string }[], threshold = 0.42) {
  const df = new Map<string, number>();
  const tfs = docs.map((d) => {
    const tf = new Map<string, number>();
    for (const w of tokens(d.text)) tf.set(w, (tf.get(w) ?? 0) + 1);
    for (const w of tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);
    return tf;
  });
  const N = docs.length;
  const vecs = tfs.map((tf) => {
    const v = new Map<string, number>();
    let norm = 0;
    for (const [w, c] of tf) {
      const x = (1 + Math.log(c)) * Math.log(1 + N / (df.get(w) ?? 1));
      v.set(w, x);
      norm += x * x;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [w, x] of v) v.set(w, x / norm);
    return v;
  });
  const cos = (a: Map<string, number>, b: Map<string, number>) => {
    let s = 0;
    for (const [w, x] of a) s += x * (b.get(w) ?? 0);
    return s;
  };
  const clusters: { members: number[]; centroid: Map<string, number> }[] = [];
  vecs.forEach((v, i) => {
    let best = -1, bestSim = threshold;
    clusters.forEach((c, ci) => {
      const sim = cos(v, c.centroid);
      if (sim >= bestSim) { best = ci; bestSim = sim; }
    });
    if (best < 0) clusters.push({ members: [i], centroid: new Map(v) });
    else {
      const c = clusters[best];
      c.members.push(i);
      const k = c.members.length;
      const next = new Map<string, number>();
      for (const [w, x] of c.centroid) next.set(w, (x * (k - 1)) / k);
      for (const [w, x] of v) next.set(w, (next.get(w) ?? 0) + x / k);
      let norm = 0;
      for (const x of next.values()) norm += x * x;
      norm = Math.sqrt(norm) || 1;
      for (const [w, x] of next) next.set(w, x / norm);
      c.centroid = next;
    }
  });
  return clusters.map((c) => ({ ids: c.members.map((i) => docs[i].id), top: [...c.centroid.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w) }));
}

export function monthsSpanned(convs: Conversation[]) {
  const ts = convs.map((c) => (c.createdAt ? Date.parse(c.createdAt) : NaN)).filter((t) => !Number.isNaN(t));
  if (ts.length < 2) return 1;
  return Math.max(1, (Math.max(...ts) - Math.min(...ts)) / (30.44 * 86400000));
}

export function evidenceFor(c: Conversation): Evidence {
  const q = firstUser(c).replace(/\s+/g, " ").trim();
  return { conversationId: c.id, title: c.title, date: c.createdAt, quote: q.length > 180 ? q.slice(0, 177) + "…" : q };
}

export function buildOpportunity(serial: number, key: string, name: string, members: Conversation[], all: Conversation[], automatable: boolean | null, why: string, foundBy: Opportunity["foundBy"]): Opportunity {
  const dates = members.map((c) => c.createdAt).filter(Boolean).sort() as string[];
  const months = monthsSpanned(all);
  const sorted = [...members].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  return {
    id: `OPP-${String(serial).padStart(4, "0")}`,
    key,
    name,
    conversationIds: members.map((c) => c.id),
    count: members.length,
    firstSeen: dates[0] ?? null,
    lastSeen: dates[dates.length - 1] ?? null,
    automatable,
    why,
    callsPerMonth: Math.round((members.length / months) * 10) / 10,
    samples: sorted.slice(0, 6).map(evidenceFor),
    foundBy,
  };
}

export function discoverOffline(convs: Conversation[], firstSerial = 41): Opportunity[] {
  const assigned = new Map<string, Conversation[]>();
  const rest: Conversation[] = [];
  for (const c of convs) {
    const text = `${c.title}\n${userText(c)}`;
    let best: Archetype | null = null, bestScore = 0;
    for (const a of ARCHETYPES) {
      const s = scoreArchetype(a, text);
      if (s > bestScore) { best = a; bestScore = s; }
    }
    if (best && bestScore >= 4) assigned.set(best.key, [...(assigned.get(best.key) ?? []), c]);
    else rest.push(c);
  }
  const opps: { members: Conversation[]; key: string; name: string; automatable: boolean | null; why: string }[] = [];
  for (const a of ARCHETYPES) {
    const m = assigned.get(a.key);
    if (m && m.length >= 3) opps.push({ members: m, key: a.key, name: a.name, automatable: a.automatable, why: a.why });
  }
  const byId = new Map(convs.map((c) => [c.id, c]));
  for (const cl of tfidfClusters(rest.map((c) => ({ id: c.id, text: `${c.title} ${firstUser(c)}` })))) {
    if (cl.ids.length < 4) continue;
    const members = cl.ids.map((id) => byId.get(id)!);
    const label = firstUser(members[0]).replace(/\s+/g, " ").slice(0, 60);
    opps.push({ members, key: `cluster-${cl.top.join("-")}`, name: `Repeated: “${label}${label.length >= 60 ? "…" : ""}”`, automatable: null, why: `Asked ${members.length} times in near-identical words (${cl.top.join(", ")}). Offline mode has no template for it; connect Claude to judge it and draft a spec.` });
  }
  opps.sort((a, b) => Number(b.automatable === true) - Number(a.automatable === true) || b.members.length - a.members.length);
  return opps.map((o, i) => buildOpportunity(firstSerial + i, o.key, o.name, o.members, convs, o.automatable, o.why, "offline"));
}

// ---------- offline synthesis ----------
const NUM = "\\$?\\s?([0-9][0-9,]*(?:\\.[0-9]+)?)";
function liftNumber(text: string, aliases: string[]): number | null {
  for (const a of aliases) {
    const esc = a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = text.match(new RegExp(`${esc}\\s*(?:is|was|of|:|=)?\\s*${NUM}`, "i")) ?? text.match(new RegExp(`${NUM}\\s*%?\\s*${esc}`, "i"));
    if (m) return Number(m[1].replace(/,/g, ""));
  }
  return null;
}

function promoExample(c: Conversation): Example | null {
  const u = firstUser(c);
  const a = c.messages.find((m) => m.role === "assistant")?.text ?? "";
  const headline = u.match(/["“]([^"”]{5,120})["”]/)?.[1];
  const dates = u.match(/\d{4}-\d{2}-\d{2}/g);
  const url = u.match(/https?:\/\/[^\s,)]+/)?.[0]?.replace(/[.]$/, "");
  const channel = u.match(/\b(email|instagram|tiktok|site)\b/i)?.[1]?.toLowerCase();
  const disc = u.match(/(\d{1,2})\s?%\s*(?:off|discount)/i)?.[1] ?? headline?.match(/(\d{1,2})%/)?.[1];
  if (!headline || !dates || dates.length < 2 || !url || !channel || !disc) return null;
  const pastPass = /good to go|looks good/i.test(a) && !/fix/i.test(a);
  return {
    conversationId: c.id,
    note: `“${headline}” on ${channel}`,
    input: { headline, discount_percent: Number(disc), start_date: dates[0], end_date: dates[1], channel, landing_url: url },
    expected: pastPass ? { R1: true, R2: true, R3: true, R4: true, R5: true, R6: true } : {
      ...(/above your \d+% cap|above \d+%/i.test(a) ? { R1: false } : {}),
      ...(/-day limit|over the \d+-day/i.test(a) ? { R3: false } : {}),
      ...(/character/i.test(a) ? (channel === "email" ? { R4: false } : { R5: false }) : {}),
      ...(/isn't https|not https|kettleandcrumb\.com\)? isn't/i.test(a) ? { R6: false } : {}),
    },
  };
}

function roasExample(c: Conversation, a: Archetype): Example | null {
  const u = firstUser(c).replace(/\$/g, "");
  const ans = c.messages.find((m) => m.role === "assistant")?.text ?? "";
  const input: Record<string, number> = {};
  for (const [k, al] of Object.entries(a.inputAliases ?? {})) {
    const v = liftNumber(u, al);
    if (v === null) return null;
    input[k] = v;
  }
  const expected: Record<string, number> = {};
  for (const [k, al] of Object.entries(a.outputAliases ?? {})) {
    const v = liftNumber(ans.replace(/\$/g, ""), al);
    if (v !== null) expected[k] = v;
  }
  return { conversationId: c.id, note: `Spend ${input.ad_spend}, revenue ${input.revenue}`, input, expected };
}

function utmExample(c: Conversation): Example | null {
  const u = firstUser(c);
  const ans = c.messages.find((m) => m.role === "assistant")?.text ?? "";
  const page = u.match(/https?:\/\/[^\s,)]+/)?.[0]?.replace(/[.]$/, "");
  const source = u.match(/(?:utm_)?source\s+([a-z0-9_-]+)/i)?.[1] ?? u.match(/the .+? ([a-z]+) post/i)?.[1];
  const medium = u.match(/(?:utm_)?medium\s+([a-z_]+)/i)?.[1];
  const campaign = u.match(/campaign\s+["“]?([^"”,.]+?)["”]?(?:,|\.|$)/i)?.[1] ?? u.match(/utm for the (.+?) [a-z]+ post/i)?.[1];
  const content = u.match(/(?:utm_)?content\s+([a-z0-9-]+)/i)?.[1];
  const past = ans.match(/https?:\/\/\S+/)?.[0];
  if (!page || !source || !medium || !campaign || !past) return null;
  return { conversationId: c.id, note: `${campaign.trim()} · ${source}`, input: { landing_url: page, source, medium, campaign: campaign.trim(), ...(content ? { content } : {}) }, expected: { tracked_url: past } };
}

function codeExample(c: Conversation): Example | null {
  const u = firstUser(c);
  const code = u.match(/code\s+([A-Za-z0-9-]+)/)?.[1];
  const pct = u.match(/(\d{1,2})%\s*off/)?.[1];
  const exp = u.match(/expires\s+(\d{4}-\d{2}-\d{2})/)?.[1];
  const asOf = u.match(/today is\s+(\d{4}-\d{2}-\d{2})/)?.[1];
  if (!code || !pct || !exp || !asOf) return null;
  const a = c.messages.find((m) => m.role === "assistant")?.text ?? "";
  return { conversationId: c.id, note: code, input: { code, percent_off: Number(pct), expires_on: exp, as_of: asOf }, expected: { R1: /Format is fine/.test(a), R2: /Prefix is correct/.test(a), R3: /Not expired/.test(a), R4: /within the cap/.test(a) } };
}

function abExample(c: Conversation): Example | null {
  const u = firstUser(c);
  const m = u.match(/A sent (\d+), A opens (\d+); B sent (\d+), B opens (\d+)/i);
  if (!m) return null;
  return { conversationId: c.id, note: `A ${m[2]}/${m[1]} vs B ${m[4]}/${m[3]}`, input: { visitors_a: +m[1], conversions_a: +m[2], visitors_b: +m[3], conversions_b: +m[4] }, expected: {} };
}

/** The whole sentence (or clause) around a match, trimmed to a readable length. */
function sentenceAround(text: string, at: number, len: number): string {
  const flat = text.replace(/\s+/g, " ");
  let a = at, b = at + len;
  while (a > 0 && !/[.!?\n]/.test(flat[a - 1])) a--;
  while (b < flat.length && !/[.!?]/.test(flat[b])) b++;
  let q = flat.slice(a, b + 1).trim();
  if (q.length > 140) {
    const rel = at - a;
    const from = Math.max(0, rel - 50);
    const cut = q.slice(from, from + 130);
    q = (from > 0 ? "…" : "") + cut.replace(/^\S*\s/, from > 0 ? "" : "$&").trim() + (from + 130 < q.length ? "…" : "");
  }
  return q;
}

export function synthesizeOffline(opp: Opportunity, convs: Conversation[]): Spec | null {
  const a = ARCHETYPES.find((x) => x.key === opp.key);
  if (!a?.template) return null;
  const members = convs.filter((c) => opp.conversationIds.includes(c.id));
  const spec: Spec = JSON.parse(JSON.stringify({ ...a.template, examples: [] }));

  // business-rule values from the user's own words
  for (const p of spec.params) {
    const pats = a.paramPatterns?.[p.name] ?? [];
    const hits: { value: string; c: Conversation; quote: string }[] = [];
    for (const c of members) {
      const t = userText(c);
      for (const re of pats) {
        const m = t.match(re);
        if (m) {
          hits.push({ value: m[1], c, quote: sentenceAround(t, m.index ?? 0, m[0].length) });
          break;
        }
      }
    }
    if (p.name === "brand_domain") {
      const hosts = new Map<string, number>();
      for (const c of members) for (const u of userText(c).match(/https?:\/\/[^\s,)]+/g) ?? []) {
        try { const h = new URL(u).hostname.replace(/^www\./, ""); hosts.set(h, (hosts.get(h) ?? 0) + 1); } catch {}
      }
      const top = [...hosts.entries()].sort((x, y) => y[1] - x[1])[0];
      if (top) {
        p.value = top[0];
        const ex = members.find((c) => userText(c).includes(top[0]));
        if (ex) p.evidence = [{ conversationId: ex.id, quote: `Most links you shared (${top[1]}) go to ${top[0]}` }];
      }
      continue;
    }
    if (hits.length) {
      const counts = new Map<string, number>();
      hits.forEach((h) => counts.set(h.value, (counts.get(h.value) ?? 0) + 1));
      const [value] = [...counts.entries()].sort((x, y) => y[1] - x[1])[0];
      p.value = p.type === "number" ? Number(value) : value;
      p.evidence = hits.filter((h) => h.value === value).slice(0, 3).map((h) => ({ conversationId: h.c.id, quote: h.quote }));
    }
  }
  // attach evidence to rules that use an evidenced param
  for (const r of spec.rules) {
    const ps = spec.params.filter((p) => r.assert.includes(p.name) && p.evidence.length);
    r.evidence = ps.flatMap((p) => p.evidence).slice(0, 2);
    r.status = "proposed";
  }

  const extract = (c: Conversation) =>
    a.key === "promo-check" ? promoExample(c) : a.key === "roas-cac" ? roasExample(c, a) : a.key === "utm-builder" ? utmExample(c) : a.key === "discount-code" ? codeExample(c) : a.key === "ab-significance" ? abExample(c) : null;
  for (const c of members) {
    if (spec.examples.length >= 8) break;
    const ex = extract(c);
    if (ex) spec.examples.push(ex);
  }
  return spec;
}
