// Inputs — audit table: every input, its source, how far it moved, and what it moves.
import { $, $$ } from "../ui.js";
import { download } from "../state.js";

let sortKey = "impact", sortDir = -1;

export default function inputs(root, c) {
  const { F, M, INPUTS } = c;
  const sens = Object.fromEntries(M.sensitivity(c.inputs, INPUTS.map((d) => d.key)).map((r) => [r.key, r]));
  const fmtIn = (d, v) => ({ usd: F.usd(v), pct: F.pct(v, 2), x: F.mult(v), int: String(Math.round(v)), num: F.int(v) })[d.kind];
  let rows = INPUTS.map((d) => {
    const s = sens[d.key], src = c.sources[d.key] || {};
    const impact = Math.max(Math.abs(s.teamValueUp), Math.abs(s.teamValueDown));
    return { d, src, v: c.inputs[d.key], def: c.defaults[d.key], s, impact, impl: Math.max(Math.abs(s.impliedUp), Math.abs(s.impliedDown)) };
  });
  const keyFn = { name: (r) => r.d.label, group: (r) => r.d.group, source: (r) => r.src.text, impact: (r) => r.impact, implied: (r) => r.impl }[sortKey];
  rows.sort((a, b) => (keyFn(a) > keyFn(b) ? 1 : keyFn(a) < keyFn(b) ? -1 : 0) * sortDir);
  const th = (k, label, l) => `<th class="sort ${l ? "l" : ""}" data-k="${k}">${label}${sortKey === k ? (sortDir > 0 ? " ▲" : " ▼") : ""}</th>`;

  root.innerHTML = `
  <div class="grid"><div class="card span-12">
    <div class="card-h"><div class="tt"><div class="eyebrow">Input audit · sensitivity = one input moved ±10%</div><h4>Every input, its source, and what it moves</h4></div><button class="btn" id="csv" style="margin-top:14px">Download CSV</button></div><div class="card-b">
    <div class="table-wrap"><table class="t">
      <thead><tr>${th("name", "Input", 1)}${th("group", "Group", 1)}${th("source", "Source", 1)}<th class="l">Note</th><th>Default</th><th>Now</th>${th("impact", "Our value / share: −10% / +10%")}${th("implied", "Implied growth: −10% / +10%")}</tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td class="l"><b>${r.d.label}</b></td><td class="l muted">${r.d.group}</td>
        <td class="l"><span class="tag ${r.src.kind}">${r.src.text}</span></td><td class="l small muted" style="white-space:normal;max-width:300px">${F.esc(r.src.src || "")}</td>
        <td>${fmtIn(r.d, r.def)}</td><td>${Math.abs(r.v - r.def) > 1e-9 * Math.max(1, Math.abs(r.def)) ? `<b>${fmtIn(r.d, r.v)}</b>` : fmtIn(r.d, r.v)}</td>
        <td>${F.usdSigned(r.s.teamValueDown)} / ${F.usdSigned(r.s.teamValueUp)}</td>
        <td>${F.pp(r.s.impliedDown, 2)} / ${F.pp(r.s.impliedUp, 2)}</td></tr>`).join("")}</tbody>
    </table></div>
    <p class="small muted">Market-implied growth does not depend on the team view or on duration, so those rows show 0. “Our value” depends on everything except the share price.</p>
  </div></div></div>`;

  $$("th.sort", root).forEach((h) => h.addEventListener("click", () => {
    const k = h.dataset.k; sortDir = sortKey === k ? -sortDir : k === "impact" || k === "implied" ? -1 : 1; sortKey = k; c.rerender();
  }));
  $("#csv", root).addEventListener("click", () => {
    const head = ["input", "group", "source", "note", "model", "now", "value_down10", "value_up10", "implied_down10", "implied_up10"];
    const q = (x) => `"${String(x).replace(/"/g, '""')}"`;
    const lines = [head.join(",")].concat(rows.map((r) => [q(r.d.label), q(r.d.group), r.src.text, q(r.src.src || ""), r.def, r.v, r.s.teamValueDown, r.s.teamValueUp, r.s.impliedDown, r.s.impliedUp].join(",")));
    download(`${c.company.ticker}-inputs.csv`, lines.join("\n"), "text/csv");
  });
}
