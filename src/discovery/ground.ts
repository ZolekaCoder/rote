/**
 * Grounding: a drafted spec may only cite what is really in the user's chats.
 *
 * A model (or a buggy template) can invent a quote, attribute it to the wrong chat,
 * or "remember" an example the user never gave. Every evidence quote must appear in
 * the cited conversation, and every past example's inputs and expected values must
 * appear in that conversation's text. Anything that doesn't is dropped and counted,
 * so tests built from history are tests against real history.
 */
import type { Spec } from "../engine/spec";
import type { Conversation } from "./parse";

export interface Grounding {
  evidenceKept: number;
  evidenceDropped: number;
  examplesKept: number;
  examplesDropped: number;
  expectedDropped: number;
  /** One line per dropped item, so the author can see what to fix. */
  notes: string[];
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[“”«»„]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

/** Numbers as people write them: 1558, 1,558, 1558.00, 3.5 vs 3.50. */
function numberAppears(text: string, n: number): boolean {
  if (!Number.isFinite(n)) return false;
  const found = text.match(/-?\d+(?:\.\d+)?/g) ?? [];
  return found.some((t) => Math.abs(Number(t) - n) < 1e-9);
}

function valueAppears(text: string, v: unknown): boolean {
  if (typeof v === "boolean") return true; // pass/fail verdicts are read from prose, not quoted
  if (typeof v === "number") return numberAppears(text, v);
  if (typeof v === "string") return v.trim() === "" || text.includes(norm(v));
  return false;
}

/** Quotes may be trimmed with an ellipsis; each piece must appear in order. */
function quoteAppears(text: string, quote: string): boolean {
  const pieces = norm(quote)
    .replace(/^"|"$/g, "")
    .split(/\.\.\.|…/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 4);
  if (!pieces.length) return false;
  let at = 0;
  for (const p of pieces) {
    const i = text.indexOf(p, at);
    if (i < 0) return false;
    at = i + p.length;
  }
  return true;
}

export function groundSpec(spec: Spec, convs: Conversation[]): Grounding {
  const byId = new Map(convs.map((c) => [c.id, c]));
  const all = new Map<string, { user: string; assistant: string; both: string }>();
  const textOf = (id: string) => {
    let t = all.get(id);
    if (!t) {
      const c = byId.get(id);
      const user = norm(c?.messages.filter((m) => m.role === "user").map((m) => m.text).join("\n") ?? "");
      const assistant = norm(c?.messages.filter((m) => m.role === "assistant").map((m) => m.text).join("\n") ?? "");
      t = { user, assistant, both: `${user}\n${assistant}` };
      all.set(id, t);
    }
    return t;
  };
  const g: Grounding = { evidenceKept: 0, evidenceDropped: 0, examplesKept: 0, examplesDropped: 0, expectedDropped: 0, notes: [] };
  const short = (s: unknown) => JSON.stringify(s).slice(0, 60);

  const keepEvidence = <T extends { conversationId: string; quote: string }>(list: T[]) =>
    list.filter((e) => {
      // Rote's own summaries ("Most links you shared (12) go to …") are computed, not quoted.
      const synthetic = /^Most links you shared \(\d+\) go to /.test(e.quote);
      const ok = byId.has(e.conversationId) && (synthetic || quoteAppears(textOf(e.conversationId).both, e.quote));
      ok ? g.evidenceKept++ : (g.evidenceDropped++, g.notes.push(`quote ${short(e.quote)} is not in ${e.conversationId}`));
      return ok;
    });
  spec.params.forEach((p) => (p.evidence = keepEvidence(p.evidence)));
  spec.rules.forEach((r) => (r.evidence = keepEvidence(r.evidence)));

  spec.examples = spec.examples.filter((ex) => {
    if (!byId.has(ex.conversationId)) {
      g.examplesDropped++;
      g.notes.push(`past case cites ${ex.conversationId}, which is not one of the chats`);
      return false;
    }
    const t = textOf(ex.conversationId);
    const inputsReal = Object.values(ex.input).every((v) => valueAppears(t.user, v));
    if (!inputsReal) {
      g.examplesDropped++;
      g.notes.push(`past case in ${ex.conversationId}: inputs ${Object.entries(ex.input).filter(([, v]) => !valueAppears(t.user, v)).map(([k, v]) => `${k}=${short(v)}`).join(", ")} are not in what the person wrote`);
      return false;
    }
    for (const [k, v] of Object.entries(ex.expected)) {
      if (!valueAppears(t.assistant, v)) {
        delete ex.expected[k];
        g.expectedDropped++;
        g.notes.push(`past case in ${ex.conversationId}: expected ${k}=${short(v)} is not in the AI's answer, so it is not tested`);
      }
    }
    g.examplesKept++;
    return true;
  });
  return g;
}
