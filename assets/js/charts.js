// charts.js — small SVG chart library (no dependencies).
// Specs follow the dataviz rules used for this project: bars ≤ 24px with 4px rounded
// data-ends square at the baseline, 2px surface gaps between stacked segments, 2px lines,
// ≥ 8px markers with a surface ring, hairline recessive grid, one y-axis only,
// hover tooltip on every chart.

const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
};
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

// ---------- tooltip (one shared element) ----------
let tipEl;
function tip() {
  if (!tipEl) {
    tipEl = document.createElement("div");
    tipEl.className = "viz-tip";
    tipEl.setAttribute("role", "status");
    document.body.appendChild(tipEl);
  }
  return tipEl;
}
export function showTip(evt, html) {
  const t = tip();
  t.innerHTML = html;
  t.style.display = "block";
  const pad = 14, r = t.getBoundingClientRect();
  let x = evt.clientX + pad, y = evt.clientY + pad;
  if (x + r.width > window.innerWidth - 8) x = evt.clientX - r.width - pad;
  if (y + r.height > window.innerHeight - 8) y = evt.clientY - r.height - pad;
  t.style.left = `${x}px`;
  t.style.top = `${y}px`;
}
export function hideTip() { if (tipEl) tipEl.style.display = "none"; }

const tipRow = (color, name, value) =>
  `<div class="tip-row">${color ? `<i style="background:${color}"></i>` : "<i class='none'></i>"}<span>${name}</span><b>${value}</b></div>`;

// ---------- scales ----------
export function niceTicks(min, max, count = 5) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const err = step0 / mag;
  const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(12));
  return { lo, hi, ticks };
}
const linear = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);

function frameSvg(host, height, margin) {
  host.innerHTML = "";
  const width = Math.max(260, host.clientWidth || 560);
  const svg = el("svg", { width, height, viewBox: `0 0 ${width} ${height}`, class: "viz", role: "img" }, host);
  return { svg, width, height, x0: margin.left, x1: width - margin.right, y0: height - margin.bottom, y1: margin.top };
}

function yAxis(svg, f, ticks, y, fmt) {
  const g = el("g", { class: "axis y" }, svg);
  ticks.forEach((t) => {
    const yy = Math.round(y(t)) + 0.5;
    el("line", { x1: f.x0, x2: f.x1, y1: yy, y2: yy, class: t === 0 ? "baseline" : "grid" }, g);
    const tx = el("text", { x: f.x0 - 8, y: yy, "text-anchor": "end", "dominant-baseline": "middle" }, g);
    tx.textContent = fmt(t);
  });
}

function xLabels(svg, f, cats, xc, every = 1) {
  const g = el("g", { class: "axis x" }, svg);
  const n = cats.length;
  const idx = [];
  for (let i = 0; i < n; i++) if (i % every === 0) idx.push(i);
  // always label the last category; drop a neighbour that would collide with it
  const minGap = Math.max(34, (String(cats[n - 1]).length + 1) * 6.5);
  while (idx.length && idx[idx.length - 1] !== n - 1 && xc(n - 1) - xc(idx[idx.length - 1]) < minGap) idx.pop();
  if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
  idx.forEach((i) => {
    const t = el("text", { x: xc(i), y: f.y0 + 18, "text-anchor": "middle" }, g);
    t.textContent = cats[i];
  });
}

function refLine(svg, f, y, r) {
  const yy = Math.round(y(r.value)) + 0.5;
  el("line", { x1: f.x0, x2: f.x1, y1: yy, y2: yy, class: "ref" }, svg);
  if (r.label) {
    const t = el("text", { x: f.x0 + 4, y: yy - 5, "text-anchor": "start", class: "ref-label" }, svg);
    t.textContent = r.label;
  }
}

