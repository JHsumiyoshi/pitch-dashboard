// Present — projector-friendly sequence, one idea per slide, same live numbers.
import { columns, lines, legend } from "../charts.js";
import { statusChip, pathStatus, $ } from "../ui.js";
import growth from "./growth.js";

export function slides() {
  return [headline, decomposition, expectations, returns, growthSlide, eventPath];
}

function headline(root, c) {
  const { F, scen: s } = c;
  const t = c.thesis || {};
  const kp = (t.keyPoints || []).filter(Boolean);
  root.innerHTML = `<h2>${F.esc(t.recommendation || "Recommendation")} ${c.company.ticker} at ${F.usd(s.price)}</h2>
    <p class="lead">The price assumes <b>${F.pct(s.impliedGrowthRule)}</b> market-implied growth: ${F.pct(s.mivogPct)} of enterprise value is a bet on growth. Our view is worth <b>${F.usd(s.team.perShare)}</b> per share (${F.pctSigned(s.team.upside)}).</p>
    ${kp.length ? `<ol class="plain" style="font-size:20px">${kp.map((k) => `<li>${F.esc(k)}</li>`).join("")}</ol>` : `<div class="empty">Key points are written in the Thesis view.</div>`}`;
}

function decomposition(root, c) {
  const { F, scen: s, col } = c;
  const h = c.hist.filter((r) => r.ok);
  const series = [
    { name: "Invested capital", color: col.ic, values: h.map((r) => r.ic).concat([s.ic]) },
    { name: "PV of competitive advantage", color: col.pvca, values: h.map((r) => r.pvca).concat([s.pvca]) },
    { name: "Market-implied value of growth", color: col.mivog, values: h.map((r) => r.mivog).concat([s.mivog]) },
  ];
  root.innerHTML = `<h2>What the price pays for</h2><p class="lead">EV ${F.musd(s.ev)} = invested capital ${F.musd(s.ic)} + competitive advantage ${F.musd(s.pvca)} + growth ${F.musd(s.mivog)}.</p>${legend(series)}<div id="p-ch"></div>`;
  columns($("#p-ch", root), { categories: h.map((r) => r.period).concat(["Now"]), series, yFormat: F.musdAxis, tipFormat: (v) => F.musd(v), totalName: "EV", height: Math.max(360, window.innerHeight - 330), labelFormat: (v) => F.musd(v), labelIndices: [h.length] });
}

function expectations(root, c) {
  const { F, scen: s, col } = c;
  const h = c.hist.filter((r) => r.ok);
  const cats = h.map((r) => r.period).concat(["Now"]);
  root.innerHTML = `<h2>Expectations over time</h2><p class="lead">Market-implied growth = MiVoG% × WACC. Today ${F.pct(s.impliedGrowthRule)}.</p>
    <div class="grid"><div class="span-6"><div class="small muted">MiVoG as % of EV</div><div id="p-a"></div></div><div class="span-6"><div class="small muted">Market-implied growth rate</div><div id="p-b"></div></div></div>`;
  const hh = Math.max(320, window.innerHeight - 360);
  columns($("#p-a", root), { categories: cats, series: [{ name: "MiVoG % of EV", color: col.mivog, values: h.map((r) => r.mivogPct).concat([s.mivogPct]) }], yFormat: F.pctAxis, tipFormat: (v) => F.pct(v), labelFormat: (v) => F.pct(v), height: hh });
  lines($("#p-b", root), { categories: cats, series: [{ name: "Implied growth", color: col.mivog, values: h.map((r) => r.impliedGrowthRule).concat([s.impliedGrowthRule]) }], yFormat: F.pctAxis, tipFormat: (v) => F.pct(v, 2), labelFormat: (v) => F.pct(v), height: hh });
}

function returns(root, c) {
  const { F, scen: s, col } = c;
  const h = c.hist.filter((r) => r.ok);
  const cats = h.map((r) => r.period);
  root.innerHTML = `<h2>ROIC = margin × scale</h2><p class="lead">Latest ${F.pct(s.roic)} = ${F.pct(s.margin)} NOPAT margin × ${F.mult(s.scale)} scale, against a ${F.pct(s.wacc, 0)} cost of capital.</p>
    <div class="grid"><div class="span-4"><div class="small muted">ROIC</div><div id="p-r"></div></div><div class="span-4"><div class="small muted">NOPAT margin</div><div id="p-m"></div></div><div class="span-4"><div class="small muted">Scale</div><div id="p-s"></div></div></div>`;
  const hh = Math.max(300, window.innerHeight - 380);
  lines($("#p-r", root), { categories: cats, series: [{ name: "ROIC", color: col.c[0], values: h.map((r) => r.roic) }], refLines: [{ value: s.wacc, label: "WACC" }], yFormat: F.pctAxis, tipFormat: (v) => F.pct(v), labelFormat: (v) => F.pct(v), height: hh, yMin: 0 });
  lines($("#p-m", root), { categories: cats, series: [{ name: "Margin", color: col.c[0], values: h.map((r) => r.margin) }], yFormat: F.pctAxis, tipFormat: (v) => F.pct(v), labelFormat: (v) => F.pct(v), height: hh, yMin: 0 });
  lines($("#p-s", root), { categories: cats, series: [{ name: "Scale", color: col.c[0], values: h.map((r) => r.scale) }], yFormat: (v) => `${+v.toFixed(1)}×`, tipFormat: (v) => F.mult(v), labelFormat: (v) => F.mult(v), height: hh, yMin: 0 });
}

function growthSlide(root, c) {
  growth(root, c);
  root.querySelector(".sec-nav")?.remove();
  root.insertAdjacentHTML("afterbegin", "<h2>What growth does the price require?</h2>");
}

function eventPath(root, c) {
  const t = c.thesis || { eventPath: [] };
  root.innerHTML = `<h2>Event path and kill criteria</h2><p class="lead">What has to happen, and what would make us wrong.</p>
    <div class="pairs" style="font-size:17px"><div class="ph">Event path</div><div class="ph">Kill criteria</div>
    ${t.eventPath.map((it) => { const st = pathStatus(it, t.kpis || {}); return `<div>${statusChip(st.kind, st.label)}<div style="margin-top:6px">${c.F.esc(it.text)}</div></div><div>${st.kill.known ? statusChip(st.kill.hit ? "bad" : "good", st.kill.hit ? "Triggered" : "Not triggered") : ""}<div style="margin-top:6px">${c.F.esc(it.kill?.text || "")}</div></div>`; }).join("")}</div>`;
}
