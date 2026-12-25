/**
 * Generates the bundled SYNTHETIC sample history: a ChatGPT-format
 * conversations.json for "Kettle & Crumb", a fictional sourdough-kit brand.
 * Deterministic (seeded). Some past AI answers are deliberately wrong, as real
 * ones sometimes are, so the generated tests have something to catch.
 */
import { mkdirSync, writeFileSync } from "node:fs";

let s = 7;
const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));

type Turn = [role: "user" | "assistant", text: string];
const convs: { title: string; at: number; turns: Turn[] }[] = [];
const START = Date.parse("2026-06-02T09:00:00Z");
const END = Date.parse("2026-12-23T17:00:00Z");
const when = () => START + Math.floor(r() * (END - START));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => iso(Date.parse(d + "T00:00:00Z") + n * 86400000);
const fmt = (n: number) => n.toLocaleString("en-US");

// ---------- promo checks (23) ----------
const headlines = [
  "Spring drop: 35% off every sourdough kit",
  "Your starter misses you. 20% off this weekend only",
  "Bake more, spend less: 30% off proofing baskets",
  "Mother's Day bundle — 25% off the gift box",
  "The guaranteed best loaf of your life, 45% off",
  "Back in stock: rye starter + 15% off",
  "Holiday baking sale: 40% off everything in the shop, all week long",
  "Free shipping + 10% off your first kit",
  "Flash sale 50% off banneton baskets",
  "New: whole wheat starter, 20% off launch week",
];
const rulesSaid = [
  "Reminder of our rules: we never go above 40% off, campaigns max 21 days, email subject lines under 60 characters and TikTok/IG headlines under 40 characters. Links must be https on kettleandcrumb.com.",
  "Rules as always — never more than 40% off, no campaign longer than 21 days, email headline 60 char max, tiktok 40 char max, link has to be our own domain on https.",
  "Same checks as usual please (40% cap, 21-day max, 60 chars email / 40 chars social, our domain only).",
];
for (let i = 0; i < 23; i++) {
  const h = pick(headlines);
  const disc = Number(h.match(/(\d+)%/)?.[1] ?? 20);
  const start = iso(when());
  const days = pick([7, 10, 14, 14, 21, 28, 30]);
  const ch = pick(["email", "email", "instagram", "tiktok", "site"]);
  const url = pick(["https://kettleandcrumb.com/collections/spring", "https://kettleandcrumb.com/products/sourdough-kit", "http://kettleandcrumb.com/sale", "https://kettle-crumb.myshopify.com/sale", "https://kettleandcrumb.com/pages/gift-box"]);
  const problems: string[] = [];
  if (disc > 40) problems.push(`the discount is ${disc}%, above your 40% cap`);
  if (days > 21) problems.push(`it runs ${days} days, over the 21-day limit`);
  const limit = ch === "email" ? 60 : ch === "site" ? 999 : 40;
  if ([...h].length > limit) problems.push(`the headline is ${[...h].length} characters, over the ${limit}-character ${ch} limit`);
  if (!url.startsWith("https://kettleandcrumb.com")) problems.push(`the link (${url}) isn't https on kettleandcrumb.com`);
  if (/guaranteed/i.test(h)) problems.push(`"guaranteed" is a claim you avoid`);
  // past AI sometimes misses a length problem
  const sloppy = i % 7 === 3;
  const reported = sloppy ? problems.filter((p) => !p.includes("characters")) : problems;
  const ask = pick([
    `Can you check this promo before I send it? Headline: "${h}". ${disc}% off, runs ${start} to ${addDays(start, days)}, channel: ${ch}, link: ${url}. ${pick(rulesSaid)}`,
    `Quick sanity check on a ${ch} promo — "${h}" — starts ${start}, ends ${addDays(start, days)}, landing page ${url}. ${pick(rulesSaid)}`,
    `Review this campaign for me: headline "${h}", ${disc}% discount, ${start} → ${addDays(start, days)}, going out on ${ch}, link ${url}. ${pick(rulesSaid)}`,
  ]);
  const ans = reported.length
    ? `I'd fix a few things before this goes out:\n\n${reported.map((p) => `- ${p[0].toUpperCase()}${p.slice(1)}`).join("\n")}\n\nEverything else looks consistent with your rules.`
    : `This looks good to go! The discount is within your cap, the dates are in order and the campaign length is fine. The headline fits ${ch}, and the link is on your domain.`;
  convs.push({ title: pick(["Promo check", "Check promo before send", "Campaign review", `${ch[0].toUpperCase()}${ch.slice(1)} promo check`]), at: Date.parse(start + "T08:00:00Z") - int(1, 5) * 86400000, turns: [["user", ask], ["assistant", ans]] });
}

