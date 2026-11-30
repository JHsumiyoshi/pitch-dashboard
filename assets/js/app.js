// app.js — loads data, owns state, renders the header, headline numbers, input panel and the active view.
import * as M from "./model.js";
import * as F from "./format.js";
import { readHash, writeHash, store, download, copyText } from "./state.js";
import { $, $$, colors, toast } from "./ui.js";
import { hideTip, showTip } from "./charts.js";
import workbench from "./views/workbench.js";
import valuation from "./views/valuation.js";
import roic from "./views/roic.js";
import growth from "./views/growth.js";
import thesis from "./views/thesis.js";
import research from "./views/research.js";
import watchlist from "./views/watch.js";
import inputsView from "./views/inputs.js";
import { slides } from "./views/present.js";

const VIEWS = { workbench, valuation, roic, growth, thesis, research, watchlist, inputs: inputsView };
const VIEW_ORDER = Object.keys(VIEWS);
const WITH_PANEL = new Set(["workbench", "valuation", "roic", "growth", "inputs"]);

// ---------- inputs (the yellow boxes) ----------
export const INPUTS = [
  { key: "price", group: "Market", label: "Share price", unit: "$", kind: "usd", range: (d) => [d * 0.4, d * 2], step: 0.01,
    help: "Price the market is paying today. Everything else asks what this price assumes." },
  { key: "shares", group: "Market", label: "Shares outstanding", unit: "m", kind: "num", range: (d) => [d * 0.8, d * 1.2], step: 0.1, dp: 1,
    help: "Diluted shares, millions." },
  { key: "netDebt", group: "Market", label: "Net debt incl. leases", unit: "$m", kind: "num", range: (d) => [Math.min(d * 2, d - Math.abs(d) - 1000), Math.max(d * 2, d + Math.abs(d) + 1000)], step: 1, dp: 0,
    help: "Debt + operating leases − cash. EV = market cap + net debt." },
  { key: "revenue", group: "Fundamentals", label: "Revenue", unit: "$m", kind: "num", range: (d) => [d * 0.6, d * 1.6], step: 1, dp: 0,
    help: "Latest period (LTM where the model has it)." },
  { key: "margin", group: "Fundamentals", label: "NOPAT margin", unit: "%", kind: "pct", range: (d) => [Math.min(0, d), Math.max(0.05, d * 2.2)], step: 0.0005,
    help: "NOPAT ÷ revenue. NOPAT = (EBITDA adj. − maintenance capex) × (1 − tax rate)." },
  { key: "scale", group: "Fundamentals", label: "Scale (revenue ÷ IC)", unit: "×", kind: "x", range: (d) => [d * 0.4, d * 2.2], step: 0.01,
    help: "Sales per dollar of invested capital. ROIC = margin × scale. Changes IC, not EPV." },
  { key: "wacc", group: "Course parameters", label: "Discount rate (WACC)", unit: "%", kind: "pct", range: () => [0.05, 0.15], step: 0.0025,
    help: "10% by course convention." },
  { key: "duration", group: "Course parameters", label: "Growth duration", unit: "yrs", kind: "int", range: () => [5, 40], step: 1,
    help: "Years of above-normal growth. 25 by course convention (Growth lecture)." },
  { key: "teamGrowth", group: "Team view", label: "Our NOPAT growth", unit: "%/yr", kind: "pct", range: () => [-0.05, 0.30], step: 0.0025,
    help: "Your forecast of NOPAT growth per year over the duration above." },
  { key: "teamRoic", group: "Team view", label: "Our incremental ROIC", unit: "%", kind: "pct", range: (d) => [0.02, Math.max(0.8, d * 1.6)], step: 0.0025,
    help: "Return on the capital reinvested to grow. Growth adds value only above WACC." },
];

export const fmtInput = (def, v) => ({
  usd: () => (+v).toFixed(2), pct: () => (v * 100).toFixed(2), x: () => (+v).toFixed(2), int: () => String(Math.round(v)),
  num: () => (+v).toLocaleString("en-US", { maximumFractionDigits: def.dp ?? 1 }),
})[def.kind]();
const fmtShow = (def, v) => ({ usd: F.usd(v), pct: F.pct(v, 2), x: F.mult(v), int: `${Math.round(v)} yrs`, num: F.int(v) })[def.kind];
const parseInput = (def, s) => {
  const n = parseFloat(String(s).replace(/[$,%×x\s]/g, ""));
  if (!Number.isFinite(n)) return null;
  return def.kind === "pct" ? n / 100 : n;
};

