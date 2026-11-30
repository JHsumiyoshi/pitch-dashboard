// Thesis — the final-presentation template as fields you fill in. Every yellow box is
// yours to write; it saves in this browser as you type. Event path and kill criteria
// with a KPI rule are checked automatically.
import { columns, lines } from "../charts.js";
import { card, secNav, statusChip, pathStatus, ruleText, $, $$, toast } from "../ui.js";

const COMPS = ["IC", "PVCA", "MiVoG"];

export default function thesis(root, c) {
  const { F, col } = c;
  const t = normalize(structuredClone(c.thesis || {}), c.company.ticker);
  const kpis = t.kpis || {};
  const fmtv = (v, k) => (k?.unit === "pct" ? F.pct(v, 1) : F.int(v));
  const ta = (path, value, ph, rows = 2) => `<textarea data-path="${path}" rows="${rows}" placeholder="${F.esc(ph)}">${F.esc(value || "")}</textarea>`;
  const compColor = { IC: col.ic, PVCA: col.pvca, MiVoG: col.mivog };
  const compSel = (path, v) => `<select data-path="${path}" style="width:auto;padding:2px 6px;font-size:12px">${COMPS.map((k) => `<option ${k === v ? "selected" : ""}>${k}</option>`).join("")}</select>`;

  root.innerHTML = `
  ${secNav([["t-rec", "Recommendation"], ["t-biz", "What it does"], ["t-path", "Event path & kill"], ["t-kpi", "KPI monitor"], ["t-moat", "Competitive advantage"], ["t-mis", "Misperceptions"], ["t-risk", "Risks"], ["t-next", "Next steps"]])}
  <div class="grid" style="margin-top:14px">
    <div class="card span-12" style="padding:10px 16px">
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
        <span class="small"><b>Yellow boxes are yours to write.</b> Text saves in this browser as you type.</span>
        <span class="saved-note" id="saved"></span>
        <span style="flex:1"></span>
        ${c.entry.thesisLocal ? `<span class="small muted">Not on GitHub yet: Export → Download thesis file, then upload to <code>data/theses/${c.company.ticker}.json</code></span><button class="btn small" id="th-revert">Discard browser edits</button>` : ""}
      </div>
      ${t.note ? `<div class="small" style="margin-top:6px;color:var(--warn)">${F.esc(t.note)}</div>` : ""}
    </div>

    ${card({ id: "t-rec", eyebrow: "Template p.8 · complete this last", title: "Recommendation and key points", span: 12, body: `
      <div style="display:grid;grid-template-columns:200px 200px 1fr;gap:12px;align-items:end">
        <div class="field"><label>Recommendation</label><select data-path="recommendation">${["", "BUY", "SELL", "HOLD"].map((o) => `<option ${o === t.recommendation ? "selected" : ""} value="${o}">${o || "Choose…"}</option>`).join("")}</select></div>
        <div class="field"><label>Status</label><select data-path="status">${["draft", "review", "final"].map((o) => `<option ${o === t.status ? "selected" : ""}>${o}</option>`).join("")}</select></div>
        <div class="field"><label>Authors</label><input type="text" data-path="authorsText" value="${F.esc((t.authors || []).join(", "))}" placeholder="Names, comma separated"></div>
      </div>
      ${t.keyPoints.map((k, i) => `<div class="field"><label>Key point ${i + 1}</label>${ta(`keyPoints.${i}`, k, i === 0 ? "e.g. The market prices X% growth; we think Y because…" : "Key point")}</div>`).join("")}
      <div style="display:flex;gap:10px;align-items:center;margin-top:4px">
        <button class="btn small" id="th-team">Save team view from the panel (growth ${F.pct(c.inputs.teamGrowth)}, ROIC ${F.pct(c.inputs.teamRoic, 1)})</button>
        <span class="small muted">${t.teamView ? `Saved team view: growth ${F.pct(t.teamView.growth)}, ROIC ${F.pct(t.teamView.roic, 1)}` : "No team view saved yet"}</span>
      </div>` })}

    ${card({ id: "t-biz", eyebrow: "Template p.12", title: "What does the company do?", sub: "In simple terms: what product or service it provides and why customers pay for it.", span: 12, body: `<div class="field">${ta("business", t.business, "Plain-language description of the business", 3)}</div>` })}

    ${card({ id: "t-path", eyebrow: "Template p.9 · events must mirror kill criteria", title: "Event path and kill criteria", sub: "2–3 facts or events that would show the thesis is playing out, each with the mirror-image fact that would undermine it. A row with a KPI rule (set in the thesis file) is checked automatically.", span: 12, body: `
      <div class="pairs">
        <div class="ph">Event path: confirms the thesis</div><div class="ph">Kill criteria: undermines it</div>
        ${t.eventPath.map((it, i) => {
          const st = pathStatus(it, kpis);
          return `<div>${statusChip(st.kind, st.label)} <span class="small muted">affects</span> ${compSel(`eventPath.${i}.component`, it.component)} <button class="btn small" data-del="${i}" style="float:right" title="Remove this row">×</button>
              <div class="field">${ta(`eventPath.${i}.text`, it.text, "Event that would confirm the thesis")}</div>
              <div class="rule">${it.rule ? ruleText(it.rule, kpis, fmtv) + (st.ev.known ? ` · now ${fmtv(st.ev.shown, kpis[it.rule.kpi])}` : "") : "No KPI rule: checked by hand"}</div></div>
            <div>${st.kill.known ? statusChip(st.kill.hit ? "bad" : "good", st.kill.hit ? "Triggered" : "Not triggered") : statusChip("neutral", "Manual")}
              <div class="field">${ta(`eventPath.${i}.kill.text`, it.kill?.text, "Fact that would undermine it")}</div>
              <div class="rule">${it.kill?.rule ? ruleText(it.kill.rule, kpis, fmtv) + (st.kill.known ? ` · now ${fmtv(st.kill.shown, kpis[it.kill.rule.kpi])}` : "") : ""}</div></div>`;
        }).join("")}
      </div>
      <button class="btn small" id="add-ev" style="margin-top:8px">+ Add event / kill pair</button>` })}

    ${Object.keys(kpis).length ? card({ id: "t-kpi", eyebrow: `source: ${F.esc(Object.values(kpis)[0].source || "thesis file")}`, title: "KPI monitor", sub: "Quarterly KPIs stored in the thesis file. Lines show the event and kill thresholds.", span: 12, body: `<div class="kpi-mini">${Object.keys(kpis).map((k) => `<div><div class="small"><b>${F.esc(kpis[k].label)}</b></div><div id="kpi-${k}"></div></div>`).join("")}</div>` }) : `<div class="card span-12" id="t-kpi"><div class="empty">No KPI data in <code>data/theses/${c.company.ticker}.json</code> yet. Add quarterly KPIs there (or send them to Claude) and event-path rules will check themselves.</div></div>`}

    ${card({ id: "t-moat", eyebrow: "Template p.17", title: "Competitive advantage", sub: "Structural advantages competitors cannot replicate. Shown in the ROIC view next to the evidence.", span: 6, body: `
      <div class="field"><label>Customer captivity?</label>${ta("moat.customerCaptivity", t.moat.customerCaptivity, "Habit, search costs, switching costs")}</div>
      <div class="field"><label>Proprietary process?</label>${ta("moat.proprietaryProcess", t.moat.proprietaryProcess, "Technology or process competitors cannot copy")}</div>
      <div class="field"><label>Scale?</label>${ta("moat.scale", t.moat.scale, "Fixed-cost advantage in a well-defined market")}</div>` })}
    ${card({ id: "t-mis", eyebrow: "Template p.29", title: "Investor misperceptions", sub: "Why is this opportunity misunderstood, and how did we figure it out? These should drive the key points.", span: 6, body: t.misperceptions.map((k, i) => `<div class="field"><label>${i + 1}</label>${ta(`misperceptions.${i}`, k, "What the market has wrong")}</div>`).join("") })}
    ${card({ id: "t-risk", eyebrow: "Template p.30 · tie back to kill criteria", title: "Key risks", sub: "Risks to intrinsic value. Tag each with the value component it threatens.", span: 6, body: t.risks.map((r, i) => `<div class="field"><label>${F.esc(r.type)} · affects ${compSel(`risks.${i}.component`, r.component)}</label>${ta(`risks.${i}.text`, r.text, "Risk to intrinsic value")}</div>`).join("") + `<button class="btn small" id="add-risk">+ Add risk</button>` })}
    ${card({ id: "t-next", eyebrow: "Template p.31 · one of the most important slides", title: "Next steps in research", sub: "What would confirm or refute the story? The critical open issues.", span: 6, body: t.nextSteps.map((k, i) => `<div class="field"><label>${i + 1}</label>${ta(`nextSteps.${i}`, k, "Next research step")}</div>`).join("") })}
  </div>`;

  // KPI charts with thresholds
  for (const [k, def] of Object.entries(kpis)) {
    const refs = [];
    t.eventPath.forEach((it) => {
      if (it.rule?.kpi === k && it.rule.agg !== "sum") refs.push({ value: it.rule.value, label: `event ${fmtv(it.rule.value, def)}` });
      if (it.kill?.rule?.kpi === k && it.kill.rule.agg !== "sum") refs.push({ value: it.kill.rule.value, label: `kill ${fmtv(it.kill.rule.value, def)}` });
    });
    const fmt = def.unit === "pct" ? F.pctAxis : (v) => F.int(v);
    const opts = { categories: def.periods, series: [{ name: def.label, color: col.c[0], values: def.values }], refLines: refs, yFormat: fmt, tipFormat: (v) => fmtv(v, def), labelFormat: (v) => fmtv(v, def), height: 170 };
    if (def.unit === "count" && /net new/i.test(def.label)) columns($(`#kpi-${k}`, root), opts);
    else lines($(`#kpi-${k}`, root), opts);
  }

  // autosave: every yellow box writes to the thesis on input
  let timer;
  const save = (quiet = true) => {
    t.updated = new Date().toISOString().slice(0, 10);
    t.authors = (t.authorsText || "").split(",").map((x) => x.trim()).filter(Boolean);
    const out = { ...t }; delete out.authorsText;
    c.saveThesis(out, quiet);
    const s = $("#saved", root); if (s) s.textContent = `Saved ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  };
  $$("[data-path]", root).forEach((el) => {
    el.addEventListener("input", () => { setPath(t, el.dataset.path, el.value); clearTimeout(timer); timer = setTimeout(() => save(true), 400); });
    if (el.tagName === "SELECT") el.addEventListener("change", () => { setPath(t, el.dataset.path, el.value); save(false); });
  });
  $("#add-ev", root).addEventListener("click", () => { t.eventPath.push({ text: "", rule: null, kill: { text: "", rule: null }, component: "MiVoG" }); save(false); });
  $("#add-risk", root).addEventListener("click", () => { t.risks.push({ type: "Other", text: "", component: "PVCA" }); save(false); });
  $$("[data-del]", root).forEach((b) => b.addEventListener("click", () => { t.eventPath.splice(+b.dataset.del, 1); save(false); }));
  $("#th-revert", root)?.addEventListener("click", () => { c.revertThesis(); toast("Back to the GitHub version"); });
  $("#th-team", root).addEventListener("click", () => {
    t.teamView = { growth: +c.inputs.teamGrowth.toFixed(4), roic: +c.inputs.teamRoic.toFixed(4) };
    save(false); toast("Team view saved");
  });
}

function setPath(obj, path, value) {
  const keys = path.split(".");
  let o = obj;
  keys.slice(0, -1).forEach((k) => { if (o[k] == null) o[k] = {}; o = o[k]; });
  o[keys.at(-1)] = value;
}

/** Fill in any missing parts so every template section has its boxes. */
export function normalize(t, ticker) {
  t.ticker ||= ticker;
  t.status ||= "draft";
  t.recommendation ??= "";
  t.authors ||= [];
  t.authorsText ??= t.authors.join(", ");
  t.business ??= "";
  t.keyPoints = pad(t.keyPoints, 3);
  t.eventPath = t.eventPath?.length ? t.eventPath : [{ text: "", kill: { text: "" }, component: "MiVoG" }, { text: "", kill: { text: "" }, component: "PVCA" }];
  t.eventPath.forEach((e) => { e.kill ||= { text: "" }; e.component ||= "MiVoG"; });
  t.misperceptions = pad(t.misperceptions, 3);
  t.risks = t.risks?.length ? t.risks : [{ type: "Operational", text: "", component: "PVCA" }, { type: "Financial", text: "", component: "MiVoG" }];
  t.nextSteps = pad(t.nextSteps, 3);
  t.moat = { customerCaptivity: "", proprietaryProcess: "", scale: "", ...(t.moat || {}) };
  t.kpis ||= {};
  return t;
}
const pad = (a, n) => { const x = Array.isArray(a) ? a.slice() : []; while (x.length < n) x.push(""); return x; };
