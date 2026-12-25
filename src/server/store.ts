import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Opportunity } from "../discovery/offline";
import type { Conversation } from "../discovery/parse";
import type { Spec } from "../engine/spec";
import type { TestReport } from "../engine/testgen";

export const DATA_DIR = process.env.ROTE_DATA_DIR ?? join(process.cwd(), "data");
const FILE = join(DATA_DIR, "store.json");

export interface Draft {
  oppId: string;
  spec: Spec;
  engine: "claude" | "offline";
  repairs: number;
  createdAt: string;
  updatedAt: string;
}

export interface ToolVersion {
  version: number;
  spec: Spec;
  compiledAt: string;
  sourceHash: string;
  opsUsed: string[];
  report: TestReport;
  dir: string;
}

export interface Tool {
  id: string;
  slug: string;
  oppId: string;
  name: string;
  summary: string;
  current: number;
  versions: ToolVersion[];
}

export interface Run {
  id: string;
  slug: string;
  version: number;
  via: "app" | "api";
  at: string;
  ms: number;
  input: unknown;
  output: any;
}

export interface State {
  workspace: { name: string; source: "sample" | "upload" | "paste"; importedAt: string; engine: "claude" | "offline"; months: number } | null;
  conversations: Conversation[];
  opportunities: Opportunity[];
  drafts: Record<string, Draft>;
  tools: Tool[];
  runs: Run[];
  serials: { run: number; tool: number };
}

const empty = (): State => ({ workspace: null, conversations: [], opportunities: [], drafts: {}, tools: [], runs: [], serials: { run: 1200, tool: 0 } });

export let state: State = empty();

export function load() {
  mkdirSync(DATA_DIR, { recursive: true });
  if (existsSync(FILE)) {
    try {
      state = { ...empty(), ...JSON.parse(readFileSync(FILE, "utf8")) };
    } catch {
      state = empty();
    }
  }
}

let timer: NodeJS.Timeout | null = null;
export function save() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    const tmp = FILE + ".tmp";
    writeFileSync(tmp, JSON.stringify(state));
    renameSync(tmp, FILE);
  }, 50);
}

export function reset() {
  state = empty();
  save();
}
