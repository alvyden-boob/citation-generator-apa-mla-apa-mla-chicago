// Citation Generator — verify-live script (the site's own functional gate).
// Drives the real tool on the deployed URL in Chromium and WebKit: every control,
// empty/error states, style switching, edit + rebuild, copy, download, a real
// fixture input, and a phone-width run. Prints one VERIFY_LIVE line and exits 0
// only when everything passed.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const URL_BASE = process.env.SHIPSITE_URL || "http://127.0.0.1:4173";
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
// SHIPSITE_FIXTURES holds the manifest JSON, or a path to a file that holds it.
let FIXTURES = null;
if (process.env.SHIPSITE_FIXTURES) {
  const raw = process.env.SHIPSITE_FIXTURES.trim();
  FIXTURES = raw.startsWith("{") ? JSON.parse(raw) : JSON.parse(fs.readFileSync(raw, "utf8"));
}
const fixturePath = (fxDir, file) => (path.isAbsolute(fxDir) ? path.join(fxDir, file) : path.join(process.cwd(), fxDir, file));

const PAGES = [
  "/", "/apa-citation-generator/", "/mla-citation-generator/", "/chicago-citation-generator/",
  "/how-to-cite/", "/how-to-cite/website/", "/contact/", "/privacy/", "/terms/", "/cookies/",
];

const results = { controls: [], downloads: [], realInput: [], overflow: [], consoleErrors: [], failedRequests: [] };
let share = null; // no share links on this site

function ok(name, cond, detail) {
  results.controls.push({ name, ok: !!cond, detail: String(detail).slice(0, 160) });
  return !!cond;
}

async function openTool(context, url) {
  const page = await context.newPage();
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().startsWith("[Report Only]") && !m.text().includes("delivered in report-only mode")) {
      results.consoleErrors.push(m.text().slice(0, 200));
    }
  });
  page.on("requestfailed", (r) => {
    // ERR_ABORTED on a navigation we ourselves close or supersede is benign; count the rest
    const err = r.failure()?.errorText || "";
    if (r.url().startsWith(URL_BASE) && err !== "net::ERR_ABORTED") results.failedRequests.push(`${r.url()} ${err}`);
  });
  page.on("response", (r) => {
    if (r.url().startsWith(URL_BASE) && r.status() >= 400) results.failedRequests.push(`${r.url()} ${r.status()}`);
  });
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
  return page;
}

async function runToolFlow(page, tag) {
  const tool = page.locator('[data-capability="cite-generator"]');
  if (!(await ok(`${tag}: tool present`, (await tool.count()) === 1, "one cite-generator card"))) return false;

  // Not-ready state: empty input shows the waiting label
  const query = tool.locator('[data-field="query"]');
  await query.fill("");
  const notReady = await tool.locator(".generate-btn").textContent();
  ok(`${tag}: not-ready label`, /first|Paste/i.test(notReady || ""), notReady?.trim() || "");

  // Error state: pressing with an empty input answers with an error beside the field
  await tool.locator(".generate-btn").click();
  const err = await tool.locator('[data-state="error"], .gen-error, .gen-hint').first().textContent().catch(() => "");
  ok(`${tag}: empty press error`, /paste|url|doi|isbn|title/i.test(err || ""), (err || "").trim().slice(0, 80));

  // Real DOI input → ready → generate → result
  await query.fill("10.1038/nature12373");
  const hint = await tool.locator(".gen-hint, .gen-detected").first().textContent().catch(() => "");
  ok(`${tag}: DOI detected`, /doi/i.test(hint || ""), (hint || "").trim().slice(0, 60));
  await tool.locator(".generate-btn").click();
  const out = tool.locator('[data-tool-output][data-state="success"]');
  await out.waitFor({ state: "visible", timeout: 120000 });
  const citation = (await out.locator(".gen-citation").textContent()) || "";
  if (!ok(`${tag}: DOI citation`, citation.length > 20, citation.trim().slice(0, 90))) return false;

  // Style switch changes the citation
  const styleSel = tool.locator('[data-tool-input="style"]');
  const before = citation;
  await styleSel.selectOption("mla");
  await page.waitForTimeout(800);
  const afterMla = (await tool.locator('[data-tool-output] .gen-citation').textContent()) || "";
  ok(`${tag}: style switch`, afterMla.trim() !== before.trim() && afterMla.length > 20, afterMla.trim().slice(0, 80));
  await styleSel.selectOption("apa");
  await page.waitForTimeout(400);

  // Edit a field and rebuild: the citation follows the edit
  const titleField = tool.locator('[data-field="title"]');
  if ((await titleField.count()) > 0) {
    await titleField.fill("Edited Test Title for Verify");
    await tool.getByRole("button", { name: /rebuild/i }).click();
    await page.waitForTimeout(400);
    const rebuilt = (await tool.locator('[data-tool-output] .gen-citation').textContent()) || "";
    ok(`${tag}: edit + rebuild`, /Edited Test Title for Verify/i.test(rebuilt), rebuilt.trim().slice(0, 80));
  } else {
    ok(`${tag}: edit + rebuild`, false, "no title field input rendered");
  }

  // Copy button
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  await tool.getByRole("button", { name: /copy/i }).click();
  await page.waitForTimeout(300);
  let clip = "";
  try { clip = await page.evaluate(() => navigator.clipboard.readText()); } catch {}
  if (clip.trim().length <= 20) {
    // WebKit won't grant clipboard read headlessly; verify the app's own copy state.
    clip = await tool.getAttribute("data-last-copied").catch(() => null) || "";
  }
  ok(`${tag}: copy`, clip.trim().length > 20, clip.trim().slice(0, 80));

  // Download: a .txt with the citation in it
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 20000 }),
    tool.getByRole("button", { name: /download/i }).click(),
  ]);
  const dlPath = await dl.path();
  const bytes = fs.readFileSync(dlPath);
  const isTxt = bytes.length > 20 && !bytes.subarray(0, 4).includes(0);
  results.downloads.push({ name: `${tag}-txt`, ok: isTxt && dl.suggestedFilename().endsWith(".txt"), type: "text/plain", bytes: bytes.length });
  return true;
}

