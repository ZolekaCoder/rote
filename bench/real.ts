/**
 * Statistics for YOUR real export, kept on this machine.
 *
 *   npx tsx bench/real.ts ~/Downloads/conversations.json
 *
 * There are no labels for a real export, so this cannot score accuracy. It measures what can be
 * measured without reading your chats for you: did the parser read everything, how long discovery
 * takes, and how many repeated jobs it proposes. Output is counts only (no titles, no text) and
 * goes to bench/private/, which git ignores. Use it to compare against the synthetic benchmark,
 * then look through `rote suggest` yourself to judge whether the groups are right.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { discoverOffline } from "../src/discovery/offline";
import { parseImport } from "../src/discovery/parse";

const path = process.argv[2];
if (!path) {
  console.error("Usage: npx tsx bench/real.ts <conversations.json>");
  process.exit(1);
}
const raw = readFileSync(path, "utf8");
let t0 = performance.now();
const convs = parseImport(raw);
const parseMs = performance.now() - t0;

// What the raw file holds, to compare with what the parser kept.
let rawConversations: number | null = null;
try {
  const data = JSON.parse(raw);
  rawConversations = Array.isArray(data) ? data.length : null;
} catch {}
const msgs = convs.flatMap((c) => c.messages);
const empty = convs.filter((c) => !c.messages.some((m) => m.role === "user")).length;
const dates = convs.map((c) => c.createdAt).filter(Boolean).sort() as string[];

t0 = performance.now();
const opps = discoverOffline(convs);
const discoverMs = performance.now() - t0;

const result = {
  file: { bytes: statSync(path).size, rawConversations },
  parse: {
    ms: Math.round(parseMs),
    conversations: convs.length,
    sources: Object.fromEntries(["chatgpt", "claude", "paste"].map((s) => [s, convs.filter((c) => c.source === s).length])),
    messages: msgs.length,
    userMessages: msgs.filter((m) => m.role === "user").length,
    conversationsWithNoUserText: empty,
    from: dates[0]?.slice(0, 10) ?? null,
    to: dates.at(-1)?.slice(0, 10) ?? null,
  },
  offlineDiscovery: {
    ms: Math.round(discoverMs),
    groups: opps.length,
    automatable: opps.filter((o) => o.automatable === true).length,
    keepAI: opps.filter((o) => o.automatable === false).length,
    undecided: opps.filter((o) => o.automatable === null).length,
    chatsInAGroup: new Set(opps.flatMap((o) => o.conversationIds)).size,
    groupSizes: opps.map((o) => o.count).sort((a, b) => b - a),
  },
};
const dir = join(import.meta.dirname, "private");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "real.json"), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
console.log(`\nCounts only. Saved to bench/private/real.json (git ignores it). Judge the groups yourself with: rote import <file> && rote suggest`);