// ---------- state ----------
const S = { registry: null, ticker: null, view: "workbench", cache: {}, inputs: null, defaults: null, baseline: null, baselineLabel: "model values", sources: {}, open: new Set(["Market", "Team view"]), query: "" };

const fetchJSON = async (url) => { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };
const tryJSON = async (url) => { try { return await fetchJSON(url); } catch { return null; } };

export async function loadTicker(t) {
  if (S.cache[t]) return S.cache[t];
  const [company, prices, thesisRepo, filings] = await Promise.all([
    fetchJSON(`data/companies/${t}.json`), tryJSON(`data/prices/${t}.json`), tryJSON(`data/theses/${t}.json`), tryJSON(`data/filings/${t}.json`),
  ]);
  const meta = S.registry.companies.find((c) => c.ticker === t) || {};
  company.name = meta.name || company.name;
  const local = store.get(`thesis:${t}`);
  const entry = { company, prices, filings, thesisRepo, thesis: local || thesisRepo || null, thesisLocal: !!local, meta, hist: M.history(company) };
  const c = prices?.closes;
  entry.latest = c?.length ? { date: c.at(-1)[0], close: c.at(-1)[1] } : null;
  S.cache[t] = entry;
  return entry;
}

function defaultsFor(entry) {
  const d = M.baseInputs(entry.company, entry.latest);
  const tv = entry.thesis?.teamView;
  if (tv?.roic != null) d.teamRoic = tv.roic;
  if (tv?.growth != null) d.teamGrowth = tv.growth;
  else {
    const s = M.scenario(d);
    d.teamGrowth = s.impliedGrowth25 != null ? Math.round(s.impliedGrowth25 * 400) / 400 : 0;
  }
  return d;
}

function sourcesFor(entry) {
  const last = entry.hist.filter((r) => r.ok).at(-1);
  const tv = entry.thesis?.teamView;
  const file = `${entry.company.source.file}, ${last.period}`;
  const m = (row) => ({ kind: "model", text: "Model", src: `Excel model · ${file}`, row });
  return {
    price: entry.latest ? { kind: "market", text: "Market", src: `Daily close ${entry.latest.date} · ${entry.prices.source}` }
                        : { kind: "model", text: "Model", src: `Excel model price, ${last.date || last.period}. Daily prices appear after the GitHub Action runs.` },
    shares: m("Shares Outstanding"), netDebt: m("Plus: Debt − Less: Cash"), revenue: m("Revenue"),
    margin: m("NOPAT (implied) ÷ Revenue"), scale: m("Revenue ÷ Total IC"),
    wacc: { kind: "course", text: "Course", src: "Course convention" },
    duration: { kind: "course", text: "Course", src: "Course convention (Growth lecture)" },
    teamGrowth: tv?.growth != null ? { kind: "team", text: "Team choice", src: "Saved in the thesis file" } : { kind: "placeholder", text: "Placeholder", src: "Starts at the growth the price requires. Replace with your view." },
    teamRoic: tv?.roic != null ? { kind: "team", text: "Team choice", src: "Saved in the thesis file" } : { kind: "placeholder", text: "Placeholder", src: "Starts at latest ROIC (never below WACC). Replace with your view." },
  };
}