// ---------- UTM (31) ----------
const camps = ["Spring Drop 2026", "Mother's Day Gift Box", "Rye Starter Launch", "Black Friday", "Holiday Baking", "Back to School Bread", "Summer Sourdough Club", "Wholewheat Launch"];
const srcs: [string, string][] = [["newsletter", "email"], ["instagram", "social"], ["tiktok", "social"], ["facebook", "paid_social"], ["google", "cpc"], ["bakeclub", "affiliate"]];
const slug = (x: string) => x.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
for (let i = 0; i < 31; i++) {
  const c = pick(camps);
  const [src, med] = pick(srcs);
  const page = pick(["https://kettleandcrumb.com/products/sourdough-kit", "https://kettleandcrumb.com/collections/spring", "https://kettleandcrumb.com/pages/gift-box"]);
  const content = r() < 0.5 ? pick(["reel-1", "hero-banner", "story-swipe", "footer-link"]) : "";
  const u = new URL(page);
  u.searchParams.set("utm_source", slug(src));
  u.searchParams.set("utm_medium", med);
  u.searchParams.set("utm_campaign", i % 9 === 4 ? c.replace(/ /g, "_") : slug(c)); // past AI was inconsistent sometimes
  if (content) u.searchParams.set("utm_content", content);
  convs.push({
    title: pick(["UTM link", "Tracking link for campaign", "UTM for " + src, "Build tracking URL"]),
    at: when(),
    turns: [
      ["user", pick([
        `Make me a UTM link for ${page} — source ${src}, medium ${med}, campaign "${c}"${content ? `, content ${content}` : ""}.`,
        `Need a tracking link: page ${page}, utm_source ${src}, utm_medium ${med}, utm_campaign ${c}${content ? `, utm_content ${content}` : ""}. Lowercase with hyphens like always please.`,
        `can you build the utm for the ${c} ${src} post? link is ${page}, medium ${med}${content ? `, content ${content}` : ""}`,
      ])],
      ["assistant", `Here's your tracking link:\n\n${u.toString()}\n\nI've kept everything lowercase so it groups cleanly in Google Analytics.`],
    ],
  });
}

// ---------- ROAS / CAC (18) ----------
for (let i = 0; i < 18; i++) {
  const spend = int(4, 40) * 50 + int(0, 49);
  const roasTrue = 1.4 + r() * 3;
  const revenue = Math.round(spend * roasTrue);
  const customers = int(12, 90);
  const margin = pick([58, 60, 62, 64]);
  const roas = Math.round((revenue / spend) * 100) / 100;
  const cac = Math.round((spend / customers) * 100) / 100;
  const be = Math.round((100 / margin) * 100) / 100;
  const wrong = i % 6 === 2; // past AI arithmetic slip
  const saidRoas = wrong ? Math.round((roas + 0.31) * 100) / 100 : roas;
  convs.push({
    title: pick(["ROAS check", "Ad numbers", "Meta ads ROAS + CAC", "Is this campaign profitable?"]),
    at: when(),
    turns: [
      ["user", pick([
        `Meta campaign last week: spend ${fmt(spend)}, revenue ${fmt(revenue)}, ${customers} new customers. Gross margin is ${margin}%. What's the ROAS, CAC and break-even ROAS? I want CAC under 35.`,
        `ok numbers for the ${pick(["tiktok", "meta", "google"])} test: we spent $${fmt(spend)} and made $${fmt(revenue)}, ${customers} new customers, margin ${margin}%. roas? cac? are we above break even`,
        `Can you calc ROAS and cost per acquisition? Ad spend: ${spend}. Revenue: ${revenue}. New customers: ${customers}. Margin: ${margin}%.`,
      ])],
      ["assistant", `Here are the numbers:\n\n- ROAS: ${saidRoas.toFixed(2)} (revenue ÷ spend)\n- CAC: $${cac.toFixed(2)}\n- Break-even ROAS at ${margin}% margin: ${be.toFixed(2)}\n\n${saidRoas >= be ? "You're above break-even." : "You're below break-even, so this campaign loses money after product costs."} ${cac <= 35 ? "CAC is within your $35 target." : "CAC is above your $35 target."}`],
    ],
  });
}

// ---------- discount codes (9) ----------
for (let i = 0; i < 9; i++) {
  const code = pick(["KCSPRING35", "KC-HOLIDAY", "kcwelcome10", "KCRYE20", "BAKE30", "KCBF40", "KCGIFTBOX25"]);
  const asOf = iso(when());
  const exp = addDays(asOf, pick([-3, 10, 30, 45, 90]));
  const pct = Number(code.match(/(\d+)/)?.[1] ?? 10);
  convs.push({
    title: pick(["Discount code check", "Is this code ok?", "Coupon validation"]),
    at: Date.parse(asOf + "T10:00:00Z"),
    turns: [
      ["user", `Is the code ${code} okay to publish? ${pct}% off, expires ${exp}, today is ${asOf}. Remember codes must be caps/numbers only, start with KC, never more than 40% off.`],
      ["assistant", `Let me check ${code}:\n\n${[/^[A-Z0-9]{4,12}$/.test(code) ? "- Format is fine." : "- Format: codes should be capital letters and numbers only, no dashes or lowercase.", code.startsWith("KC") ? "- Prefix is correct." : "- It doesn't start with KC.", exp >= asOf ? "- Not expired." : `- It already expired on ${exp}.`, pct <= 40 ? "- Discount is within the cap." : "- Discount is above 40%."].join("\n")}`],
    ],
  });
}

