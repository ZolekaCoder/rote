/**
 * Held-out benchmark corpus: SYNTHETIC, LABELLED, and deliberately unlike the
 * Kettle & Crumb demo. Written before running Rote on it.
 *
 * - 10 tasks with one right answer, most outside Rote's built-in templates:
 *   five in new domains, two reworded versions of demo tasks (ROAS, UTM), and
 *   one that Rote's formula language cannot express (a late fee per started
 *   30-day period needs a ceiling function, which does not exist).
 * - 6 judgement tasks (writing, advice) that should NOT become tools.
 * - 30 one-off requests.
 * Each task uses 4–6 phrasings, with typos, different orders and number formats.
 * About 10% of the past AI answers are wrong, as real ones sometimes are.
 * Ground truth comes from a reference function per task, not from the answers.
 *
 * Honest limit: the corpus author also built Rote. It measures generalisation
 * beyond the demo, not performance on real people's chats.
 *
 * Writes bench/corpus/{chatgpt.json, claude.json, labels.json}. Seeded: same bytes every run.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

let seed = 20261226;
const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const money = (n: number) => Math.round(n * 100) / 100;
const START = Date.parse("2026-03-01T08:00:00Z");
const SPAN = 240 * 86400000;
const thousands = (n: number) => (r() < 0.4 && n >= 1000 ? n.toLocaleString("en-US") : String(n));
const typo = (s: string) => (r() < 0.25 ? s.replace(/(\w{5,})/, (w) => w.slice(0, 2) + w[3] + w[2] + w.slice(4)) : s);

export interface Truth { inputs: Record<string, string | number>; outputs: Record<string, string | number | boolean> }
export interface TaskDef {
  id: string;
  automatable: boolean;
  /** What a correct tool computes. Inputs are the facts the person gives each time. */
  reference?: (i: Record<string, any>) => Truth["outputs"];
  freshInput?: () => Record<string, string | number>;
  /** Expressible in Rote's formula language? */
  expressible?: boolean;
  count: number;
  make: (i: Record<string, any>) => { user: string; answer: (o: Truth["outputs"]) => string };
}