// rounded data-end, square at the baseline. up=true → rounded top.
function barPath(x, yTop, w, yBot, up, radius = 4) {
  const h = Math.abs(yBot - yTop);
  const r = Math.min(radius, w / 2, h);
  if (h <= 0.5) return "";
  if (up) {
    return `M${x},${yBot}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + w - r}Q${x + w},${yTop} ${x + w},${yTop + r}V${yBot}Z`;
  }
  // rounded bottom (negative bar): yTop is baseline side
  return `M${x},${yTop}V${yBot - r}Q${x},${yBot} ${x + r},${yBot}H${x + w - r}Q${x + w},${yBot} ${x + w},${yBot - r}V${yTop}Z`;
}

function observe(host, draw) {
  draw();
  if (host._ro) host._ro.disconnect();
  let w = host.clientWidth;
  host._ro = new ResizeObserver(() => { if (Math.abs(host.clientWidth - w) > 4) { w = host.clientWidth; draw(); } });
  host._ro.observe(host);
}

// ---------- column chart (stacked, with negative values allowed) ----------
/**
 * opts: { categories, series:[{name,color,values}], stacked=true, height, yFormat,
 *         tipFormat, refLines:[{value,label}], labelLast, totalLabel, highlightLast }
 */
export function columns(host, opts) {
  observe(host, () => drawColumns(host, opts));
}
function drawColumns(host, o) {
  const fmt = o.yFormat || ((v) => v);
  const tfmt = o.tipFormat || fmt;
  const f = frameSvg(host, o.height || 240, { top: 18, right: 12, bottom: 28, left: o.left || 52 });
  const n = o.categories.length;
  const stacked = o.stacked !== false;
  let lo = 0, hi = 0;
  for (let i = 0; i < n; i++) {
    if (stacked) {
      let p = 0, m = 0;
      o.series.forEach((s) => { const v = s.values[i]; if (isNum(v)) (v >= 0 ? (p += v) : (m += v)); });
      hi = Math.max(hi, p); lo = Math.min(lo, m);
    } else {
      o.series.forEach((s) => { const v = s.values[i]; if (isNum(v)) { hi = Math.max(hi, v); lo = Math.min(lo, v); } });
    }
  }
  (o.refLines || []).forEach((r) => { hi = Math.max(hi, r.value); lo = Math.min(lo, r.value); });
  const { lo: dlo, hi: dhi, ticks } = niceTicks(lo, hi, 4);
  const y = linear(dlo, dhi, f.y0, f.y1);
  yAxis(f.svg, f, ticks, y, fmt);
  const band = (f.x1 - f.x0) / n;
  const groupW = stacked ? Math.min(24, band * 0.62) : Math.min(o.series.length * 16 + (o.series.length - 1) * 2, band * 0.78);
  const subW = stacked ? groupW : Math.min(16, (groupW - (o.series.length - 1) * 2) / o.series.length);
  const xc = (i) => f.x0 + band * (i + 0.5);
  const labs = o.categories.map(o.xLabel || ((x) => x));
  const lw = Math.max(...labs.map((l) => String(l).length)) * 6.5 + 14;
  const every = Math.ceil(n / Math.max(1, Math.floor((f.x1 - f.x0) / Math.max(46, lw))));
  xLabels(f.svg, f, labs, xc, every);
  const marks = el("g", {}, f.svg);
  const cols = [];
  for (let i = 0; i < n; i++) {
    const g = el("g", { class: "col" }, marks);
    cols.push(g);
    if (stacked) {
      const pos = o.series.map((s, k) => ({ v: s.values[i], k })).filter((d) => isNum(d.v) && d.v > 0);
      const neg = o.series.map((s, k) => ({ v: s.values[i], k })).filter((d) => isNum(d.v) && d.v < 0);
      const draw = (arr, up) => {
        let base = 0;
        arr.forEach((d, j) => {
          const a = base, b = base + d.v; base = b;
          let yA = y(a), yB = y(b);
          if (j > 0) yA += up ? -1 : 1; // half of the 2px gap on each side
          if (j < arr.length - 1) yB += up ? 1 : -1;
          const top = up ? yB : yA, bot = up ? yA : yB;
          const isEnd = j === arr.length - 1;
          const x = xc(i) - groupW / 2;
          if (isEnd) el("path", { d: barPath(x, top, groupW, bot, up), fill: o.series[d.k].color }, g);
          else el("rect", { x, y: top, width: groupW, height: Math.max(0, bot - top), fill: o.series[d.k].color }, g);
        });
      };
      draw(pos, true); draw(neg, false);
    } else {
      o.series.forEach((s, k) => {
        const v = s.values[i]; if (!isNum(v)) return;
        const x = xc(i) - groupW / 2 + k * (subW + 2);
        const up = v >= 0;
        el("path", { d: up ? barPath(x, y(v), subW, y(0), true) : barPath(x, y(0), subW, y(v), false), fill: s.color }, g);
      });
    }
    if (o.highlight && o.highlight.includes(i)) g.classList.add("hl");
  }
  (o.refLines || []).forEach((r) => refLine(f.svg, f, y, r));
  // selective labels: total (or single value) on the last column / listed indices
  const labelIdx = o.labelIndices || (o.labelLast !== false ? [n - 1] : []);
  labelIdx.forEach((i) => {
    let total = 0, any = false;
    o.series.forEach((s) => { if (isNum(s.values[i])) { total += s.values[i]; any = true; } });
    if (!any) return;
    const v = stacked ? total : o.series[0].values[i];
    const ytop = stacked ? y(sumPos(o.series, i)) : y(Math.max(0, v));
    const t = el("text", { x: xc(i), y: ytop - 6, "text-anchor": "middle", class: "val-label" }, f.svg);
    t.textContent = (o.labelFormat || fmt)(v);
  });
  // hover
  const hit = el("g", {}, f.svg);
  for (let i = 0; i < n; i++) {
    const r = el("rect", { x: f.x0 + band * i, y: f.y1, width: band, height: f.y0 - f.y1, class: "hit" }, hit);
    r.addEventListener("pointermove", (e) => {
      cols.forEach((c, j) => c.classList.toggle("dim", j !== i));
      let rows = o.series.map((s) => tipRow(s.color, s.name, isNum(s.values[i]) ? tfmt(s.values[i]) : "—")).join("");
      if (stacked && o.series.length > 1 && o.totalName) {
        let t = 0; o.series.forEach((s) => { if (isNum(s.values[i])) t += s.values[i]; });
        rows += `<div class="tip-sep"></div>` + tipRow(null, o.totalName, tfmt(t));
      }
      if (o.tipExtra) rows += o.tipExtra(i);
      showTip(e, `<div class="tip-h">${o.categories[i]}</div>${rows}`);
    });
    r.addEventListener("pointerleave", () => { cols.forEach((c) => c.classList.remove("dim")); hideTip(); });
  }
  f.svg.setAttribute("aria-label", o.aria || "column chart");
}
const sumPos = (series, i) => series.reduce((a, s) => a + (isNum(s.values[i]) && s.values[i] > 0 ? s.values[i] : 0), 0);

