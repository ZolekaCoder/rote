import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";

export interface ToolModule {
  run: (input: unknown) => any;
  meta: { name: string; slug: string; version: number; summary: string };
}

const loaded = new Map<string, ToolModule>();

/** Load generated source as a real ES module from disk (the same file that is exported). */
export async function loadModule(source: string, file?: string): Promise<ToolModule> {
  const hash = createHash("sha256").update(source).digest("hex").slice(0, 16);
  const hit = loaded.get(hash);
  if (hit) return hit;
  const path = file ?? join(tmpdir(), "rote-modules", `${hash}.mjs`);
  mkdirSync(join(path, ".."), { recursive: true });
  // Only write when the content differs, so loading a tool never looks like a code change to file watchers.
  if (!existsSync(path) || readFileSync(path, "utf8") !== source) writeFileSync(path, source);
  const mod = (await import(pathToFileURL(path).href + `?h=${hash}`)) as ToolModule;
  loaded.set(hash, mod);
  return mod;
}