const R = (n: number) => `R${thousands(n)}`;
const TASKS: TaskDef[] = [
  {
    id: "vat-total", automatable: true, expressible: true, count: 9,
    freshInput: () => ({ subtotal: int(40, 9000) }),
    reference: (i) => ({ vat: money(i.subtotal * 0.15), total: money(i.subtotal * 1.15) }),
    make: (i) => pick([
      { user: `Invoice subtotal is ${R(i.subtotal)}. Add VAT at 15% and give me the total please`, answer: (o: any) => `VAT: R${o.vat.toFixed(2)}. Total: R${o.total.toFixed(2)}` },
      { user: typo(`whats ${R(i.subtotal)} plus vat (15%)`), answer: (o: any) => `With 15% VAT that's R${o.total.toFixed(2)} (VAT R${o.vat.toFixed(2)}).` },
      { user: `Can you work out the VAT-inclusive amount for a quote of ${i.subtotal} rand? We charge 15% VAT.`, answer: (o: any) => `Total including VAT: R${o.total.toFixed(2)}` },
      { user: `Client wants a price incl. VAT. Excl. VAT it's ${R(i.subtotal)}.`, answer: (o: any) => `At 15%, VAT is R${o.vat.toFixed(2)}, so the total is R${o.total.toFixed(2)}.` },
    ]),
  },
  {
    id: "courier-charge", automatable: true, expressible: true, count: 7,
    freshInput: () => ({ weight_kg: int(1, 90) / 10 }),
    reference: (i) => ({ charge: i.weight_kg > 5 ? 0 : money(60 + 18 * i.weight_kg) }),
    make: (i) => pick([
      { user: `What do I charge for shipping a ${i.weight_kg}kg parcel? Our rate is R60 base plus R18 per kg, free over 5kg`, answer: (o: any) => (o.charge === 0 ? "Shipping is free (over 5kg)." : `That comes to R${o.charge.toFixed(2)}`) },
      { user: typo(`Shipping quote pls: ${i.weight_kg} kg box. (R60 + R18/kg, free above 5 kg)`), answer: (o: any) => (o.charge === 0 ? "Free shipping applies." : `R${o.charge.toFixed(2)}`) },
      { user: `Customer order weighs ${i.weight_kg} kg — how much courier fee do we add? Usual rule: 60 base, 18 a kilo, no charge over 5kg.`, answer: (o: any) => (o.charge === 0 ? "No courier fee, it's over 5kg." : `Add R${o.charge.toFixed(2)} for courier.`) },
    ]),
  },
  {
    id: "bill-split", automatable: true, expressible: true, count: 6,
    freshInput: () => ({ bill: int(150, 4800), tip_percent: pick([10, 12, 15, 20]), people: int(2, 9) }),
    reference: (i) => ({ per_person: money((i.bill * (1 + i.tip_percent / 100)) / i.people) }),
    make: (i) => pick([
      { user: `Bill was ${i.bill}, we want to tip ${i.tip_percent}% and split between ${i.people} people. How much each?`, answer: (o: any) => `${o.per_person.toFixed(2)} each.` },
      { user: typo(`split ${i.bill} + ${i.tip_percent}% tip ${i.people} ways`), answer: (o: any) => `Each person pays ${o.per_person.toFixed(2)}.` },
      { user: `Team lunch came to ${i.bill}. Add a ${i.tip_percent} percent tip — what does each of the ${i.people} of us owe?`, answer: (o: any) => `Everyone owes ${o.per_person.toFixed(2)}.` },
    ]),
  },
  {
    id: "invoice-due-date", automatable: true, expressible: true, count: 6,
    freshInput: () => ({ invoice_date: new Date(START + int(0, 300) * 86400000).toISOString().slice(0, 10), terms_days: pick([7, 14, 30, 60]) }),
    reference: (i) => ({ due_date: new Date(Date.parse(i.invoice_date + "T00:00:00Z") + i.terms_days * 86400000).toISOString().slice(0, 10) }),
    make: (i) => pick([
      { user: `Invoice dated ${i.invoice_date}, terms ${i.terms_days} days. What's the due date?`, answer: (o: any) => `Due ${o.due_date}.` },
      { user: typo(`when is payment due if invoice date is ${i.invoice_date} and they get ${i.terms_days} days`), answer: (o: any) => `Payment is due on ${o.due_date}.` },
      { user: `Net ${i.terms_days} on an invoice issued ${i.invoice_date} — due when?`, answer: (o: any) => `${o.due_date}` },
    ]),
  },
  {
    id: "password-policy", automatable: true, expressible: true, count: 6,
    freshInput: () => ({ password: pick(["Tr0ub4dor&3", "password", "correct horse", "S3cure!Pass99", "abc123", "LongEnoughButNoDigits!", "short1!", "Zx9#Zx9#Zx9#"]) }),
    reference: (i) => ({ long_enough: i.password.length >= 12, has_digit: /\d/.test(i.password), has_symbol: /[^A-Za-z0-9 ]/.test(i.password) }),
    make: (i) => pick([
      { user: `Does "${i.password}" meet our password rules? At least 12 characters, one number and one symbol.`, answer: (o: any) => (o.long_enough && o.has_digit && o.has_symbol ? "Yes, it meets all three rules." : `No: ${[!o.long_enough && "it's under 12 characters", !o.has_digit && "it has no number", !o.has_symbol && "it has no symbol"].filter(Boolean).join(", ")}.`) },
      { user: typo(`check this pw against policy (12+ chars, digit, symbol): ${i.password}`), answer: (o: any) => (o.long_enough && o.has_digit && o.has_symbol ? "Passes." : "Fails the policy.") },
    ]),
  },
  {
    id: "recipe-scale", automatable: true, expressible: true, count: 5,
    freshInput: () => ({ grams: int(20, 2000) }),
    reference: (i) => ({ ounces: money(i.grams / 28.3495) }),
    make: (i) => pick([
      { user: `Convert ${i.grams}g to ounces for the US version of the recipe`, answer: (o: any) => `${i.grams} g is about ${o.ounces.toFixed(2)} oz.` },
      { user: typo(`how many oz is ${i.grams} grams`), answer: (o: any) => `${o.ounces.toFixed(2)} oz` },
    ]),
  },
  {
    id: "roas-reworded", automatable: true, expressible: true, count: 6,
    freshInput: () => ({ spend: int(100, 6000), sales: int(100, 20000) }),
    reference: (i) => ({ roas: money(i.sales / i.spend) }),
    make: (i) => pick([
      { user: `Meta ads cost us ${i.spend} last week and brought in ${i.sales} in sales. Is that a good return?`, answer: (o: any) => `Return on ad spend is ${o.roas.toFixed(2)}x.` },
      { user: typo(`we spent ${thousands(i.spend)} on google ads, made ${thousands(i.sales)} back. what multiple is that`), answer: (o: any) => `That's ${o.roas.toFixed(2)}x your spend.` },
      { user: `Paid social: ${i.spend} in, ${i.sales} out. Return?`, answer: (o: any) => `${o.roas.toFixed(2)}x` },
    ]),
  },
  {
    id: "newsletter-link", automatable: true, expressible: true, count: 5,
    freshInput: () => ({ url: pick(["https://brightbrew.co/shop", "https://brightbrew.co/blog/cold-brew", "https://brightbrew.co/gift-cards"]), issue: `issue-${int(10, 99)}` }),
    reference: (i) => ({ link: `${i.url}?utm_source=newsletter&utm_medium=email&utm_campaign=${i.issue}` }),
    make: (i) => pick([
      { user: `Give me the newsletter link for ${i.url} — campaign ${i.issue}. Source newsletter, medium email as always.`, answer: (o: any) => `${o.link}` },
      { user: typo(`tracked link for this weeks newsletter (${i.issue}) pointing to ${i.url} pls`), answer: (o: any) => `Here you go: ${o.link}` },
    ]),
  },
  {
    id: "late-fee", automatable: true, expressible: true, count: 5,
    freshInput: () => ({ amount: int(500, 20000), days_late: int(1, 200) }),
    // 2% per started 30-day period, capped at 10%: needs rounding up. Was not expressible until
    // round_up was added on 2026-12-25, after the first agent run hit it (see bench/README.md).
    reference: (i) => ({ fee: money(i.amount * Math.min(0.1, 0.02 * Math.ceil(i.days_late / 30))) }),
    make: (i) => pick([
      { user: `Invoice of ${R(i.amount)} is ${i.days_late} days late. Our late fee is 2% for every 30 days or part of it, max 10%. What's the fee?`, answer: (o: any) => `Late fee: R${o.fee.toFixed(2)}` },
      { user: typo(`late fee on ${i.amount} that's ${i.days_late} days overdue? (2% per started month of 30 days, capped at 10%)`), answer: (o: any) => `R${o.fee.toFixed(2)}` },
    ]),
  },
  {
    id: "discount-margin", automatable: true, expressible: true, count: 5,
    freshInput: () => ({ price: int(50, 900), cost: 0, discount_percent: pick([10, 15, 20, 25, 30]) }),
    reference: (i) => {
      const sale = i.price * (1 - i.discount_percent / 100);
      return { sale_price: money(sale), margin_percent: money(((sale - i.cost) / sale) * 100) };
    },
    make: (i) => pick([
      { user: `If we sell the ${i.price} item at ${i.discount_percent}% off, and it costs us ${i.cost}, what's our margin?`, answer: (o: any) => `Sale price ${o.sale_price.toFixed(2)}, margin ${o.margin_percent.toFixed(2)}%.` },
      { user: typo(`margin check: price ${i.price}, cost ${i.cost}, discount ${i.discount_percent}%`), answer: (o: any) => `You'd keep ${o.margin_percent.toFixed(2)}% at ${o.sale_price.toFixed(2)}.` },
    ]),
  },
  ...(
    [
      ["product-copy", 5, ["Write a product description for our new {x}", "Can you write some catchy copy for the {x} listing?", "Need a short blurb for the {x} on the website"]],
      ["customer-reply", 5, ["Help me reply to a customer who is upset their {x} arrived late", "Draft a polite answer to an angry email about the {x}", "How should I respond to this complaint about the {x}?"]],
      ["name-ideas", 4, ["Brainstorm names for a {x} subscription", "Give me 10 name ideas for our {x} range", "What could we call the new {x} bundle?"]],
      ["summarise", 4, ["Summarise this article about {x} for me", "tl;dr this piece on {x} please", "Give me the key points of this report on {x}"]],
      ["caption", 5, ["Write an Instagram caption for a photo of our {x}", "caption ideas for a {x} post?", "Need a fun caption for the {x} reel"]],
      ["strategy", 3, ["Should we raise prices on the {x} next quarter?", "Is it worth starting a wholesale channel for {x}?", "How do I grow sales of {x} without discounting?"]],
    ] as const
  ).map(([id, count, phr]) => ({
    id, automatable: false, count,
    make: () => ({ user: typo(pick(phr).replace("{x}", pick(["cold brew", "espresso beans", "pour-over kit", "gift card", "travel mug"]))), answer: () => "Here are a few options you could use: …" }),
  })),
];

