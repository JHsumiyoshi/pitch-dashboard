// Workbench — start here. The pitch template as a checklist: what the model already
// calculates, what you decide, what you still have to write. Each row jumps to its place.
import { card, statusChip, pathStatus } from "../ui.js";
import { normalize } from "./thesis.js";

const has = (s) => typeof s === "string" && s.trim().length > 0;

export default function workbench(root, c) {
  const { F, scen: s, entry } = c;
  const t = normalize(structuredClone(c.thesis || {}), c.company.ticker);
  const last = c.hist.filter((r) => r.ok).at(-1);
  const isExample = !!t.note && t.status === "draft";

  const count = (arr) => arr.filter(has).length;
  const st = (n, total, exampleFlag) => (exampleFlag ? ["warn", "Example"] : n >= total ? ["good", "Done"] : n > 0 ? ["warn", `${n} of ${total}`] : ["todo", "To write"]);
  const evDone = t.eventPath.filter((e) => has(e.text) && has(e.kill?.text)).length;
  const auto = (ok) => (ok ? ["good", "Auto"] : ["neutral", "Waiting"]);

  const rows = [
    ["Calculated for you"],
    ["p.19–26", "Valuation components", `EV ${F.musd(s.ev)} = IC ${F.musd(s.ic)} + PVCA ${F.musd(s.pvca)} + MiVoG ${F.musd(s.mivog)}`, auto(true), ["valuation", "v-ev"], "Open"],
    ["p.27", "Market-implied growth", `${F.pct(s.impliedGrowthRule)} = MiVoG ${F.pct(s.mivogPct)} × WACC ${F.pct(s.wacc, 0)}`, auto(true), ["valuation", "v-ig"], "Open"],
    ["p.18", "ROIC = margin × scale", `${F.pct(s.roic)} = ${F.pct(s.margin)} × ${F.mult(s.scale)}`, auto(true), ["roic", "r-dec"], "Open"],
    ["p.10–11", "1-year and 5-year stock chart", entry.latest ? `Daily closes to ${entry.latest.date} (${entry.prices.source})` : "Appears after the GitHub Action downloads prices", auto(!!entry.latest), ["watchlist", null], "Open"],
    ["p.32", "Financial tables", `From ${entry.company.source.file}, ${c.hist.length} periods to ${last.period}`, auto(true), ["inputs", null], "Open"],
    ["You decide"],
    ["p.27", "Our growth and ROIC view", t.teamView ? `Saved: growth ${F.pct(t.teamView.growth)}, ROIC ${F.pct(t.teamView.roic, 1)} → ${F.usd(s.team.perShare)}/share` : `Placeholder: starts at the ${s.impliedGrowth25 != null ? F.pct(s.impliedGrowth25) : "required"} growth the price needs`, t.teamView ? ["good", "Done"] : ["todo", "To decide"], ["growth", "g-ans"], "Decide"],
    ["You write"],
    ["p.8", "Recommendation and 3 key points", has(t.recommendation) ? `${t.recommendation} · ${count(t.keyPoints)} of 3 key points` : `${count(t.keyPoints)} of 3 key points · recommendation not chosen`, st(count(t.keyPoints) + (has(t.recommendation) ? 1 : 0), 4), ["thesis", "t-rec"], "Write"],
    ["p.12", "What does the company do?", has(t.business) ? t.business.slice(0, 90) + (t.business.length > 90 ? "…" : "") : "Plain-language description", st(has(t.business) ? 1 : 0, 1), ["thesis", "t-biz"], "Write"],
    ["p.9", "Event path and kill criteria", isExample ? `${t.eventPath.length} example pairs wired to KPIs: rewrite with your team` : `${evDone} of ${t.eventPath.length} pairs complete`, st(evDone, Math.max(2, t.eventPath.length), isExample), ["thesis", "t-path"], "Write"],
    ["p.17", "Competitive advantage", `${count(Object.values(t.moat))} of 3 questions answered (captivity, process, scale)`, st(count(Object.values(t.moat)), 3), ["thesis", "t-moat"], "Write"],
    ["p.29", "Investor misperceptions", `${count(t.misperceptions)} of 3`, st(count(t.misperceptions), 3), ["thesis", "t-mis"], "Write"],
    ["p.30", "Key risks", `${count(t.risks.map((r) => r.text))} of ${t.risks.length}, each tied to a value component`, st(count(t.risks.map((r) => r.text)), t.risks.length), ["thesis", "t-risk"], "Write"],
    ["p.31", "Next steps in research", `${count(t.nextSteps)} of 3`, st(count(t.nextSteps), 3), ["thesis", "t-next"], "Write"],
  ];
  const work = rows.filter((r) => r.length > 1 && r[5] !== "Open");
  const done = work.filter((r) => r[3][0] === "good").length;

  const kp = (t.eventPath || []).filter((it) => it.rule || it.kill?.rule).map((it) => pathStatus(it, t.kpis));
  const alerts = kp.filter((x) => x.kind === "bad").length;
  const fil = (entry.filings?.filings || []).slice(0, 6);

  root.innerHTML = `
  <div class="grid">
    ${card({ eyebrow: `Pitch template · ${c.company.ticker}`, title: "What is done, what is left", sub: "Rows follow Prof. Johnson's final-presentation template. Auto rows are calculated from the Excel model and prices; the rest are yours.", span: 8, body: `
      <div class="progress"><span>${done} of ${work.length} of your parts done</span><span class="bar"><i style="width:${(done / work.length) * 100}%"></i></span></div>
      <table class="wb" style="margin-top:8px"><tbody>
        ${rows.map((r) => r.length === 1 ? `<tr class="grp-row"><td colspan="4">${r[0]}</td></tr>` : `
          <tr><td class="n">${r[0]}</td><td><div class="it">${r[1]}</div><div class="dt">${F.esc(r[2])}</div></td><td class="st">${statusChip(r[3][0], r[3][1])}</td>
          <td class="go"><button class="btn small ${r[5] !== "Open" ? "primary" : ""}" data-go="${r[4][0]}" data-anchor="${r[4][1] || ""}">${r[5]} →</button></td></tr>`).join("")}
      </tbody></table>` })}
    <div class="span-4" style="display:grid;gap:14px;align-content:start">
      ${card({ eyebrow: "today", title: "Price check", span: 12, body: `
        <table class="t"><tbody>
          <tr><td class="l">Share price</td><td>${F.usd(s.price)}</td></tr>
          <tr><td class="l">Market-implied growth</td><td>${F.pct(s.impliedGrowthRule)}</td></tr>
          <tr><td class="l">Required NOPAT growth</td><td>${s.impliedGrowth25 == null ? "n/a" : F.pct(s.impliedGrowth25)}</td></tr>
          <tr><td class="l">Thesis KPIs</td><td>${kp.length ? `${kp.filter((x) => x.kind === "good").length}✓ ${kp.filter((x) => x.kind === "warn").length}! ${alerts}✕` : "none set"}</td></tr>
        </tbody></table>` })}
      ${card({ eyebrow: "SEC EDGAR", title: "Latest filings", sub: "Updated every weekday by the GitHub Action. Full list and call transcripts on the Research page.", span: 12, body: fil.length ? `
        <table class="t"><tbody>${fil.map((f) => `<tr><td class="l" style="width:84px">${f.date}</td><td class="l"><span class="form-pill ${f.items?.includes("2.02") ? "earn" : ""}">${f.form}</span> <a href="${f.url}" target="_blank" rel="noopener">${F.esc(f.label)}</a></td></tr>`).join("")}</tbody></table>
        <button class="btn small" data-go="research" data-anchor="" style="margin-top:8px">All filings and calls →</button>` : `<div class="empty">No filings list yet. It appears after the GitHub Action runs.</div>` })}
    </div>
  </div>`;

  root.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => c.go(b.dataset.go, b.dataset.anchor || null)));
}
