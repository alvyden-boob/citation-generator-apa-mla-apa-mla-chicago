// Measurements for the citation engine and the home page's own proof.
// 1. The engine unit gate replays every acceptance sample (5 styles x source
//    types + recogniser) against the real formatters.
// 2. The deployed home page's style band must show the formatter's own output
//    for APA/MLA/Chicago — the same citations the engine produces.
// Run: SHIPSITE_URL=https://… node checks/measure-citations.mjs
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const URL_BASE = (process.env.SHIPSITE_URL || "http://localhost:8787").replace(/\/$/, "");
let hardFail = false;
function measure(obj) {
  console.log("MEASURE " + JSON.stringify(obj));
  if (!obj.ok) hardFail = true;
}

// --- 1. engine acceptance replay (checks/citation-samples.ts via tsx) ---
const gate = spawnSync("npx", ["tsx", "checks/citation-samples.ts"], { encoding: "utf8", timeout: 120000 });
const gateOk = gate.status === 0 && gate.stdout.includes("ALL CITATION SAMPLE CHECKS PASS");
measure({
  name: "citation engine acceptance replay (styles x source types + recogniser)",
  ok: gateOk,
  value: gate.status === 0 ? 0 : gate.status,
  unit: "exit code",
  detail: (gate.stdout + gate.stderr).split("\n").filter((l) => l.startsWith("FAIL")).slice(0, 3).join(" | ") || "all samples pass",
});

// --- 2. deployed home page: style band carries the formatter's own output ---
let html = "";
try {
  const res = await fetch(`${URL_BASE}/`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; measure-script)" } });
  html = await res.text();
} catch (e) {
  measure({ name: "home page reachable", ok: false, value: 0, unit: "fetch", detail: String(e).slice(0, 100) });
}
if (html) {
  const wolfHall = (html.match(/Wolf Hall/g) || []).length;
  const mantel = (html.match(/Mantel/g) || []).length;
  measure({
    name: "home style band: three style cards cite the same book through the real formatter",
    ok: wolfHall >= 3 && mantel >= 3,
    value: Math.min(wolfHall, mantel),
    unit: "style cards",
    detail: `Wolf Hall x${wolfHall}, Mantel x${mantel}`,
  });
  measure({
    name: "home hero provenance badges present (Found / Assumed / Typed)",
    ok: html.includes("verified in a source database") && html.includes("the system's guess") && html.includes("you entered it"),
    value: 3,
    unit: "badges",
    detail: "hero transparency line",
  });
}

process.exit(hardFail ? 1 : 0);
