/** Import parsers: ChatGPT export, Claude.ai export, pasted transcripts. */
export interface Message {
  role: "user" | "assistant";
  text: string;
  at: string | null;
}
export interface Conversation {
  id: string;
  title: string;
  createdAt: string | null;
  messages: Message[];
  source: "chatgpt" | "claude" | "paste";
}

export class ImportError extends Error {}

const isoFromEpoch = (t: unknown) => (typeof t === "number" && Number.isFinite(t) ? new Date(t * 1000).toISOString() : null);
const isoFromString = (t: unknown) => (typeof t === "string" && !Number.isNaN(Date.parse(t)) ? new Date(t).toISOString() : null);

function textFromParts(parts: unknown): string {
  if (!Array.isArray(parts)) return "";
  return parts.map((p) => (typeof p === "string" ? p : p && typeof p === "object" && typeof (p as any).text === "string" ? (p as any).text : "")).filter(Boolean).join("\n");
}

function parseChatGPT(data: any[]): Conversation[] {
  return data.map((c, i) => {
    const mapping = c.mapping ?? {};
    // follow the active branch from current_node back to the root
    const chain: any[] = [];
    let node = c.current_node ? mapping[c.current_node] : null;
    if (!node) {
      node = Object.values(mapping).find((n: any) => n && (!n.children || n.children.length === 0));
    }
    const seen = new Set<string>();
    while (node && !seen.has(node.id)) {
      seen.add(node.id);
      chain.push(node);
      node = node.parent ? mapping[node.parent] : null;
    }
    chain.reverse();
    const messages: Message[] = [];
    for (const n of chain) {
      const m = n.message;
      const role = m?.author?.role;
      if (role !== "user" && role !== "assistant") continue;
      // Real exports carry hidden messages: custom instructions ("user_editable_context") sit in every
      // chat as a user turn, and tool/browsing output appears as assistant turns. Skip anything hidden
      // or not plain conversation, or every chat would look alike.
      const ct = m?.content?.content_type;
      if (m?.metadata?.is_visually_hidden_from_conversation || m?.metadata?.is_user_system_message) continue;
      if (ct && !["text", "multimodal_text"].includes(ct)) continue;
      if (m?.recipient && m.recipient !== "all") continue;
      const text = textFromParts(m?.content?.parts) || (typeof m?.content?.text === "string" ? m.content.text : "");
      if (!text.trim()) continue;
      messages.push({ role, text, at: isoFromEpoch(m.create_time) });
    }
    return { id: String(c.id ?? c.conversation_id ?? `chatgpt-${i + 1}`), title: String(c.title ?? "Untitled"), createdAt: isoFromEpoch(c.create_time), messages, source: "chatgpt" as const };
  });
}

function parseClaude(data: any[]): Conversation[] {
  return data.map((c, i) => {
    const msgs: any[] = c.chat_messages ?? [];
    const messages: Message[] = [];
    for (const m of msgs) {
      const role = m.sender === "human" ? "user" : m.sender === "assistant" ? "assistant" : null;
      if (!role) continue;
      // Claude exports: content is a list of blocks; only "text" blocks are conversation (not tool_use / tool_result).
      const blocks = Array.isArray(m.content) ? m.content.filter((b: any) => b && (b.type === undefined || b.type === "text")) : null;
      const text = (blocks && blocks.length ? textFromParts(blocks) : typeof m.text === "string" ? m.text : "").trim();
      if (!text) continue;
      messages.push({ role, text, at: isoFromString(m.created_at) });
    }
    return { id: String(c.uuid ?? `claude-${i + 1}`), title: String(c.name || "Untitled"), createdAt: isoFromString(c.created_at), messages, source: "claude" as const };
  });
}

const SPEAKER = /^\s*(?:\*\*)?(you said|you|user|me|human|q|chatgpt said|chatgpt|assistant|claude|ai|a)(?:\*\*)?\s*[:：]\s*/i;

/** Pasted transcripts. Conversations are separated by a line of three or more dashes or "===". */
export function parsePaste(text: string): Conversation[] {
  const chunks = text.split(/\n\s*(?:-{3,}|={3,})\s*\n/).map((c) => c.trim()).filter(Boolean);
  const out: Conversation[] = [];
  chunks.forEach((chunk, ci) => {
    const messages: Message[] = [];
    let cur: Message | null = null;
    for (const line of chunk.split(/\r?\n/)) {
      const m = line.match(SPEAKER);
      if (m) {
        if (cur && cur.text.trim()) messages.push(cur);
        const who = m[1].toLowerCase();
        const role = ["you said", "you", "user", "me", "human", "q"].includes(who) ? "user" : "assistant";
        cur = { role, text: line.slice(m[0].length), at: null };
      } else if (cur) {
        cur.text += "\n" + line;
      } else {
        cur = { role: "user", text: line, at: null };
      }
    }
    if (cur && cur.text.trim()) messages.push(cur);
    messages.forEach((m) => (m.text = m.text.trim()));
    if (messages.length) {
      const first = messages.find((m) => m.role === "user")?.text ?? messages[0].text;
      out.push({ id: `paste-${ci + 1}`, title: first.slice(0, 60), createdAt: null, messages, source: "paste" });
    }
  });
  return out;
}

export function parseImport(raw: string): Conversation[] {
  const trimmed = raw.trim();
  if (!trimmed) throw new ImportError("The file is empty.");
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    let data: any;
    try {
      data = JSON.parse(trimmed);
    } catch {
      throw new ImportError("This looks like JSON but could not be read. Is the file complete? Exports must be the conversations.json from the zip.");
    }
    if (!Array.isArray(data)) data = data.conversations ?? [data];
    if (!Array.isArray(data) || data.length === 0) throw new ImportError("No conversations found in this file.");
    const first = data[0] ?? {};
    let convs: Conversation[];
    if ("mapping" in first) convs = parseChatGPT(data);
    else if ("chat_messages" in first) convs = parseClaude(data);
    else throw new ImportError("Unrecognised JSON. Rote reads conversations.json from a ChatGPT export (Settings → Data controls → Export) or a Claude export (Settings → Privacy → Export data).");
    const nonEmpty = convs.filter((c) => c.messages.some((m) => m.role === "user"));
    if (!nonEmpty.length) throw new ImportError("The export contains conversations, but none with messages from you.");
    return nonEmpty;
  }
  const pasted = parsePaste(trimmed);
  if (!pasted.length) throw new ImportError("Couldn't find any messages. Paste a chat with lines starting \"You:\" and \"ChatGPT:\" (or \"User:\" / \"Assistant:\").");
  return pasted;
}