// ---------- line chart ----------
/**
 * opts: { categories, series:[{name,color,values,dash?}], height, yFormat, refLines,
 *         endLabels=true, yMin, yMax, tipFormat, every }
 */
export function lines(host, opts) {
  observe(host, () => drawLines(host, opts));
}
function drawLines(host, o) {
  const fmt = o.yFormat || ((v) => v);
  const tfmt = o.tipFormat || fmt;
  const right = o.endLabels === false ? 14 : 58;
  const f = frameSvg(host, o.height || 220, { top: 18, right, bottom: 28, left: o.left || 52 });
  const n = o.categories.length;
  let lo = Infinity, hi = -Infinity;
  o.series.forEach((s) => s.values.forEach((v) => { if (isNum(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }));
  (o.refLines || []).forEach((r) => { lo = Math.min(lo, r.value); hi = Math.max(hi, r.value); });
  if (o.yMin != null) lo = Math.min(lo, o.yMin);
  if (o.yMax != null) hi = Math.max(hi, o.yMax);
  if (!isFinite(lo)) { lo = 0; hi = 1; }
  const { lo: dlo, hi: dhi, ticks } = niceTicks(lo, hi, 4);
  const y = linear(dlo, dhi, f.y0, f.y1);
  yAxis(f.svg, f, ticks.filter((t) => t >= dlo && t <= dhi), y, fmt);
  const xc = n === 1 ? () => (f.x0 + f.x1) / 2 : (i) => f.x0 + ((f.x1 - f.x0) * i) / (n - 1);
  const labs = o.categories.map(o.xLabel || ((x) => x));
  const lw = Math.max(...labs.map((l) => String(l).length)) * 6.5 + 18;
  const every = o.every || Math.ceil(n / Math.max(1, Math.floor((f.x1 - f.x0) / Math.max(56, lw))));
  xLabels(f.svg, f, labs, xc, every);
  (o.refLines || []).forEach((r) => refLine(f.svg, f, y, r));
  const ends = [];
  o.series.forEach((s) => {
    let d = "", pen = false;
    s.values.forEach((v, i) => {
      if (!isNum(v)) { pen = false; return; }
      d += `${pen ? "L" : "M"}${xc(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true;
    });
    el("path", { d, class: "line", stroke: s.color, "stroke-dasharray": s.dash || null }, f.svg);
    let li = -1; s.values.forEach((v, i) => { if (isNum(v)) li = i; });
    if (li >= 0) ends.push({ s, i: li, v: s.values[li] });
  });
  ends.forEach(({ s, i, v }) => el("circle", { cx: xc(i), cy: y(v), r: 4, fill: s.color, class: "dot" }, f.svg));
  if (o.endLabels !== false) {
    // place end labels; avoid stacking: if two collide, keep the first and drop the other to the tooltip
    const placed = [];
    ends.sort((a, b) => y(a.v) - y(b.v)).forEach(({ s, i, v }) => {
      const yy = y(v);
      if (placed.some((p) => Math.abs(p - yy) < 13)) return;
      placed.push(yy);
      const t = el("text", { x: xc(i) + 8, y: yy, "dominant-baseline": "middle", class: "val-label" }, f.svg);
      t.textContent = (o.labelFormat || fmt)(v);
    });
  }
  // crosshair hover
  const cross = el("line", { y1: f.y1, y2: f.y0, class: "cross", visibility: "hidden" }, f.svg);
  const hov = el("g", {}, f.svg);
  const hit = el("rect", { x: f.x0 - 6, y: f.y1, width: f.x1 - f.x0 + 12, height: f.y0 - f.y1, class: "hit" }, f.svg);
  hit.addEventListener("pointermove", (e) => {
    const pt = f.svg.getBoundingClientRect();
    const px = e.clientX - pt.left;
    const i = n === 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((px - f.x0) / (f.x1 - f.x0)) * (n - 1))));
    cross.setAttribute("x1", xc(i)); cross.setAttribute("x2", xc(i)); cross.setAttribute("visibility", "visible");
    hov.innerHTML = "";
    o.series.forEach((s) => { const v = s.values[i]; if (isNum(v)) el("circle", { cx: xc(i), cy: y(v), r: 4, fill: s.color, class: "dot" }, hov); });
    const rows = o.series.map((s) => tipRow(s.color, s.name, isNum(s.values[i]) ? tfmt(s.values[i]) : "—")).join("");
    showTip(e, `<div class="tip-h">${o.categories[i]}</div>${rows}${o.tipExtra ? o.tipExtra(i) : ""}`);
  });
  hit.addEventListener("pointerleave", () => { cross.setAttribute("visibility", "hidden"); hov.innerHTML = ""; hideTip(); });
  f.svg.setAttribute("aria-label", o.aria || "line chart");
}

// ---------- scatter: margin vs scale, iso-ROIC curves, log–log ----------
/** opts: { points:[{label,x,y,color,focus}], isoValues:[0.1,...], height, xFormat, yFormat } */
export function scatterRoic(host, opts) {
  observe(host, () => drawScatter(host, opts));
}
function drawScatter(host, o) {
  const f = frameSvg(host, o.height || 300, { top: 24, right: 16, bottom: 40, left: 56 });
  const clipId = "clip" + Math.random().toString(36).slice(2, 8);
  el("rect", { x: f.x0, y: f.y1, width: f.x1 - f.x0, height: f.y0 - f.y1 }, el("clipPath", { id: clipId }, el("defs", {}, f.svg)));
  const pts = o.points.filter((p) => p.x > 0 && p.y > 0);
  const lx = pts.map((p) => Math.log10(p.x)), ly = pts.map((p) => Math.log10(p.y));
  const xlo = Math.floor(Math.min(...lx, 0) * 2) / 2 - 0.1, xhi = Math.ceil(Math.max(...lx, 0.5) * 2) / 2 + 0.1;
  const ylo = Math.floor(Math.min(...ly, -2) * 2) / 2, yhi = Math.ceil(Math.max(...ly, -0.7) * 2) / 2;
  const X = linear(xlo, xhi, f.x0, f.x1), Y = linear(ylo, yhi, f.y0, f.y1);
  const g = el("g", { class: "axis" }, f.svg);
  const decades = (a, b) => { const out = []; for (let e = Math.floor(a); e <= Math.ceil(b); e++) [1, 2, 5].forEach((m) => { const v = m * 10 ** e; if (Math.log10(v) >= a && Math.log10(v) <= b) out.push(v); }); return out; };
  decades(ylo, yhi).forEach((v) => {
    const yy = Math.round(Y(Math.log10(v))) + 0.5;
    el("line", { x1: f.x0, x2: f.x1, y1: yy, y2: yy, class: "grid" }, g);
    el("text", { x: f.x0 - 8, y: yy, "text-anchor": "end", "dominant-baseline": "middle" }, g).textContent = o.yFormat(v);
  });
  decades(xlo, xhi).forEach((v) => {
    const xx = Math.round(X(Math.log10(v))) + 0.5;
    el("line", { x1: xx, x2: xx, y1: f.y1, y2: f.y0, class: "grid" }, g);
    el("text", { x: xx, y: f.y0 + 18, "text-anchor": "middle" }, g).textContent = o.xFormat(v);
  });
  el("text", { x: (f.x0 + f.x1) / 2, y: f.height - 4, "text-anchor": "middle", class: "axis-title" }, f.svg).textContent = "Scale = Revenue / Invested capital (log)";
  el("text", { x: f.x0 - 8, y: f.y1 - 12, class: "axis-title", "text-anchor": "start" }, f.svg).textContent = "NOPAT margin (log)";
  // iso-ROIC lines: margin = ROIC / scale → straight lines in log–log (clipped to the plot)
  const isoG = el("g", { "clip-path": `url(#${clipId})` }, f.svg);
  (o.isoValues || []).forEach((r) => {
    const lr = Math.log10(r);
    el("line", { x1: X(xlo), y1: Y(lr - xlo), x2: X(xhi), y2: Y(lr - xhi), class: "iso" }, isoG);
    // label at the lower-right end of the visible segment
    let lx = xhi, ly = lr - xhi;
    if (ly < ylo) { ly = ylo; lx = lr - ylo; }
    if (lx < xlo + 0.15 || lx > xhi || lr - xlo < ylo) return;
    el("text", { x: X(lx) - 6, y: Y(ly) - 6, "text-anchor": "end", class: "iso-label" }, isoG).textContent = `ROIC ${Math.round(r * 100)}%`;
  });
  pts.forEach((p) => {
    const cx = X(Math.log10(p.x)), cy = Y(Math.log10(p.y));
    const c = el("circle", { cx, cy, r: p.focus ? 6 : 5, fill: p.color, class: "dot" }, f.svg);
    el("text", { x: cx + 9, y: cy, "dominant-baseline": "middle", class: "pt-label" + (p.focus ? " focus" : "") }, f.svg).textContent = p.label;
    const h = el("circle", { cx, cy, r: 14, class: "hit" }, f.svg);
    h.addEventListener("pointermove", (e) => showTip(e, `<div class="tip-h">${p.label} · ${p.period}</div>${tipRow(p.color, "NOPAT margin", o.yFormat(p.y))}${tipRow(null, "Scale", o.xFormat(p.x) + "×")}${tipRow(null, "ROIC", o.yFormat(p.x * p.y))}`));
    h.addEventListener("pointerleave", hideTip);
  });
  f.svg.setAttribute("aria-label", "NOPAT margin versus scale, with ROIC contours");
}

// ---------- heatmap (diverging around a midpoint) ----------
/** opts: { rows, cols, values[r][c], mid, rowFormat, colFormat, cellFormat, color(v), marks:[{r,c,kind}], rowTitle, colTitle, onCell } */
export function heatmap(host, opts) {
  observe(host, () => drawHeat(host, opts));
}
function drawHeat(host, o) {
  const R = o.rows.length, C = o.cols.length;
  const width = Math.max(300, host.clientWidth || 560);
  const left = 84, top = 40, cellH = 30;
  const cellW = Math.min(76, (width - left - 8) / C);
  const height = top + R * cellH + 30;
  host.innerHTML = "";
  const svg = el("svg", { width, height, viewBox: `0 0 ${width} ${height}`, class: "viz heat", role: "img", "aria-label": o.aria || "heatmap" }, host);
  el("text", { x: left, y: 14, class: "axis-title" }, svg).textContent = o.colTitle;
  el("text", { x: 0, y: top - 8, "text-anchor": "start", class: "axis-title" }, svg).textContent = o.rowTitle;
  o.cols.forEach((c, j) => { el("text", { x: left + cellW * (j + 0.5), y: top + R * cellH + 18, "text-anchor": "middle", class: "tick" }, svg).textContent = o.colFormat(c); });
  o.rows.forEach((r, i) => {
    el("text", { x: left - 8, y: top + cellH * (i + 0.5), "text-anchor": "end", "dominant-baseline": "middle", class: "tick" }, svg).textContent = o.rowFormat(r);
    o.cols.forEach((c, j) => {
      const v = o.values[i][j];
      const x = left + cellW * j, yy = top + cellH * i;
      const fill = o.color(v);
      el("rect", { x: x + 1, y: yy + 1, width: cellW - 2, height: cellH - 2, rx: 3, fill }, svg);
      el("text", { x: x + cellW / 2, y: yy + cellH / 2, "text-anchor": "middle", "dominant-baseline": "middle", class: "cell " + o.ink(v) }, svg).textContent = o.cellFormat(v);
      const h = el("rect", { x, y: yy, width: cellW, height: cellH, class: "hit" }, svg);
      h.addEventListener("pointermove", (e) => showTip(e, o.tip(i, j, v)));
      h.addEventListener("pointerleave", hideTip);
      if (o.onCell) { h.style.cursor = "pointer"; h.addEventListener("click", () => o.onCell(i, j)); }
    });
  });
  (o.marks || []).forEach((m) => {
    const x = left + cellW * m.c, yy = top + cellH * m.r;
    el("rect", { x: x + 1, y: yy + 1, width: cellW - 2, height: cellH - 2, rx: 3, class: "heat-mark " + m.kind }, svg);
  });
}

// ---------- legend (HTML) ----------
export function legend(items) {
  return `<div class="legend">${items.map((i) => `<span class="lg"><i class="${i.line ? "ln" : ""}" style="background:${i.color}"></i>${i.name}</span>`).join("")}</div>`;
}