function ctx() {
  const e = S.cache[S.ticker];
  return {
    S, M, F, INPUTS, entry: e, company: e.company, hist: e.hist, thesis: e.thesis,
    inputs: S.inputs, defaults: S.defaults, scen: M.scenario(S.inputs), baseScen: M.scenario(S.baseline), sources: S.sources,
    registry: S.registry, cache: S.cache, peers: (e.meta.peers || []).filter((t) => S.cache[t]).slice(0, 3).map((t) => S.cache[t]),
    col: colors(),
    set: (patch) => { Object.assign(S.inputs, patch); syncPanel(); update(); },
    open: (t, view) => selectTicker(t, view),
    go: (view, anchor) => { S.view = view; update(); if (anchor) requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "start" })); },
    saveThesis: (th, quiet) => {
      e.thesis = th; e.thesisLocal = store.set(`thesis:${S.ticker}`, th);
      if (!quiet) { S.defaults = defaultsFor(e); S.sources = sourcesFor(e); renderPanel(); render(); }
    },
    revertThesis: () => { store.del(`thesis:${S.ticker}`); e.thesis = e.thesisRepo; e.thesisLocal = false; S.defaults = defaultsFor(e); S.sources = sourcesFor(e); renderPanel(); render(); },
    rerender: () => render(),
  };
}

// ---------- headline numbers ----------
function renderKpis(c) {
  const s = c.scen, b = c.baseScen, t = c.company.ticker;
  const ch = (now, base, kind, tone = "value") => {
    if (now == null || base == null) return "no change";
    const d = now - base;
    if (Math.abs(d) < (kind === "usd" ? 0.005 : 0.00005)) return "no change";
    const cls = tone === "flat" ? "flat" : d > 0 ? "up" : "down";
    const txt = kind === "usd" ? F.usdSigned(d) : kind === "x" ? `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(2)}×` : F.pp(d, 2);
    return `<span class="chip ${cls}">${txt}</span> vs baseline`;
  };
  const tile = (label, tip, value, change, sub) => `<div class="ktile"><span class="lb" data-tip="${F.esc(tip)}">${label} · ${t}</span><div class="v">${value}</div><div class="d">${change}</div><div class="s">${sub}</div></div>`;
  const group = (name, color, tiles) => `<div class="kgroup" style="--g:var(${color})"><div class="gh eyebrow" style="color:var(${color})">${name}</div><div class="ktiles" style="--n:${tiles.length}">${tiles.join("")}</div></div>`;
  const priceDate = c.entry.latest && Math.abs(s.price - c.entry.latest.close) < 1e-9 ? `close ${c.entry.latest.date}` : Math.abs(s.price - c.defaults.price) < 1e-9 ? "model price" : "scenario price";
  $("#kpis").innerHTML =
    group("Market expectations", "--g-market", [
      tile("Share price", "Latest daily close, or the price typed in the panel", F.usd(s.price), ch(s.price, b.price, "usd", "flat"), priceDate),
      tile("MiVoG % of EV", "Market-implied value of growth ÷ enterprise value. MiVoG = EV − EPV.", F.pct(s.mivogPct), ch(s.mivogPct, b.mivogPct, "pp", "flat"), `${F.usd(s.perShare.mivog)} of ${F.usd(s.perShare.ev)} EV/share`),
      tile("Market-implied growth", "Course rule: MiVoG% × WACC", F.pct(s.impliedGrowthRule), ch(s.impliedGrowthRule, b.impliedGrowthRule, "pp", "flat"), "MiVoG% × WACC"),
      tile("Required NOPAT growth", `Growth per year for ${c.inputs.duration} years, at our incremental ROIC, that makes the value of growth equal MiVoG`, s.impliedGrowth25 == null ? "n/a" : F.pct(s.impliedGrowth25), ch(s.impliedGrowth25, b.impliedGrowth25, "pp", "flat"), s.impliedGrowth25 == null ? "ROIC ≤ WACC: no growth rate works" : `${c.inputs.duration} yrs at ${F.pct(c.inputs.teamRoic, 1)} ROIC`),
    ]) +
    group("Business quality", "--g-quality", [
      tile("EPV / share", "Earnings power value = NOPAT ÷ WACC, per share", F.usd(s.perShare.epv), ch(s.perShare.epv, b.perShare.epv, "usd"), `NOPAT ${F.musd(s.nopat)} ÷ ${F.pct(s.wacc, 1)}`),
      tile("ROIC", "NOPAT ÷ invested capital = margin × scale", F.pct(s.roic), ch(s.roic, b.roic, "pp"), `vs ${F.pct(s.wacc, 0)} cost of capital`),
      tile("NOPAT margin", "NOPAT ÷ revenue", F.pct(s.margin), ch(s.margin, b.margin, "pp"), `revenue ${F.musd(s.revenue)}`),
      tile("Scale", "Revenue ÷ invested capital", F.mult(s.scale), ch(s.scale, b.scale, "x"), `IC ${F.musd(s.ic)}`),
    ]) +
    group("Our view", "--g-view", [
      tile("Value / share", "EPV + value of growth under our view − net debt, per share", F.usd(s.team.perShare), ch(s.team.perShare, b.team.perShare, "usd"), `growth ${F.pct(s.team.g, 1)} · ROIC ${F.pct(s.team.roic, 1)}`),
      tile("Upside vs price", "Our value ÷ price − 1", F.pctSigned(s.team.upside), ch(s.team.upside, b.team.upside, "pp"), s.team.upside >= 0 ? "price below our value" : "price above our value"),
      tile("Value of growth", "What our growth view is worth in total, vs what the market pays (MiVoG)", F.musd(s.team.vog), "&nbsp;", `market pays ${F.musd(s.mivog)}`),
    ]);
}

