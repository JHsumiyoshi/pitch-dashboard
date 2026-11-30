// Research — primary sources in one place: SEC filings (auto-updated), earnings call
// transcripts on Google Finance, the company's IR site.
import { card, secNav } from "../ui.js";

let filter = "all", showAll = false;
const FILTERS = [["all", "All"], ["earn", "Earnings releases"], ["10-K", "10-K"], ["10-Q", "10-Q"], ["8-K", "Other 8-K"], ["DEF 14A", "Proxy"]];

export default function research(root, c) {
  const { F, entry } = c;
  const m = entry.meta, t = c.company.ticker;
  const fl = entry.filings;
  const ex = (m.exchange || "NYSE").toUpperCase();
  const gf = `https://www.google.com/finance/quote/${t}:${ex}`;
  const edgar = `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${m.cik || t}&type=&dateb=&owner=include&count=40`;
  const rows = (fl?.filings || []).filter((f) =>
    filter === "all" ? true : filter === "earn" ? f.items?.includes("2.02") : filter === "8-K" ? f.form.startsWith("8-K") && !f.items?.includes("2.02") : f.form.startsWith(filter));
  const lastEarn = (fl?.filings || []).find((f) => f.items?.includes("2.02"));
  const lastK = (fl?.filings || []).find((f) => f.form === "10-K");
  const lastQ = (fl?.filings || []).find((f) => f.form === "10-Q");

  root.innerHTML = `
  ${secNav([["s-links", "Where to look"], ["s-latest", "Latest documents"], ["s-filings", "All filings"]])}
  <div class="grid" style="margin-top:14px">
    ${card({ id: "s-links", eyebrow: `${F.esc(c.company.name)} · ${ex}`, title: "Where to look", sub: "Transcripts and live earnings calls are on Google Finance (Earnings tab). Google offers no feed for them, so they open there rather than inside the dashboard.", span: 12, body: `
      <div class="links">
        <a class="lnk" href="${gf}" target="_blank" rel="noopener"><b>Google Finance ↗</b><span>Quote, news, Earnings tab: call audio and transcripts</span></a>
        ${m.ir ? `<a class="lnk" href="${m.ir}" target="_blank" rel="noopener"><b>Investor relations ↗</b><span>Earnings decks, webcasts, press releases</span></a>` : ""}
        <a class="lnk" href="${edgar}" target="_blank" rel="noopener"><b>SEC EDGAR ↗</b><span>Every filing, including insider (Form 4) and 13F holders</span></a>
        ${m.cik ? `<a class="lnk" href="https://www.sec.gov/edgar/search/#/ciks=${String(m.cik).padStart(10, "0")}" target="_blank" rel="noopener"><b>EDGAR full-text search ↗</b><span>Search inside this company's filings for any phrase</span></a>` : ""}
      </div>` })}
    ${card({ id: "s-latest", eyebrow: fl ? `updated ${fl.updated.slice(0, 10)} · ${fl.source}` : "not loaded yet", title: "Latest documents", span: 12, body: fl ? `
      <div class="links">
        ${[["Earnings release", lastEarn], ["Annual report (10-K)", lastK], ["Quarterly report (10-Q)", lastQ]].map(([n, f]) => f ? `<a class="lnk" href="${f.url}" target="_blank" rel="noopener"><b>${n} ↗</b><span>Filed ${f.date}${f.period ? ` · period ${f.period}` : ""}</span></a>` : "").join("")}
      </div>
      <p class="small muted" style="margin:8px 0 0">For an earnings 8-K the press release itself is exhibit 99.1: open “files” in the table below to reach it.</p>` : empty(t) })}
    ${card({ id: "s-filings", eyebrow: `${fl?.filings?.length || 0} recent filings`, title: "All filings", sub: "10-K, 10-Q, 8-K and proxy statements from SEC EDGAR, newest first. 8-K item codes are translated (2.02 = results of operations, i.e. earnings).", span: 12, body: fl ? `
      <div class="filters">${FILTERS.map(([k, l]) => `<button data-f="${k}" aria-pressed="${k === filter}">${l}</button>`).join("")}</div>
      <div class="table-wrap"><table class="t">
        <thead><tr><th class="l">Filed</th><th class="l">Form</th><th class="l">What it is</th><th class="l">Period</th><th class="l">Open</th></tr></thead>
        <tbody>${(showAll ? rows : rows.slice(0, 20)).map((f) => `<tr><td class="l mono">${f.date}</td><td class="l"><span class="form-pill ${f.items?.includes("2.02") ? "earn" : ""}">${f.form}</span></td><td class="l">${F.esc(f.label)}</td><td class="l mono muted">${f.period || ""}</td><td class="l"><a href="${f.url}" target="_blank" rel="noopener">document</a> · <a href="${f.index}" target="_blank" rel="noopener">files</a></td></tr>`).join("") || `<tr><td class="l muted" colspan="5">None in this category.</td></tr>`}</tbody>
      </table></div>${rows.length > 20 ? `<button class="btn small" id="more" style="margin-top:8px">${showAll ? "Show latest 20" : `Show all ${rows.length}`}</button>` : ""}` : empty(t) })}
  </div>`;
  root.querySelector("#more")?.addEventListener("click", () => { showAll = !showAll; c.rerender(); });
  root.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { filter = b.dataset.f; c.rerender(); }));
}

const empty = (t) => `<div class="empty">No filings list for ${t} yet. Run the <b>Update prices</b> action on GitHub (it also downloads filings), or run <code>python scripts/update_filings.py ${t}</code>.</div>`;
