// Run: node --test tests/
// Checks the JavaScript framework math against the numbers in the course Excel files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { history, baseInputs, scenario, valueOfGrowth, solveGrowth } from "../assets/js/model.js";

const load = (t) => JSON.parse(readFileSync(new URL(`../data/companies/${t}.json`, import.meta.url)));
const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

for (const file of readdirSync(new URL("../data/companies/", import.meta.url))) {
  const c = load(file.replace(".json", ""));
  test(`${c.ticker}: EPV and MiVoG match the Excel model in every period`, () => {
    const h = history(c);
    h.forEach((r, i) => {
      if (!r.ok) return;
      const xe = c.excelCheck.epv?.[i], xm = c.excelCheck.mivog?.[i];
      if (typeof xe === "number") assert.ok(close(r.epv, xe), `${r.period} EPV ${r.epv} vs ${xe}`);
      if (typeof xm === "number") assert.ok(close(r.mivog, xm), `${r.period} MiVoG ${r.mivog} vs ${xm}`);
    });
  });
}

test("CMG LTM headline numbers (course case: MiVoG 68.0% of EV, implied growth 6.8%)", () => {
  const h = history(load("CMG")).at(-1);
  assert.equal(h.period, "LTM");
  assert.ok(Math.abs(h.mivogPct - 0.6799) < 5e-4);
  assert.ok(Math.abs(h.impliedGrowthRule - 0.068) < 5e-4);
  assert.ok(Math.abs(h.roic - h.margin * h.scale) < 1e-12, "ROIC = margin × scale");
});

test("scenario with untouched inputs reproduces the latest period", () => {
  const c = load("CMG");
  const s = scenario(baseInputs(c));
  const h = history(c).at(-1);
  for (const k of ["ev", "epv", "pvca", "mivog", "roic"]) assert.ok(close(s[k], h[k]), k);
});

test("growth at ROIC = WACC adds no value; above WACC adds value", () => {
  const p = { nopat0: 100, r: 0.1, years: 25 };
  assert.ok(Math.abs(valueOfGrowth({ ...p, g: 0.08, roic: 0.10 })) < 1e-9);
  assert.ok(valueOfGrowth({ ...p, g: 0.08, roic: 0.20 }) > 0);
  assert.ok(valueOfGrowth({ ...p, g: 0.08, roic: 0.05 }) < 0);
});

test("solveGrowth inverts valueOfGrowth", () => {
  const p = { nopat0: 1472, r: 0.1, years: 25, roic: 0.2 };
  const target = valueOfGrowth({ ...p, g: 0.07 });
  assert.ok(Math.abs(solveGrowth({ ...p, target }) - 0.07) < 1e-9);
});