// ---------- input panel ----------
function inputTip(d) {
  const src = S.sources[d.key] || {};
  return `<div class="tip-h">${d.label}</div><div class="tip-kv"><span>Source</span><div>${F.esc(src.src || "")}</div>${src.row ? `<span>Row</span><div>${F.esc(src.row)}</div>` : ""}<span>Default</span><div>${fmtShow(d, S.defaults[d.key])}</div><span>Now</span><div>${fmtShow(d, S.inputs[d.key])}</div></div><div class="tip-sep"></div><div>${F.esc(d.help)}</div>`;
}
function renderPanel() {
  const groups = [...new Set(INPUTS.map((d) => d.group))];
  const tags = [["model", "Model"], ["market", "Market"], ["course", "Course"], ["team", "Team choice"], ["placeholder", "Placeholder"]];
  $("#panel").innerHTML = `
    <div class="panel-h">
      <div class="t"><b>Inputs</b><span class="badge">${INPUTS.length}</span><span class="r">every input in the model</span></div>
      <input class="search" id="in-search" placeholder="Find an input (press /): price, margin, WACC" value="${F.esc(S.query)}">
      <div class="legend-tags">${tags.map(([k, l]) => `<span class="tag ${k}">${l}</span>`).join("")}</div>
    </div>
    <div class="panel-tools"><button class="btn small" id="open-all">Open all</button><button class="btn small" id="collapse-all">Collapse all</button></div>
    ${groups.map((g) => {
      const items = INPUTS.filter((d) => d.group === g);
      const ph = items.filter((d) => S.sources[d.key]?.kind === "placeholder").length;
      return `<div class="grp ${S.open.has(g) ? "open" : ""}" data-g="${g}">
        <button class="grp-h"><b>${g}</b><span class="cnt">${items.length} input${items.length > 1 ? "s" : ""}${ph ? ` · ${ph} placeholder` : ""}</span><span class="pm">${S.open.has(g) ? "−" : "+"}</span></button>
        <div class="grp-b">${items.map((d) => {
          const v = S.inputs[d.key], def = S.defaults[d.key];
          let [lo, hi] = d.range(def); if (lo > hi) [lo, hi] = [hi, lo];
          lo = Math.min(lo, v); hi = Math.max(hi, v);
          const src = S.sources[d.key] || { kind: "model", text: "Model" };
          return `<div class="inp" data-key="${d.key}" data-label="${F.esc((d.label + " " + d.group).toLowerCase())}">
            <div class="inp-top"><label for="in-${d.key}">${d.label}</label><span class="info" data-tipkey="${d.key}">i</span>
              <input type="text" id="in-${d.key}" value="${fmtInput(d, v)}" inputmode="decimal" aria-label="${d.label}"><span class="small muted" style="width:34px">${d.unit}</span></div>
            <input type="range" min="${lo}" max="${hi}" step="${d.step}" value="${v}" aria-label="${d.label} slider">
            <div class="inp-meta"><span class="tag ${src.kind}">${src.text}</span><button class="rs" title="Reset to model value">↺ reset</button></div>
          </div>`;
        }).join("")}</div></div>`;
    }).join("")}`;

  $$("#panel .grp-h").forEach((h) => h.addEventListener("click", () => {
    const g = h.parentElement.dataset.g;
    S.open.has(g) ? S.open.delete(g) : S.open.add(g);
    h.parentElement.classList.toggle("open"); $(".pm", h).textContent = S.open.has(g) ? "−" : "+";
  }));
  $("#open-all").addEventListener("click", () => { groups.forEach((g) => S.open.add(g)); renderPanel(); });
  $("#collapse-all").addEventListener("click", () => { S.open.clear(); renderPanel(); });
  $("#in-search").addEventListener("input", (e) => { S.query = e.target.value; filterPanel(); });
  $$("#panel .inp").forEach((box) => {
    const key = box.dataset.key, def = INPUTS.find((d) => d.key === key);
    const range = $("input[type=range]", box), text = $("input[type=text]", box);
    range.addEventListener("input", () => { S.inputs[key] = +range.value; text.value = fmtInput(def, S.inputs[key]); scheduleUpdate(); });
    text.addEventListener("change", () => {
      const v = parseInput(def, text.value);
      if (v == null) { text.value = fmtInput(def, S.inputs[key]); return; }
      S.inputs[key] = v; if (v < +range.min) range.min = v; if (v > +range.max) range.max = v;
      range.value = v; text.value = fmtInput(def, v); update();
    });
    $(".rs", box).addEventListener("click", () => { S.inputs[key] = S.defaults[key]; syncPanel(); update(); });
  });
  filterPanel(); markChanged();
}
function filterPanel() {
  const q = S.query.trim().toLowerCase();
  $$("#panel .grp").forEach((g) => {
    let any = false;
    $$(".inp", g).forEach((b) => { const hit = !q || b.dataset.label.includes(q); b.classList.toggle("hidden", !hit); any ||= hit; });
    g.style.display = any ? "" : "none";
    if (q && any) g.classList.add("open");
  });
}
function syncPanel() {
  $$("#panel .inp").forEach((box) => {
    const key = box.dataset.key, def = INPUTS.find((d) => d.key === key);
    $("input[type=range]", box).value = S.inputs[key];
    $("input[type=text]", box).value = fmtInput(def, S.inputs[key]);
  });
  markChanged();
}
function markChanged() {
  $$("#panel .inp").forEach((box) => {
    const k = box.dataset.key;
    box.classList.toggle("changed", Math.abs(S.inputs[k] - S.defaults[k]) > 1e-9 * Math.max(1, Math.abs(S.defaults[k])));
  });
}

