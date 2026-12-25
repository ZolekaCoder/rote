import type { Opportunity } from "../discovery/offline";
import type { Conversation } from "../discovery/parse";
import type { Spec, SpecIssue } from "../engine/spec";
import type { TestReport } from "../engine/testgen";

export type Stage = "found" | "specified" | "approved" | "compiled" | "tested";
export type OppView = Opportunity & { stage: Stage; approved: number; ruleCount: number; toolSlug: string | null; askedAt: string[] };
export interface ToolSummary { id: string; slug: string; name: string; summary: string; oppId: string; version: number; compiledAt: string; tests: { total: number; passed: number; failed: number; disagreements: number }; runs: number; apiRuns: number; lastRun: string | null }
export interface Run { id: string; slug: string; version: number; via: "app" | "api" | "cli" | "mcp" | "rest"; at: string; ms: number; input: any; output: any }
export interface AppState {
  claude: { state: "ready" | "no-key" | "rejected" | "unreachable"; detail: string };
  model: string;
  workspaceId: string;
  isDemo: boolean;
  workspace: { name: string; source: string; importedAt: string; engine: "claude" | "offline"; months: number } | null;
  conversationCount: number;
  opportunities: OppView[];
  tools: ToolSummary[];
  runs: Run[];
  ops: { name: string; doc: string; example: string }[];
}
export interface Draft { oppId: string; spec: Spec; engine: "claude" | "offline"; repairs: number; createdAt: string; updatedAt: string; issues: SpecIssue[] }
export interface ToolDetail extends ToolSummary { spec: Spec; report: TestReport; opsUsed: string[]; sourceHash: string; source: string; openapi: any; versions: { version: number; compiledAt: string; passed: number; total: number; failed: number; sourceHash: string }[]; recentRuns: Run[] }
export interface Job { id: string; status: "running" | "done" | "error"; steps: { label: string; state: "done" | "active" | "pending" }[]; result?: any; error?: string; note?: string; elapsed: number }

export class ApiError extends Error {
  constructor(message: string, public status: number, public body: any) {
    super(message);
  }
}

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    // Writes are always JSON: the server refuses other content types so other sites can't post here.
    const write = method !== "GET";
    res = await fetch(url, { method, headers: write ? { "content-type": "application/json" } : undefined, body: write ? JSON.stringify(body ?? {}) : undefined });
  } catch {
    throw new ApiError("Rote's server isn't responding. Is it running?", 0, null);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error ?? `Request failed (${res.status})`, res.status, data);
  return data as T;
}

export const api = {
  state: () => req<AppState>("GET", "/api/state"),
  importSample: (engine: string) => req<{ jobId: string }>("POST", "/api/import", { kind: "sample", engine }),
  importText: (text: string, name: string, engine: string) => req<{ jobId: string }>("POST", "/api/import", { text, name, engine }),
  job: (id: string) => req<Job>("GET", `/api/jobs/${id}`),
  conversation: (id: string) => req<Conversation>("GET", `/api/conversations/${id}`),
  draft: (oppId: string, engine: string) => req<{ jobId: string }>("POST", `/api/opportunities/${oppId}/draft`, { engine }),
  getDraft: (oppId: string) => req<Draft>("GET", `/api/drafts/${oppId}`),
  saveDraft: (oppId: string, spec: Spec) => req<Draft>("PUT", `/api/drafts/${oppId}`, { spec }),
  compile: (oppId: string) => req<{ slug: string; version: number; report: { total: number; passed: number; failed: number } }>("POST", `/api/opportunities/${oppId}/compile`),
  tool: (slug: string) => req<ToolDetail>("GET", `/api/tools/${slug}`),
  run: (slug: string, input: unknown) => req<Run>("POST", `/api/tools/${slug}/run`, { input }),
  preview: (slug: string, input: unknown) => req<Run>("POST", `/api/tools/${slug}/run`, { input, preview: true }),
  reset: () => req<{ ok: true }>("POST", "/api/reset"),
  workspaces: () => req<{ active: string; list: { id: string; name: string | null; tools: number }[] }>("GET", "/api/workspaces"),
  setWorkspace: (id: string) => req<{ active: string }>("POST", "/api/workspaces/active", { id }),
  library: () => req<LibraryView>("GET", "/api/library"),
  libraryAdd: (slug: string, name?: string) => req<LibraryView>("POST", "/api/library", { slug, name }),
  libraryRemove: (name: string) => req<LibraryView>("POST", "/api/library/remove", { name }),
  rotateToken: () => req<LibraryView>("POST", "/api/library/token"),
};
export interface LibraryView { tools: { name: string; workspace: string; slug: string; title: string; version: number; addedAt: string }[]; mcpUrl: string; restUrl: string; token: string }

export async function waitJob(id: string, onUpdate: (j: Job) => void): Promise<Job> {
  for (;;) {
    const j = await api.job(id);
    onUpdate(j);
    if (j.status !== "running") return j;
    await new Promise((r) => setTimeout(r, 400));
  }
}

const dateFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const dateTimeFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const fmtDate = (iso: string | null) => (iso ? dateFmt.format(new Date(iso)) : "—");
export const fmtDateTime = (iso: string | null) => (iso ? dateTimeFmt.format(new Date(iso)) : "—");
export function ago(iso: string | null, now = Date.now()) {
  if (!iso) return "—";
  const d = Math.round((now - Date.parse(iso)) / 86400000);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  return `${Math.round(d / 30)} months ago`;
}
