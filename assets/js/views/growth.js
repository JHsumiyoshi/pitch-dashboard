// Growth — what growth does the price require, and what is our view worth?
// MiVoG = f(growth, duration, ROIC − WACC). Duration 25y, WACC 10% by course convention.
import { lines, heatmap, legend } from "../charts.js";
import { card, secNav, $ } from "../ui.js";

const G_GRID = [0, 0.02, 0.04, 0.06, 0.08, 0.10, 0.12, 0.14, 0.16, 0.18];

export default function growth(root, c) {
  const { F, M, scen: s, inputs: inp, col } = c;
  const h = c.hist.filter((r) => r.ok);
  const roicBase = inp.teamRoic;
  const r3 = (x) => Math.round(x * 10000) / 10000;
  const latestRoic = r3(h.at(-1).roic);
  const roics = [...new Set([0.10, 0.15, 0.20, 0.30, 0.40, 0.60, latestRoic, r3(roicBase)])].sort((a, b) => a - b)
    .filter((x, i, a) => i === 0 || x - a[i - 1] > 0.004 || x === r3(roicBase) || x === latestRoic);
  const gs = [...new Set(G_GRID.concat([r3(s.team.g)]))].sort((a, b) => a - b);
  const grid = M.growthGrid(inp, gs, roics);
  const nearest = (arr, v) => arr.reduce((bi, x, i) => (Math.abs(x - v) < Math.abs(arr[bi] - v) ? i : bi), 0);

  const nop = h.map((r) => r.nopat), rev = h.map((r) => r.revenue);
  const refs = [
    ["Required by price (25y)", s.impliedGrowth25],
    ["Course rule (MiVoG% × r)", s.impliedGrowthRule],
    ["Our view", s.team.g],
    ["NOPAT CAGR 3y", M.cagr(nop, 3)], ["NOPAT CAGR 5y", M.cagr(nop, 5)], ["NOPAT CAGR 10y", M.cagr(nop, 10)],
    ["Revenue CAGR 3y", M.cagr(rev, 3)], ["Revenue CAGR 5y", M.cagr(rev, 5)], ["Revenue CAGR 10y", M.cagr(rev, 10)],
  ].filter(([, v]) => v != null);

  // year-by-year NOPAT path for our view vs its present value (the "slices" from the lecture)
  const years = Array.from({ length: inp.duration }, (_, i) => i + 1);
  const path = years.map((t) => s.nopat * Math.pow(1 + s.team.g, t - 1));
  const pv = path.map((n, i) => n / Math.pow(1 + inp.wacc, i + 1));

  const ans = s.impliedGrowth25 != null
    ? `To justify <b>${F.usd(s.price)}</b>, ${c.company.ticker} must grow NOPAT about <span class="em"><b>${F.pct(s.impliedGrowth25)}</b> a year for ${inp.duration} years</span>, reinvesting at a <b>${F.pct(roicBase, 1)}</b> incremental ROIC.`
    : `At a <b>${F.pct(roicBase, 0)}</b> incremental ROIC (not above the ${F.pct(inp.wacc, 0)} WACC) growth destroys value, so <span class="em"><b>no growth rate justifies ${F.usd(s.price)}</b></span>. The price only makes sense if returns on new capital rise.`;
  const verdict = s.team.upside >= 0 ? "above" : "below";

  root.innerHTML = `
  ${secNav([["g-ans", "The answer"], ["g-heat", "Growth × ROIC grid"], ["g-ref", "Reality check"], ["g-path", "Growth path"]])}
  <div class="grid" style="margin-top:14px">
    ${card({ id: "g-ans", eyebrow: `duration ${inp.duration} yrs · WACC ${F.pct(inp.wacc, 1)}`, title: "What growth does the price require?", sub: "Growth is valuable only when ROIC beats the cost of capital. Change “Our NOPAT growth” and “Our incremental ROIC” in the Team view inputs, or click a cell in the grid.", span: 12, body: `
      <div style="margin-bottom:8px"><span class="formula-line p">MiVoG = EV − EPV = ${F.musd(s.mivog)}</span><span class="formula-line g">value of growth = f(g, ROIC − WACC, ${inp.duration} yrs)</span><span class="formula-line o">course rule: MiVoG% × r = ${F.pct(s.impliedGrowthRule)}</span></div>
      <p class="answer">${ans}</p>
      <p class="answer">Our view, <b>${F.pct(s.team.g)}</b> growth at <b>${F.pct(s.team.roic, 1)}</b> ROIC, is worth <b>${F.usd(s.team.perShare)}</b> per share, ${F.pctSigned(s.team.upside)} ${verdict} the price.</p>` })}
    ${card({ id: "g-heat", eyebrow: "value per share", title: "Growth × ROIC grid", sub: `Blue cells are worth more than ${F.usd(s.price)}, vermilion cells less. Dashed outline: closest to the price in each row (none where no growth rate reaches it). Solid outline: our view.`, span: 12, body: `<div id="ch-heat"></div>` })}
    ${card({ id: "g-ref", eyebrow: "required vs delivered", title: "Is the required growth realistic?", sub: "Required and assumed growth next to what the company has actually delivered.", span: 6, body: `<div id="ch-ref"></div>`, foot: "CAGRs run from the latest period back n periods. A depressed base year inflates them." })}
    ${card({ id: "g-path", eyebrow: "PV slices", title: "Growth path under our view", sub: "Annual NOPAT and its present value. When g > r each year's slice is worth more than the last.", span: 6,
      body: legend([{ name: "Annual NOPAT", color: col.c[0], line: true }, { name: "PV of that year", color: col.c[1], line: true }]) + `<div id="ch-path"></div>` })}
  </div>`;

  // heatmap
  const pivot = s.price;
  const maxDev = Math.max(...grid.flat().map((v) => Math.abs(Math.log(Math.max(v, 0.01) / pivot)))) || 1;
  const colorFor = (v) => {
    const t = Math.min(1, Math.abs(Math.log(Math.max(v, 0.01) / pivot)) / Math.min(maxDev, Math.log(3)));
    const rgb = v >= pivot ? col.divPos : col.divNeg;
    return t < 0.06 ? col.divMid : `rgba(${rgb}, ${0.12 + 0.78 * t})`;
  };
  const marks = roics.map((_, i) => (Math.min(...grid[i]) <= pivot && Math.max(...grid[i]) >= pivot ? { r: i, c: nearest(grid[i], pivot), kind: "market" } : null)).filter(Boolean);
  const ti = roics.findIndex((x) => Math.abs(x - r3(s.team.roic)) < 1e-6);
  const tj = gs.findIndex((g) => Math.abs(g - r3(s.team.g)) < 1e-6);
  if (ti >= 0 && tj >= 0) marks.push({ r: ti, c: tj, kind: "team" });
  heatmap($("#ch-heat", root), {
    rows: roics, cols: gs, values: grid,
    rowFormat: (r) => (r === latestRoic ? `latest ${F.pct(r, 1)}` : F.pct(r, r * 100 % 1 ? 1 : 0)), colFormat: (g) => F.pct(g, Math.round(g * 1000) % 10 ? 1 : 0), cellFormat: (v) => (v >= 1000 ? `$${Math.round(v)}` : F.usd(v, v >= 100 ? 0 : 1)),
    rowTitle: "Incremental ROIC", colTitle: `NOPAT growth per year, held ${inp.duration} years →`,
    color: colorFor, ink: (v) => (Math.abs(Math.log(Math.max(v, 0.01) / pivot)) / Math.min(maxDev, Math.log(3)) > 0.6 ? "light" : "dark"), marks,
    tip: (i, j, v) => `<div class="tip-h">g ${F.pct(gs[j], 1)} · ROIC ${F.pct(roics[i], 0)}</div><div class="tip-row"><i class="none"></i><span>Value / share</span><b>${F.usd(v)}</b></div><div class="tip-row"><i class="none"></i><span>vs price</span><b>${F.pctSigned(v / pivot - 1)}</b></div><div class="small muted" style="margin-top:4px">Click to set as our view</div>`,
    onCell: (i, j) => c.set({ teamGrowth: gs[j], teamRoic: roics[i] }),
    aria: "Value per share by growth rate and ROIC",
  });

  // horizontal bars in HTML: long labels stay readable
  const KEY = new Set(["Required by price (25y)", "Course rule (MiVoG% × r)", "Our view"]);
  const vmax = Math.max(...refs.map(([, v]) => Math.abs(v)), 0.01);
  const hasNeg = refs.some(([, v]) => v < 0);
  $("#ch-ref", root).innerHTML = `<div class="hbars">${refs.map(([n, v], i) => {
    const w = (Math.abs(v) / vmax) * (hasNeg ? 50 : 100);
    const left = hasNeg ? (v < 0 ? 50 - w : 50) : 0;
    return `<div class="hb ${KEY.has(n) ? "key" : ""}" title="${n}: ${F.pct(v, 2)}"><span class="hb-l">${n}</span><span class="hb-t">${hasNeg ? '<i class="hb-z"></i>' : ""}<i class="hb-b" style="left:${left}%;width:${w}%;border-radius:${v < 0 ? "4px 0 0 4px" : "0 4px 4px 0"};background:${KEY.has(n) ? col.mivog : col.axis}"></i></span><span class="hb-v">${F.pct(v)}</span></div>`;
  }).join("")}</div>`;
  lines($("#ch-path", root), {
    categories: years.map((y) => `Y${y}`), height: 230,
    series: [{ name: "Annual NOPAT", color: col.c[0], values: path }, { name: "PV of that year", color: col.c[1], values: pv }],
    yFormat: F.musdAxis, tipFormat: (v) => F.musd(v), labelFormat: (v) => F.musd(v),
  });
}