// ---------- render ----------
function renderHeader() {
  $$("#views button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === S.view)));
  $$("#tickers button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.t === S.ticker)));
  const e = S.cache[S.ticker];
  $("#data-note").dataset.tip = `Model: ${e.company.source.file} (extracted ${e.company.source.extracted})${e.latest ? ` · Prices: ${e.prices.source} to ${e.latest.date}` : " · Prices: not loaded"}${e.filings ? ` · Filings: SEC EDGAR, ${e.filings.updated.slice(0, 10)}` : ""}`;
  $("#baseline-note").textContent = `Baseline: ${S.baselineLabel}`;
}
function renderView() {
  hideTip();
  $("#layout").classList.toggle("no-panel", !WITH_PANEL.has(S.view));
  VIEWS[S.view]($("#view"), ctx());
}
function render() { renderHeader(); renderKpis(ctx()); renderView(); }

let raf = 0;
function scheduleUpdate() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => update()); }
function update() {
  markChanged();
  writeHash({ ticker: S.ticker, view: S.view, inputs: S.inputs, defaults: S.defaults });
  render();
}

async function selectTicker(t, view, inputPatch) {
  const e = await loadTicker(t);
  await Promise.all((e.meta.peers || []).map((p) => loadTicker(p).catch(() => null)));
  S.ticker = t;
  if (view) S.view = view;
  S.defaults = defaultsFor(e);
  S.sources = sourcesFor(e);
  S.inputs = { ...S.defaults, ...(inputPatch || {}) };
  S.baseline = { ...S.defaults }; S.baselineLabel = "model values";
  document.title = `${t} · Pitch Dashboard`;
  renderPanel();
  update();
}

