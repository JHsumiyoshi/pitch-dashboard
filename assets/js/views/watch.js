// Watchlist — every company at a glance, plus daily price and market-implied growth for the one selected.
import { lines } from "../charts.js";
import { card, pathStatus, $ } from "../ui.js";

let range = "1Y";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const xLabel = (iso) => `${MON[+iso.slice(5, 7) - 1]} '${iso.slice(2, 4)}`;

export default function watchlist(root, c) {
  const { F, M, entry, col } = c;
  const last = c.hist.filter((r) => r.ok).at(-1);
  const daily = entry.prices?.closes?.length ? M.dailyImplied(entry.prices.closes, { shares: last.shares, netDebt: last.netDebt, epv: last.epv, wacc: last.wacc }) : null;
  const rng = `<div class="rng" id="rng">${["3M", "1Y", "5Y"].map((r) => `<button aria-pressed="${r === range}">${r}</button>`).join("")}</div>`;

  root.innerHTML = `
  <div class="grid">
    ${card({ eyebrow: `${c.company.ticker} · daily close`, title: "Share price", sub: "Split-adjusted daily closes (template p.10–11).", span: 6, actions: rng, body: daily ? `<div id="ch-price"></div>` : noPrices() })}
    ${card({ eyebrow: `${c.company.ticker} · daily`, title: "Market-implied growth", sub: "MiVoG% × WACC each day, with fundamentals held at the latest model period, so only the price moves it.", span: 6, formula: "MiVoG% × r", body: daily ? `<div id="ch-ig"></div>` : noPrices() })}
    ${card({ eyebrow: "click a row to open", title: "Watchlist", sub: "Every company in data/companies.json at model inputs and the latest close.", span: 12, body: `<div class="table-wrap" id="wl"></div>` })}
  </div>`;

  if (daily) {
    const n = { "3M": 63, "1Y": 252, "5Y": 1260 }[range];
    const d = daily.slice(-n), cats = d.map((r) => r.date);
    lines($("#ch-price", root), { categories: cats, series: [{ name: "Close", color: col.c[0], values: d.map((r) => r.close) }], yFormat: (v) => `$${+v.toFixed(2)}`, tipFormat: (v) => F.usd(v), height: 230, xLabel });
    lines($("#ch-ig", root), { categories: cats, series: [{ name: "Implied growth", color: col.mivog, values: d.map((r) => r.impliedGrowthRule) }], yFormat: F.pctAxis, tipFormat: (v) => F.pct(v, 2), height: 230, labelFormat: (v) => F.pct(v), xLabel });
  }
  root.querySelectorAll("#rng button").forEach((b) => b.addEventListener("click", () => { range = b.textContent; c.rerender(); }));

  const rows = c.registry.companies.map((m) => {
    const e = c.cache[m.ticker];
    if (!e) return `<tr><td class="l">${m.ticker}</td><td class="l muted" colspan="10">loading…</td></tr>`;
    const lr = e.hist.filter((r) => r.ok).at(-1);
    const px = e.latest ? e.latest.close : lr.price;
    const f = M.frame({ price: px, shares: lr.shares, cash: lr.cash, debt: lr.debt, revenue: lr.revenue, nopat: lr.nopat, ic: lr.ic, wacc: lr.wacc });
    const cl = e.prices?.closes || [];
    const chg = (k) => (cl.length > k ? cl.at(-1)[1] / cl.at(-1 - k)[1] - 1 : null);
    const st = (e.thesis?.eventPath || []).map((it) => pathStatus(it, e.thesis.kpis || {}).kind);
    const fl = e.filings?.filings?.find((x) => x.items?.includes("2.02"));
    return `<tr class="click ${m.ticker === c.S.ticker ? "focus" : ""}" data-t="${m.ticker}">
      <td class="l"><b>${m.ticker}</b></td><td class="l">${F.esc(m.name)}</td>
      <td>${F.usd(px)}</td><td class="muted">${e.latest ? e.latest.date : lr.date || lr.period}</td>
      <td>${F.pctSigned(chg(1))}</td><td>${F.pctSigned(chg(21))}</td><td>${F.pctSigned(chg(252))}</td>
      <td>${F.pct(f.mivogPct)}</td><td><b>${F.pct(f.impliedGrowthRule)}</b></td><td>${F.pct(f.roic)}</td>
      <td>${st.length ? `${st.filter((k) => k === "good").length}✓ ${st.filter((k) => k === "warn").length}! ${st.filter((k) => k === "bad").length}✕` : "—"}</td>
      <td class="muted">${fl ? fl.date : "—"}</td></tr>`;
  }).join("");
  $("#wl", root).innerHTML = `<table class="t"><thead><tr><th class="l">Ticker</th><th class="l">Company</th><th>Price</th><th>As of</th><th>1D</th><th>1M</th><th>1Y</th><th>MiVoG % EV</th><th>Implied growth</th><th>ROIC</th><th>Thesis</th><th>Last earnings</th></tr></thead><tbody>${rows}</tbody></table>`;
  root.querySelectorAll("tr[data-t]").forEach((tr) => tr.addEventListener("click", () => c.open(tr.dataset.t, "workbench")));
}

const noPrices = () => `<div class="empty">No daily prices yet. On GitHub open <b>Actions → Update prices → Run workflow</b> once; it then runs every weekday after the US close.</div>`;