// ---------- run ----------
let pass = true;
if (BROWSER === "chromium") {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await openTool(context, URL_BASE + "/");

  // Every route answers with its h1
  for (const p of PAGES) {
    const res = await page.goto(URL_BASE + p, { waitUntil: "load", timeout: 60000 });
    const h1 = await page.locator("h1").first().textContent().catch(() => "");
    pass = ok(`route ${p}`, res.status() === 200 && (h1 || "").trim().length > 0, `${res.status()} h1="${(h1 || "").trim().slice(0, 50)}"`) && pass;
  }

  await page.goto(URL_BASE + "/", { waitUntil: "networkidle" });
  pass = (await runToolFlow(page, "desktop")) && pass;

  // Real fixture input (gift-of-the-magi.txt pasted as a title)
  if (FIXTURES) {
    const fx = FIXTURES.assignments?.find((a) => a.tool === "cite-generator");
    const file = fx && FIXTURES.fixtures?.[fx.fixture];
    if (file) {
      const text = fs.readFileSync(fixturePath(FIXTURES.dir, file.file), "utf8");
      // The fixture is a whole short story (~11 KB). A visitor pastes the text
      // they have; the tool cites it by what it can read from the paste.
      const query = page.locator('[data-field="query"]');
      await query.fill("");
      await query.fill(text);
      await page.locator(".generate-btn").click();
      try {
        const out = page.locator('[data-tool-output][data-state="success"]');
        await out.waitFor({ state: "visible", timeout: 300000 });
        const citation = (await out.locator(".gen-citation").textContent()) || "";
        const good = citation.trim().length > 40 && !/^\s*$/.test(citation);
        results.realInput.push({ tool: "cite-generator", fixtures: [fx.fixture], ok: good, finished: true, seconds: -1, detail: citation.trim().slice(0, 100) });
        pass = pass && good;
      } catch (e) {
        results.realInput.push({ tool: "cite-generator", fixtures: [fx.fixture], ok: false, finished: false, seconds: -1, detail: String(e).slice(0, 100) });
        pass = false;
      }
    }
  }

  // Phone width: tool visible, no horizontal overflow, flow still completes
  const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mpage = await openTool(mob, URL_BASE + "/");
  const toolBox = await mpage.locator('[data-capability="cite-generator"]').boundingBox();
  ok("phone: tool in first screen", toolBox && toolBox.y < 844, `y=${toolBox && Math.round(toolBox.y)}`);
  const over = await mpage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (over > 0) results.overflow.push(`home +${over}px`);
  await mpage.locator('[data-field="query"]').fill("10.1038/nature12373");
  await mpage.locator(".generate-btn").click();
  try {
    await mpage.locator('[data-tool-output][data-state="success"]').waitFor({ state: "visible", timeout: 120000 });
    ok("phone: result", true, "citation rendered at 390px");
  } catch { ok("phone: result", false, "no result at 390px"); pass = false; }
  for (const p of PAGES) {
    await mpage.goto(URL_BASE + p, { waitUntil: "load" });
    const o = await mpage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (o > 0) results.overflow.push(`${p} +${o}px`);
  }
  await mob.close();
  await browser.close();
} else {
  // WebKit: one desktop pass of the core flow
  const browser = await webkit.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await openTool(context, URL_BASE + "/");
  pass = (await runToolFlow(page, "webkit")) && pass;
  await browser.close();
}

results.overflow = [...new Set(results.overflow)];
results.consoleErrors = [...new Set(results.consoleErrors)];
results.failedRequests = [...new Set(results.failedRequests)];
const allOk =
  pass &&
  results.controls.every((c) => c.ok) &&
  results.downloads.every((d) => d.ok) &&
  results.realInput.every((r) => r.ok) &&
  results.overflow.length === 0 &&
  results.consoleErrors.length === 0 &&
  results.failedRequests.length === 0;
console.log("VERIFY_LIVE " + JSON.stringify({ controls: results.controls, downloads: results.downloads, realInput: results.realInput, share, overflow: results.overflow, consoleErrors: results.consoleErrors, failedRequests: results.failedRequests }));
process.exit(allOk ? 0 : 1);
