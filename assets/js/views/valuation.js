// Valuation — EV = Invested capital + PV of competitive advantage + MiVoG, over time.
import { columns, lines, legend } from "../charts.js";
import { card, secNav, $ } from "../ui.js";

export default function valuation(root, c) {
  const { F, M, scen: s, col } = c;
  const h = c.hist.filter((r) => r.ok);
  const cats = h.map((r) => r.period).concat(["Scenario"]);
  const att = M.evAttribution(h);
  const avg = h.reduce((a, r) => a + r.mivogPct, 0) / h.length;
  const comp = [
    { name: "Invested capital", color: col.ic, values: h.map((r) => r.ic).concat([s.ic]) },
    { name: "PV of competitive advantage", color: col.pvca, values: h.map((r) => r.pvca).concat([s.pvca]) },
    { name: "Market-implied value of growth", color: col.mivog, values: h.map((r) => r.mivog).concat([s.mivog]) },
  ];
  const ps = s.perShare;
  root.innerHTML = `
  ${secNav([["v-ev", "EV decomposed"], ["v-pct", "MiVoG % of EV"], ["v-ig", "Implied growth"], ["v-att", "What moved EV"], ["v-ps", "Per share"]])}
  <div class="grid" style="margin-top:14px">
    ${card({ id: "v-ev", eyebrow: `Valuation · ${c.company.ticker}`, title: "What the price pays for", sub: "Each column splits enterprise value into invested capital, PV of competitive advantage and market-implied value of growth. The last column is the live scenario from the input panel.", formula: "EV = IC + PVCA + MiVoG", span: 12,
      body: legend(comp) + `<div id="ch-ev"></div>`, foot: "EPV = IC + PVCA = NOPAT ÷ WACC. A negative PVCA (ROIC below WACC that year) is drawn below zero." })}
    ${card({ id: "v-pct", eyebrow: `average ${F.pct(avg)}`, title: "MiVoG as % of EV", sub: "How much of the price is a bet on growth.", span: 6, body: `<div id="ch-pct"></div>` })}
    ${card({ id: "v-ig", eyebrow: "course rule", title: "Market-implied growth rate", sub: "The growth the price assumes each year: MiVoG% × WACC.", formula: "MiVoG% × r", span: 6, body: `<div id="ch-ig"></div>` })}
    ${card({ id: "v-att", eyebrow: "ΔEV = ΔEPV + ΔMiVoG", title: "What moved enterprise value", sub: "Year-over-year change in EV split into change in earnings power (EPV) and change in expectations (MiVoG).", span: 7,
      body: legend([{ name: "Δ EPV (earnings power)", color: col.epv }, { name: "Δ MiVoG (expectations)", color: col.mivog }]) + `<div id="ch-att"></div>` })}
    ${card({ id: "v-ps", eyebrow: `at ${F.usd(s.price)} · ${F.int(s.shares)}m shares`, title: "Per share, live scenario", span: 5, body: `
      <table class="t"><tbody>
        <tr><td class="l"><span class="swatch" style="background:${col.ic}"></span>Invested capital</td><td>${F.usd(ps.ic)}</td><td class="muted">${F.pct(s.ic / s.ev)}</td></tr>
        <tr><td class="l"><span class="swatch" style="background:${col.pvca}"></span>PV of competitive advantage</td><td>${F.usd(ps.pvca)}</td><td class="muted">${F.pct(s.pvca / s.ev)}</td></tr>
        <tr><td class="l"><b>Earnings power value</b></td><td><b>${F.usd(ps.epv)}</b></td><td class="muted">${F.pct(s.epv / s.ev)}</td></tr>
        <tr><td class="l"><span class="swatch" style="background:${col.mivog}"></span>Market-implied value of growth</td><td>${F.usd(ps.mivog)}</td><td class="muted">${F.pct(s.mivogPct)}</td></tr>
        <tr><td class="l"><b>EV / share</b></td><td><b>${F.usd(ps.ev)}</b></td><td class="muted">100%</td></tr>
        <tr><td class="l">Less: net debt / share</td><td>${F.usd(-ps.netDebt)}</td><td></td></tr>
        <tr><td class="l"><b>Share price</b></td><td><b>${F.usd(s.price)}</b></td><td></td></tr>
      </tbody></table>` })}
  </div>`;

  columns($("#ch-ev", root), { categories: cats, series: comp, yFormat: F.musdAxis, tipFormat: (v) => F.musd(v), totalName: "Enterprise value", height: 280, labelFormat: (v) => F.musd(v, 1), labelIndices: [h.length - 1, cats.length - 1], aria: "Enterprise value decomposition by year" });
  columns($("#ch-pct", root), { categories: cats, series: [{ name: "MiVoG % of EV", color: col.mivog, values: h.map((r) => r.mivogPct).concat([s.mivogPct]) }], yFormat: F.pctAxis, tipFormat: (v) => F.pct(v), refLines: [{ value: avg, label: `avg ${F.pct(avg)}` }], labelFormat: (v) => F.pct(v), height: 220 });
  lines($("#ch-ig", root), { categories: cats, series: [{ name: "Implied growth", color: col.mivog, values: h.map((r) => r.impliedGrowthRule).concat([s.impliedGrowthRule]) }], yFormat: F.pctAxis, tipFormat: (v) => F.pct(v, 2), labelFormat: (v) => F.pct(v), height: 220 });
  columns($("#ch-att", root), {
    categories: att.map((a) => a.period), stacked: true, height: 240,
    series: [{ name: "Δ EPV", color: col.epv, values: att.map((a) => a.dEPV) }, { name: "Δ MiVoG", color: col.mivog, values: att.map((a) => a.dMiVoG) }],
    yFormat: F.musdAxis, tipFormat: (v) => F.musd(v), totalName: "Δ EV", labelLast: false,
  });
}
