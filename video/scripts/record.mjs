// Records a real, unscripted-output run of Rote's app: example chats → suggestion → rules →
// try it → create tool → use it. Nothing is mocked; the app is `rote serve` on a fresh ROTE_HOME.
//   CHROME=<path> BASE=http://127.0.0.1:8795/ node video/scripts/record.mjs
import { chromium } from "playwright";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.BASE ?? "http://127.0.0.1:8795/";
const OUT = process.env.OUT ?? join(import.meta.dirname, "..", "recordings");
mkdirSync(OUT, { recursive: true });
const size = { width: 1440, height: 900 };
const b = await chromium.launch({ executablePath: process.env.CHROME });
const ctx = await b.newContext({ viewport: size, recordVideo: { dir: OUT, size } });
// Playwright's video has no pointer; draw one that follows real mouse events.
await ctx.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    c.style.cssText = "position:fixed;z-index:99999;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(35,33,54,.28);border:2px solid #232136;pointer-events:none;transition:transform .12s;";
    document.body.append(c);
    addEventListener("mousemove", (e) => (c.style.left = e.clientX + "px", c.style.top = e.clientY + "px"), true);
    addEventListener("mousedown", () => (c.style.transform = "scale(.7)"), true);
    addEventListener("mouseup", () => (c.style.transform = ""), true);
  });
});
const p = await ctx.newPage();
const t0 = Date.now();
const marks = [];
const mark = (label) => marks.push({ at: (Date.now() - t0) / 1000, label });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
const pause = (ms) => p.waitForTimeout(ms);
async function glide(locator) {
  const box = await locator.boundingBox();
  if (box) await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
}
async function click(locator, wait = 700) { await glide(locator); await pause(250); await locator.click(); await pause(wait); }
async function type(locator, text) { await glide(locator); await locator.click(); await locator.fill(""); await locator.pressSequentially(text, { delay: 90 }); await pause(500); }

await p.goto(BASE, { waitUntil: "networkidle" });
mark("welcome"); await pause(1800);
await click(p.getByRole("button", { name: "Try with example chats" }), 400);
await p.waitForURL(/#\/suggestions$/, { timeout: 20000 });
mark("suggestions"); await pause(2600);
const card = p.locator(".suggestion", { hasText: "ROAS" });
await card.scrollIntoViewIfNeeded(); await pause(800);
await click(card.getByRole("button", { name: /Turn into a tool/ }), 400);
await p.waitForSelector(".rules", { timeout: 20000 });
mark("rules"); await pause(2400);
const keeps = p.getByRole("button", { name: "Keep" });
const n = await keeps.count();
for (let i = 0; i < n; i++) { await keeps.nth(i).scrollIntoViewIfNeeded(); await click(keeps.nth(i), 450); }
mark("rules kept"); await pause(1200);
await click(p.getByRole("button", { name: /Next: try it/ }), 400);
await p.waitForSelector(".result", { timeout: 8000 });
mark("try it"); await pause(1800);
await type(p.getByLabel("Ad spend"), "1558");
await type(p.getByLabel("Revenue"), "2920");
mark("typed values"); await pause(2200);
const chips = p.locator(".cases .chip");
for (let i = 0; i < (await chips.count()); i++) {
  await chips.nth(i).click(); await pause(150);
  if (await p.locator(".past.differs").count()) { await glide(chips.nth(i)); mark("past answer differs"); await pause(3200); break; }
}
await click(p.getByRole("button", { name: "Create tool" }), 400);
await p.waitForURL(/#\/tools\/[a-z-]+$/, { timeout: 20000 });
await p.waitForSelector(".notice.success, .notice.error", { timeout: 10000 });
mark("tool created"); await pause(3200);
await click(p.getByRole("link", { name: "What it checks" }), 900);
mark("what it checks"); await pause(2600);
await p.mouse.wheel(0, 600); await pause(1800);
await click(p.getByRole("link", { name: "Use it elsewhere" }), 900);
mark("use it elsewhere"); await pause(3000);

const video = p.video();
await ctx.close();
await b.close();
const dest = join(OUT, "app-journey.webm");
renameSync(await video.path(), dest);
writeFileSync(join(OUT, "app-journey.marks.json"), JSON.stringify({ size, marks }, null, 2));
console.log("saved", dest, "| marks:", marks.map((m) => `${m.at.toFixed(1)}s ${m.label}`).join(", "), "| errors:", errs.length ? errs : "none");