// ---------- tooltips for anything with data-tip / data-tipkey ----------
function wireTips() {
  document.addEventListener("pointerover", (e) => {
    const k = e.target.closest("[data-tipkey]");
    const t = e.target.closest("[data-tip]");
    if (k) showTip(e, inputTip(INPUTS.find((d) => d.key === k.dataset.tipkey)));
    else if (t) showTip(e, F.esc(t.dataset.tip));
  });
  document.addEventListener("pointermove", (e) => {
    const k = e.target.closest("[data-tipkey]"), t = e.target.closest("[data-tip]");
    if (k) showTip(e, inputTip(INPUTS.find((d) => d.key === k.dataset.tipkey)));
    else if (t) showTip(e, F.esc(t.dataset.tip));
  });
  document.addEventListener("pointerout", (e) => { if (e.target.closest("[data-tip], [data-tipkey]")) hideTip(); });
}

// ---------- header actions ----------
function wire() {
  $$("#views button").forEach((b) => b.addEventListener("click", () => { S.view = b.dataset.view; update(); window.scrollTo({ top: 0 }); }));
  $("#btn-pin").addEventListener("click", () => { S.baseline = { ...S.inputs }; S.baselineLabel = `pinned ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`; render(); toast("Baseline pinned"); });
  $("#btn-reset").addEventListener("click", () => { S.inputs = { ...S.defaults }; S.baseline = { ...S.defaults }; S.baselineLabel = "model values"; syncPanel(); update(); toast("Reset to model values"); });
  $("#btn-share").addEventListener("click", async () => { toast((await copyText(location.href)) ? "Link copied" : "Copy failed: use the address bar"); });
  const menu = $("#menu-export");
  $("#btn-export").addEventListener("click", (e) => { e.stopPropagation(); menu.classList.toggle("open"); });
  document.addEventListener("click", (e) => {
    menu.classList.remove("open");
    const f = e.target.closest(".fold");
    if (f) { const card = f.closest(".card"); card.classList.toggle("folded"); f.textContent = card.classList.contains("folded") ? "▸" : "▾"; }
    const sn = e.target.closest("[data-folds]");
    if (sn) { const fold = sn.dataset.folds === "collapse"; $$("#view .card").forEach((cd) => { cd.classList.toggle("folded", fold); const b = $(".fold", cd); if (b) b.textContent = fold ? "▸" : "▾"; }); }
    const jump = e.target.closest("[data-jump]");
    if (jump) { e.preventDefault(); const el = document.getElementById(jump.dataset.jump); if (el) { el.classList.remove("folded"); el.scrollIntoView({ behavior: "smooth", block: "start" }); } }
  });
  $$("[data-export]").forEach((b) => b.addEventListener("click", () => doExport(b.dataset.export)));
  $("#btn-guide").addEventListener("click", () => $("#guide").showModal());
  $("#guide-close").addEventListener("click", closeGuide);
  $("#guide-start").addEventListener("click", () => { closeGuide(); S.view = "workbench"; update(); });
  $("#btn-present").addEventListener("click", openPresent);
  $("#p-exit").addEventListener("click", closePresent);
  $("#p-prev").addEventListener("click", () => step(-1));
  $("#p-next").addEventListener("click", () => step(1));
  document.addEventListener("keydown", (e) => {
    if (e.target.matches("input, textarea, select, [contenteditable=true]")) return;
    if (!$("#present").hidden) {
      if (e.key === "Escape") closePresent();
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); step(1); }
      if (e.key === "ArrowLeft") step(-1);
      return;
    }
    if (e.key === "/") { e.preventDefault(); if (!WITH_PANEL.has(S.view)) { S.view = "valuation"; update(); } $("#in-search")?.focus(); }
    if (/^[1-8]$/.test(e.key)) { S.view = VIEW_ORDER[+e.key - 1]; update(); }
    if (e.key === "p" || e.key === "P") openPresent();
  });
}
function closeGuide() { if ($("#guide-hide").checked) store.set("guide-hidden", true); $("#guide").close(); }

