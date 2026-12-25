/**
 * Rote's home folder: separate workspaces, one of them active.
 *
 *   $ROTE_HOME (default ~/.rote)
 *     config.json                 { "active": "mine" }
 *     workspaces/mine/            your own chats and tools
 *     workspaces/example/         the synthetic Kettle & Crumb demo, never mixed with yours
 *
 * The app, the CLI and the skill all open the same home, so a tool made in one is
 * usable from the others.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { RoteError, Workspace } from "./workspace";

export const WORKSPACE_IDS = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const DEMO = "example";
export const DEFAULT = "mine";

export function homeDir() {
  return resolve(process.env.ROTE_HOME ?? process.env.ROTE_DATA_DIR ?? join(homedir(), ".rote"));
}

export class Home {
  private open = new Map<string, Workspace>();
  constructor(public readonly dir = homeDir()) {
    mkdirSync(join(dir, "workspaces"), { recursive: true });
    this.migrateLegacy();
  }

  /** Earlier versions kept one store.json and generated/ at the top level. */
  private migrateLegacy() {
    const old = join(this.dir, "store.json");
    if (!existsSync(old)) return;
    let id = DEFAULT;
    try { if (JSON.parse(readFileSync(old, "utf8")).workspace?.source === "sample") id = DEMO; } catch {}
    const to = join(this.dir, "workspaces", id);
    if (existsSync(join(to, "store.json"))) return;
    mkdirSync(to, { recursive: true });
    renameSync(old, join(to, "store.json"));
    if (existsSync(join(this.dir, "generated"))) renameSync(join(this.dir, "generated"), join(to, "generated"));
  }

  private get configFile() { return join(this.dir, "config.json"); }
  private config(): { active: string } {
    try { return { active: DEFAULT, ...JSON.parse(readFileSync(this.configFile, "utf8")) }; } catch { return { active: DEFAULT }; }
  }

  get activeId() {
    const a = this.config().active;
    return WORKSPACE_IDS.test(a) ? a : DEFAULT;
  }
  setActive(id: string) {
    this.workspace(id);
    writeFileSync(this.configFile, JSON.stringify({ ...this.config(), active: id }, null, 2));
  }

  list() {
    const ids = new Set([DEFAULT, ...readdirSync(join(this.dir, "workspaces")).filter((d) => WORKSPACE_IDS.test(d))]);
    return [...ids];
  }

  workspace(id = this.activeId) {
    if (!WORKSPACE_IDS.test(id)) throw new RoteError(`Workspace names are lowercase letters, digits and dashes (got "${id.slice(0, 40)}")`);
    let ws = this.open.get(id);
    if (!ws) {
      ws = new Workspace(join(this.dir, "workspaces", id), id);
      this.open.set(id, ws);
    } else ws.refresh();
    return ws;
  }
}