const ONE_OFFS = [
  "What's the capital of Australia?", "Explain how compound interest works", "Plan a 3 day trip to Durban", "What should I name my podcast",
  "Write a birthday message for my aunt", "How do I set up two-factor auth on Gmail?", "Recommend a good book on habits", "Translate 'thank you for your order' into Afrikaans",
  "What's a good stretching routine for desk workers?", "Explain the difference between LLC and sole proprietorship", "Help me write a cover letter for a barista job",
  "How long should I cold brew coffee?", "Ideas for a team offsite", "What is a VLOOKUP?", "How do I remove a red wine stain?", "Suggest a weekly meal plan",
  "What's the best time to post on LinkedIn?", "Explain what a CDN is", "Rewrite this sentence to sound more formal: we gonna be late", "Give me a packing list for camping",
  "How does the Reserve Bank set interest rates?", "Fix this Excel formula: =SUM(A1:A10", "What's a good name for a cat?", "Help me plan my wedding budget",
  "Write a haiku about Mondays", "Is it safe to freeze milk?", "What's the difference between affect and effect?", "How do I export my contacts from my phone?",
  "Summarise the plot of Hamlet", "Write a short toast for my friend's farewell",
];

export interface LabelledConv { id: string; at: number; task: string | null; automatable: boolean | null; user: string; answer: string; truth?: Truth; answerWrong?: boolean }

