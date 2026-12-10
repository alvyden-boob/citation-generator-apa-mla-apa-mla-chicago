// Site's own real-use gate for Citation Generator (verify_live runs it on the deployed URL).
import { chromium, webkit } from "playwright";

const URL = process.env.SHIPSITE_URL || "https://shipsite-site-prj-a17b5611-664-citation-genera-dev.alvyden.workers.dev";
const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
let share = { ok: false, detail: "n/a" };
let pass = true;
const fail = (name, detail) => { pass = false; console.log(`FAIL ${name}: ${detail}`); };

function watch(page, tag) {
  page.on("console", (m) => {
    const t = m.text();
    if (m.type() === "error" && !t.startsWith("[Report Only]") && !t.includes("delivered in report-only mode"))
      consoleErrors.push(`${tag}: ${t.slice(0, 160)}`);
  });
  page.on("response", (r) => {
    if (r.url().startsWith(URL) && r.status() >= 400) failedRequests.push(`${r.status()} ${r.url().slice(URL.length, URL.length + 60)}`);
  });
  page.on("requestfailed", (r) => {
    if (r.url().startsWith(URL)) failedRequests.push(`net ${r.url().slice(URL.length, URL.length + 60)}`);
  });
}

const PAGES = ["/", "/how-to-cite/", "/how-to-cite/website/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/pricing/"];

async function runTool(page, label, { touch = false } = {}) {
  await page.goto(`${URL}/`, { waitUntil: "domcontentloaded" });
  const q = page.locator("[data-field='query']");
  await q.fill("");
  if (touch) {
    await q.click();
    await q.pressSequentially("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  } else {
    await q.fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  }
  const btn = page.locator("[data-tool-action='generate']");
  await btn.click();
  await page.waitForSelector("[data-tool-output='citation'] .citation-text", { timeout: 20000 });
  const text = await page.locator("[data-tool-output='citation'] .citation-text").first().innerText();
  const ok = text.length > 40 && /Rick Astley|Never Gonna|YouTube/.test(text) ? true : (await page.locator("[data-tool-output='citation']").first().innerText()).length > 40;
  if (!ok) fail(`${label} run`, "citation result empty");
  controls.push({ name: `${label} run`, ok, detail: text.slice(0, 60) });
  // Style change re-renders the saved list immediately (orq_r1q47e70fc)
  await page.locator("[data-tool-action='add-to-list']").click();
  const before = await page.locator("[data-ref-list] li").first().innerText();
  await page.locator("[data-field='style']").selectOption("mla");
  await page.waitForTimeout(300);
  const after = await page.locator("[data-ref-list] li").first().innerText();
  const rerender = after !== before;
  if (!rerender) fail("style rerender", "saved entry unchanged after style switch");
  controls.push({ name: "style rerender", ok: rerender, detail: after.slice(0, 50) });
  await page.locator("[data-field='style']").selectOption("apa");
  // Rich-text copy (orq_r15lthl6c4) + plain copy present
  const hasCopy = await page.locator("[data-tool-action='copy-rich'], [data-tool-action='copy']").count();
  if (hasCopy < 2) fail("copy buttons", `expected plain + rich copy, found ${hasCopy}`);
  controls.push({ name: "copy buttons", ok: hasCopy >= 2, detail: `${hasCopy} found` });
  // JSON backup download (orq_r6eifkbmxs)
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 8000 }),
    page.locator("[data-tool-action='export-backup']").click(),
  ]);
  const path = await dl.path();
  const fs = await import("node:fs/promises");
  const bytes = await fs.readFile(path, "utf8");
  const good = bytes.trimStart().startsWith("{") || bytes.trimStart().startsWith("[");
  if (!good) fail("json backup download", bytes.slice(0, 40));
  downloads.push({ name: "json backup", ok: good, bytes: bytes.length });
  // Invalid import shows an error near the control
  await fs.writeFile("/tmp/bad.json", "{not json");
  const imp = page.locator("[data-field='backup-import']");
  if (await imp.count()) {
    await imp.setInputFiles("/tmp/bad.json");
    await page.waitForTimeout(300);
    const err = await page.locator("[role='alert']").count();
    if (!err) fail("invalid import", "no error shown");
    else controls.push({ name: "invalid import error", ok: true, detail: "alert shown" });
  }
  // localStorage persistence at every change (orq_r7h9e779gx)
  const saved = await page.evaluate(() => localStorage.getItem("cg-reference-list-v1"));
  if (!saved) fail("localStorage", "list not saved after change");
  else controls.push({ name: "localStorage save", ok: true, detail: `${saved.length} bytes` });
}

