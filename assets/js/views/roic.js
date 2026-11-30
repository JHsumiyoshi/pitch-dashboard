// ROIC — competitive advantage: ROIC = NOPAT margin × scale, excess returns, peers.
import { columns, lines, scatterRoic, legend } from "../charts.js";
import { card, secNav, $ } from "../ui.js";

export default function roic(root, c) {
  const { F, scen: s, col } = c;
  const h = c.hist.filter((r) => r.ok);
  const cats = h.map((r) => r.period);
  const yrsAbove = h.filter((r) => r.roic > r.wacc).length;
  const moat = c.thesis?.moat || {};
  const companies = [{ e: c.entry, color: col.c[0], focus: true }].concat(c.peers.map((p, i) => ({ e: p, color: col.c[i + 1] })));

  // align peer series on the focus company's periods (by label)
  const peerSeries = companies.map(({ e, color }) => {
    const map = Object.fromEntries(e.hist.filter((r) => r.ok).map((r) => [r.period, r.roic]));
    return { name: e.company.ticker, color, values: cats.map((p) => map[p] ?? null) };
  });

  root.innerHTML = `
  ${secNav([["r-dec", "ROIC = margin × scale"], ["r-eva", "Excess return"], ["r-sc", "Margin vs scale"], ["r-peer", "Peers"], ["r-moat", "Moat checklist"]])}
  <div class="grid" style="margin-top:14px">
    ${card({ id: "r-dec", eyebrow: `above WACC ${yrsAbove} of ${h.length} periods`, title: "ROIC vs cost of capital", sub: "A moat shows up as ROIC that stays above the cost of capital.", formula: "NOPAT ÷ IC", span: 4, body: `<div id="ch-roic"></div>` })}
    ${card({ title: "NOPAT margin", sub: "How much of each sales dollar is kept.", formula: "NOPAT ÷ Rev", span: 4, body: `<div id="ch-m"></div>` })}
    ${card({ title: "Scale", sub: "Sales generated per dollar of invested capital.", formula: "Rev ÷ IC", span: 4, body: `<div id="ch-s"></div>` })}
    ${card({ id: "r-eva", eyebrow: "EVA", title: "Excess return", sub: "NOPAT minus the capital charge. Positive bars are value created that year.", formula: "NOPAT − WACC × IC", span: 6, body: `<div id="ch-eva"></div>` })}
    ${card({ id: "r-sc", eyebrow: "latest period", title: "Where the returns come from", sub: "Each diagonal is one ROIC level, because ROIC = margin × scale. Log scales, so very different business models fit on one chart.", span: 6, body: `<div id="ch-sc"></div>` })}
    ${companies.length > 1 ? card({ id: "r-peer", eyebrow: "peers from data/companies.json", title: "ROIC vs peers", span: 12, body: legend(peerSeries.map((p) => ({ ...p, line: true }))) + `<div id="ch-peer"></div>` }) : ""}
    ${card({ id: "r-moat", eyebrow: "Competitive Advantage lecture", title: "Moat checklist", sub: "Written on the Thesis page, shown here next to the evidence.", span: 12, body: `
      <div class="moat">
        <div><h5>Customer captivity?</h5><div class="small ${moat.customerCaptivity ? "" : "muted"}">${F.esc(moat.customerCaptivity) || "Habit, search costs, switching costs…"}</div></div>
        <div><h5>Proprietary process?</h5><div class="small ${moat.proprietaryProcess ? "" : "muted"}">${F.esc(moat.proprietaryProcess) || "Technology, patents, know-how competitors cannot copy…"}</div></div>
        <div><h5>Scale?</h5><div class="small ${moat.scale ? "" : "muted"}">${F.esc(moat.scale) || "Fixed costs spread over a larger base, in a well-defined market…"}</div></div>
      </div>
      <p class="small muted" style="margin:10px 0 0">Evidence the lecture asks for: consistently superior ROIC (here ${yrsAbove}/${h.length} periods above WACC; latest ${F.pct(s.roic)}), concentrated and stable market share, few new entrants.</p>` })}
  </div>`;

  const waccLine = [{ value: h.at(-1).wacc, label: `WACC ${F.pct(h.at(-1).wacc, 0)}` }];
  lines($("#ch-roic", root), { categories: cats, series: [{ name: "ROIC", color: col.c[0], values: h.map((r) => r.roic) }], refLines: waccLine, yFormat: F.pctAxis, tipFormat: (v) => F.pct(v), labelFormat: (v) => F.pct(v), height: 200, yMin: 0 });
  lines($("#ch-m", root), { categories: cats, series: [{ name: "NOPAT margin", color: col.c[0], values: h.map((r) => r.margin) }], yFormat: F.pctAxis, tipFormat: (v) => F.pct(v), labelFormat: (v) => F.pct(v), height: 200, yMin: 0 });
  lines($("#ch-s", root), { categories: cats, series: [{ name: "Scale", color: col.c[0], values: h.map((r) => r.scale) }], yFormat: (v) => `${+v.toFixed(2)}×`, tipFormat: (v) => F.mult(v), labelFormat: (v) => F.mult(v), height: 200, yMin: 0 });
  columns($("#ch-eva", root), { categories: cats, series: [{ name: "EVA", color: col.pvca, values: h.map((r) => r.eva) }], yFormat: F.musdAxis, tipFormat: (v) => F.musd(v), labelFormat: (v) => F.musd(v), height: 230 });
  scatterRoic($("#ch-sc", root), {
    points: companies.map(({ e, color, focus }) => { const r = e.hist.filter((x) => x.ok).at(-1); return { label: e.company.ticker, x: r.scale, y: r.margin, color, focus, period: r.period }; }),
    isoValues: [0.05, 0.1, 0.2, 0.5, 1, 2], xFormat: (v) => `${+v.toFixed(2)}`, yFormat: (v) => F.pct(v, v < 0.01 ? 1 : 0), height: 300,
  });
  if (companies.length > 1) lines($("#ch-peer", root), { categories: cats, series: peerSeries, refLines: waccLine, yFormat: F.pctAxis, tipFormat: (v) => F.pct(v), labelFormat: (v) => F.pct(v), height: 240 });
}