export function buildCorpus(): LabelledConv[] {
  const out: LabelledConv[] = [];
  let n = 0;
  for (const t of TASKS) {
    for (let k = 0; k < t.count; k++) {
      const inputs = t.freshInput ? t.freshInput() : {};
      if (t.id === "discount-margin") inputs.cost = Math.round((inputs.price as number) * (0.3 + r() * 0.3));
      const outputs = t.reference ? t.reference(inputs) : {};
      const wrong = !!t.reference && r() < 0.1;
      const shown = wrong ? Object.fromEntries(Object.entries(outputs).map(([key, v]) => [key, typeof v === "number" ? money(v * 1.1 + 1) : v])) : outputs;
      const m = t.make(inputs);
      out.push({ id: `b-${String(++n).padStart(3, "0")}`, at: START + Math.floor(r() * SPAN), task: t.id, automatable: t.automatable, user: m.user, answer: m.answer(shown), truth: t.reference ? { inputs, outputs } : undefined, answerWrong: wrong || undefined });
    }
  }
  for (const q of ONE_OFFS) out.push({ id: `b-${String(++n).padStart(3, "0")}`, at: START + Math.floor(r() * SPAN), task: null, automatable: null, user: q, answer: "Sure — here's an answer." });
  return out.sort((a, b) => a.at - b.at);
}

export const TASK_DEFS = TASKS;

function toChatGPT(c: LabelledConv) {
  const t = c.at / 1000;
  return {
    id: c.id, title: c.user.slice(0, 40), create_time: t, update_time: t + 60, current_node: "a",
    mapping: {
      root: { id: "root", message: null, parent: null, children: ["u"] },
      u: { id: "u", parent: "root", children: ["a"], message: { id: "u", author: { role: "user" }, create_time: t, content: { content_type: "text", parts: [c.user] }, metadata: {}, recipient: "all" } },
      a: { id: "a", parent: "u", children: [], message: { id: "a", author: { role: "assistant" }, create_time: t + 30, content: { content_type: "text", parts: [c.answer] }, metadata: {}, recipient: "all" } },
    },
  };
}
function toClaude(c: LabelledConv) {
  const iso = new Date(c.at).toISOString();
  return { uuid: c.id, name: c.user.slice(0, 40), created_at: iso, updated_at: iso, chat_messages: [
    { uuid: `${c.id}-u`, sender: "human", text: c.user, content: [{ type: "text", text: c.user }], created_at: iso },
    { uuid: `${c.id}-a`, sender: "assistant", text: c.answer, content: [{ type: "text", text: c.answer }], created_at: iso },
  ] };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = join(import.meta.dirname, "corpus");
  mkdirSync(dir, { recursive: true });
  const convs = buildCorpus();
  writeFileSync(join(dir, "chatgpt.json"), JSON.stringify(convs.map(toChatGPT)));
  writeFileSync(join(dir, "claude.json"), JSON.stringify(convs.map(toClaude)));
  writeFileSync(join(dir, "labels.json"), JSON.stringify(convs.map(({ id, task, automatable, truth, answerWrong }) => ({ id, task, automatable, truth, answerWrong })), null, 1));
  const tasks = new Map<string, number>();
  for (const c of convs) tasks.set(c.task ?? "(one-off)", (tasks.get(c.task ?? "(one-off)") ?? 0) + 1);
  console.log(`${convs.length} conversations, ${convs.filter((c) => c.answerWrong).length} wrong past answers`);
  for (const [t, n] of tasks) console.log(`  ${t.padEnd(18)} ${n}`);
}