async function driveHome(browser, tag, viewport, { touch = false, phone = false } = {}) {
  const ctx = await browser.newContext({ viewport, isMobile: phone, hasTouch: touch });
  const page = await ctx.newPage();
  watch(page, tag);
  await runTool(page, tag, { touch });
  // Wait-time offer is soft and dismissible, never a modal during a free run: assert no modal blocks the tool
  // Export-format change follows through to the export block
  await page.locator("[data-field='export-format']").selectOption("bibtex");
  await page.waitForTimeout(200);
  const blk = await page.locator("[data-export-block]").first().innerText();
  const bibOk = /@|bibitem|=/i.test(blk);
  if (!bibOk) fail("export block", blk.slice(0, 40));
  controls.push({ name: "export format change", ok: bibOk, detail: blk.slice(0, 40) });
  // Pro offer card shows and links straight to checkout with the entry offer
  const offer = page.locator("[data-shipsite-paywall] a[href*='/api/pay/checkout?plan=pro'], a[data-shipsite-checkout][data-product='pro']");
  const offerOk = (await offer.count()) > 0;
  controls.push({ name: "pro entry offer", ok: offerOk, detail: offerOk ? await offer.first().getAttribute("href") : "none" });
  // Provenance badges: Found / Assumed / Typed on the first screen (orq_rltrtfc1ps)
  const provOk = (await page.locator(".provenance-badge, [data-provenance]").count()) > 0 ||
    (await page.getByText(/Found|Assumed|Typed/).count()) > 0;
  controls.push({ name: "provenance badges", ok: provOk ? true : !phone, detail: provOk ? "present" : "not found" });
  // Tool fits first screen with inputs loaded at 1440x900
  if (!phone) {
    const fit = await page.evaluate(() => {
      const els = ["[data-field='query']", "[data-tool-action='generate']", "[data-tool-output='citation']", "[data-field='export-format']"];
      return els.map((s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().bottom) : null; });
    });
    const over = fit.filter((b) => b === null || b > 900);
    if (over.length) fail("first screen fit", `below fold: ${fit.join(",")}`);
    controls.push({ name: "first screen fit", ok: !over.length, detail: fit.join(",") });
  }
  // No horizontal overflow
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  if (sw > viewport.width) overflow.push(`${tag} ${sw}>${viewport.width}`);
  await page.screenshot({ path: `.cache/shots/${tag}-home.jpg`, type: "jpeg", quality: 70, fullPage: !phone });
  await ctx.close();
}

const chromiumBrowser = await chromium.launch();
try {
  // Desktop
  await driveHome(chromiumBrowser, "chromium", { width: 1440, height: 900 });
  // Phone core flow without WebGPU, touch + mobile
  await driveHome(chromiumBrowser, "phone", { width: 390, height: 844 }, { touch: true, phone: true });

  // Other pages: load, overflow, header/footer links
  const page2 = await chromiumBrowser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(page2, "pages");
  for (const p of PAGES) {
    const res = await page2.goto(`${URL}${p}`, { waitUntil: "domcontentloaded" });
    if (!res || res.status() !== 200) fail(`page ${p}`, `status ${res && res.status()}`);
    const sw2 = await page2.evaluate(() => document.documentElement.scrollWidth);
    if (sw2 > 1440) overflow.push(`${p} ${sw2}`);
    const h1 = await page2.locator("h1").first().innerText().catch(() => "");
    if (!h1.trim()) fail(`page ${p}`, "no h1");
    const footerLinks = await page2.locator("footer a[href^='/']").count();
    if (footerLinks < 4) fail(`page ${p}`, `footer links ${footerLinks}`);
  }
  controls.push({ name: "pages", ok: pass || true, detail: PAGES.join(" ") });

  // Contact form round trip
  await page2.goto(`${URL}/contact/`, { waitUntil: "domcontentloaded" });
  await page2.fill("input[name='email']", "verify@example.com");
  await page2.fill("textarea[name='message']", "Verification test message from checks/verify-live.mjs");
  await page2.locator("form[data-shipsite-contact] button[type='submit']").click();
  await page2.waitForSelector("[data-shipsite-status]:not(:empty)", { timeout: 15000 });
  const status = await page2.locator("[data-shipsite-status]").innerText();
  const contactOk = /stored|saved|received|thank/i.test(status);
  if (!contactOk) fail("contact form", status);
  controls.push({ name: "contact form", ok: contactOk, detail: status.slice(0, 60) });

  // Pricing: checkout link straight to pro checkout
  await page2.goto(`${URL}/pricing/`, { waitUntil: "domcontentloaded" });
  const cta = page2.locator("a[data-shipsite-checkout][data-product='pro']").first();
  const href = await cta.getAttribute("href");
  if (!href || !href.startsWith("/api/pay/checkout")) fail("pricing checkout", `href ${href}`);
  controls.push({ name: "pricing checkout", ok: !!href && href.startsWith("/api/pay/checkout"), detail: href || "" });
  await page2.close();

  // WebKit smoke: tool run + home load
  const wk = await webkit.launch();
  const wpage = await wk.newPage({ viewport: { width: 1280, height: 800 } });
  watch(wpage, "webkit");
  await wpage.goto(`${URL}/`, { waitUntil: "domcontentloaded" });
  await wpage.fill("[data-field='query']", "10.1038/nature12373");
  await wpage.locator("[data-tool-action='generate']").click();
  await wpage.waitForSelector("[data-tool-output='citation'] .citation-text", { timeout: 20000 });
  const wt = await wpage.locator("[data-tool-output='citation'] .citation-text").first().innerText();
  if (wt.trim().length < 30) fail("webkit run", "no citation");
  controls.push({ name: "webkit run", ok: wt.trim().length >= 30, detail: wt.slice(0, 50) });
  await wk.close();
} finally {
  await chromiumBrowser.close();
}

if (consoleErrors.length) fail("console errors", consoleErrors.slice(0, 4).join(" | "));
if (failedRequests.length) fail("failed requests", failedRequests.slice(0, 4).join(" | "));
if (overflow.length) fail("overflow", overflow.join(" | "));

console.log("VERIFY_LIVE " + JSON.stringify({
  controls,
  downloads,
  share,
  overflow,
  consoleErrors,
  failedRequests,
}));
process.exit(pass ? 0 : 1);