function doExport(kind) {
  const c = ctx(), s = c.scen, t = S.ticker;
  if (kind === "summary") {
    const txt = [
      `${c.company.name} (${t}) at ${F.usd(s.price)}`,
      `EV ${F.musd(s.ev)} = IC ${F.musd(s.ic)} + PV of competitive advantage ${F.musd(s.pvca)} + MiVoG ${F.musd(s.mivog)}`,
      `EPV ${F.musd(s.epv)} (${F.usd(s.perShare.epv)}/share) · MiVoG ${F.pct(s.mivogPct)} of EV`,
      `Market-implied growth (MiVoG% × WACC): ${F.pct(s.impliedGrowthRule)}`,
      s.impliedGrowth25 != null ? `Required NOPAT growth for ${c.inputs.duration} yrs at ${F.pct(c.inputs.teamRoic, 1)} ROIC: ${F.pct(s.impliedGrowth25)}` : `At ${F.pct(c.inputs.teamRoic, 1)} incremental ROIC no growth rate justifies the price (ROIC ≤ WACC).`,
      `ROIC ${F.pct(s.roic)} = ${F.pct(s.margin)} margin × ${F.mult(s.scale)} scale`,
      `Our view: growth ${F.pct(s.team.g)}, ROIC ${F.pct(s.team.roic, 1)} → ${F.usd(s.team.perShare)}/share (${F.pctSigned(s.team.upside)})`,
      `Scenario link: ${location.href}`,
    ].join("\n");
    copyText(txt).then((ok) => toast(ok ? "Summary copied" : "Copy failed"));
  }
  if (kind === "csv") {
    const cols = ["period", "date", "price", "shares", "ev", "revenue", "nopat", "ic", "wacc", "epv", "pvca", "mivog", "mivogPct", "impliedGrowthRule", "roic", "margin", "scale", "eva"];
    download(`${t}-history.csv`, [cols.join(",")].concat(c.hist.map((r) => cols.map((k) => r[k] ?? "").join(","))).join("\n"), "text/csv");
  }
  if (kind === "scenario") download(`${t}-scenario.json`, JSON.stringify({ ticker: t, inputs: S.inputs, outputs: s, link: location.href }, null, 1), "application/json");
  if (kind === "thesis") download(`${t}.json`, JSON.stringify(c.thesis || { ticker: t }, null, 1), "application/json");
}

// ---------- present mode ----------
let pIdx = 0, pList = [];
function openPresent() { pList = slides(ctx()); pIdx = 0; $("#present").hidden = false; showSlide(); }
function closePresent() { $("#present").hidden = true; hideTip(); render(); }
function step(d) { pIdx = Math.max(0, Math.min(pList.length - 1, pIdx + d)); showSlide(); }
function showSlide() {
  const c = ctx();
  $("#p-title").textContent = `${c.company.name} (${S.ticker})`;
  $("#p-n").textContent = `${pIdx + 1} / ${pList.length}`;
  pList[pIdx]($("#p-body"), c);
}

// ---------- boot ----------
(async function boot() {
  try { S.registry = await fetchJSON("data/companies.json"); }
  catch {
    $("#view").innerHTML = `<div class="empty">Could not load <code>data/companies.json</code>. If you opened <code>index.html</code> straight from disk, run <code>python3 -m http.server</code> in the folder and open <code>http://localhost:8000</code>.</div>`;
    return;
  }
  $("#tickers").innerHTML = S.registry.companies.map((c) => `<button data-t="${c.ticker}" data-tip="${F.esc(c.name)}"><i></i>${c.ticker}</button>`).join("");
  $$("#tickers button").forEach((b) => b.addEventListener("click", () => selectTicker(b.dataset.t)));
  wire(); wireTips();
  const h = readHash();
  const t = S.registry.companies.some((c) => c.ticker === h.t) ? h.t : S.registry.default;
  if (h.view && VIEWS[h.view]) S.view = h.view;
  await selectTicker(t, null, h.in);
  if (!store.get("guide-hidden") && !location.hash.includes("nog")) $("#guide").showModal();
  Promise.all(S.registry.companies.map((c) => loadTicker(c.ticker).catch(() => null))).then(() => { if (S.view === "watchlist") renderView(); });
})();