// ---------- A/B (7) ----------
for (let i = 0; i < 7; i++) {
  const n = pick([1200, 2400, 3000, 5000]);
  const a = Math.round(n * (0.1 + r() * 0.1));
  const b = Math.round(a * (0.9 + r() * 0.3));
  convs.push({
    title: pick(["A/B test result", "Subject line test", "Is B the winner?"]),
    at: when(),
    turns: [
      ["user", `Email subject line A/B test: A sent ${n}, A opens ${a}; B sent ${n}, B opens ${b}. Is B significantly better at 95%?`],
      ["assistant", pick([`B's open rate is ${((b / n) * 100).toFixed(1)}% vs A's ${((a / n) * 100).toFixed(1)}%. ${Math.abs(b - a) > n * 0.02 ? "That difference looks significant." : "That's probably not significant yet; keep the test running."}`, `Running a two-proportion z-test: A ${((a / n) * 100).toFixed(1)}%, B ${((b / n) * 100).toFixed(1)}%. ${b > a ? "B is ahead" : "A is ahead"}, but I'd want more data before calling it.`])],
    ],
  });
}

// ---------- not automatable (66) ----------
const captionAsks = ["Write 5 Instagram captions for our new rye starter, warm and a bit cheeky", "Caption ideas for a reel of someone scoring a loaf", "Give me 10 hashtags and a hook for a TikTok about sourdough discard", "Write a caption for the gift box launch in our brand voice", "Instagram caption for a customer's first loaf repost"];
for (let i = 0; i < 40; i++) convs.push({ title: "Captions", at: when(), turns: [["user", pick(captionAsks)], ["assistant", "Here are a few options:\n\n1. Your starter called. It wants a sibling. 🍞\n2. Crumb shots or it didn't happen.\n3. Slow bread for fast weeks."]] });
const copyAsks = ["Rewrite our About page so it sounds less corporate", "Draft a product description for the whole wheat starter", "Write a blog post: 7 mistakes beginners make with sourdough", "Draft the December newsletter intro", "Help me write the story behind Kettle & Crumb for a pitch"];
for (let i = 0; i < 26; i++) convs.push({ title: "Copy draft", at: when(), turns: [["user", pick(copyAsks)], ["assistant", "Here's a draft you can edit…"]] });

// ---------- one-offs (158) ----------
const oneOffs = ["How do I set up a Shopify bundle?", "Explain the difference between gross and net margin", "Draft an email to a supplier about late flour delivery", "What should I ask in a interview for a part-time packer?", "Ideas for a stand at a Christmas market", "How do sales taxes work for selling to other US states?", "Summarize this podcast transcript about DTC brands", "What's a good name for a rye starter?", "Help me reply to a 1-star review politely", "Write a job post for a social media freelancer", "What's the best way to ship glass jars?", "Explain Klaviyo flows to me like I'm new", "How do I price a subscription box?", "Plan a 2-week content calendar", "Translate this product page into Spanish", "What should be in a wholesale price sheet?", "Is it worth exhibiting at a food trade show?", "Help me structure an investor update", "Fix this Excel formula that returns #REF", "Brainstorm collab ideas with a coffee roaster"];
for (let i = 0; i < 158; i++) convs.push({ title: pick(["Question", "Help", "Quick one", "Idea"]) + " " + (i + 1), at: when(), turns: [["user", pick(oneOffs)], ["assistant", "Sure, here's how I'd approach it…"]] });

// ---------- to ChatGPT export format ----------
convs.sort((a, b) => a.at - b.at);
const out = convs.map((c, ci) => {
  const mapping: Record<string, any> = { root: { id: "root", message: null, parent: null, children: [] } };
  let parent = "root";
  c.turns.forEach(([role, text], ti) => {
    const id = `m${ci}-${ti}`;
    mapping[id] = { id, parent, children: [], message: { id, author: { role }, create_time: c.at / 1000 + ti * 40, content: { content_type: "text", parts: [text] } } };
    mapping[parent].children.push(id);
    parent = id;
  });
  return { id: `kc-${String(ci + 1).padStart(4, "0")}`, title: c.title, create_time: c.at / 1000, update_time: c.at / 1000 + 120, mapping, current_node: parent };
});
mkdirSync("data/sample", { recursive: true });
writeFileSync("data/sample/conversations.json", JSON.stringify(out));
console.log(`wrote ${out.length} synthetic conversations`);
