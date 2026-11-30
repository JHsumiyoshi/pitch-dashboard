// model.js — Prof. Johnson's valuation framework as pure functions.
// No DOM access here, so the same code runs in the browser and in `node --test`.
//
//   EPV  = NOPAT / WACC                        (Earnings Power Value)
//   PVCA = EPV − Invested Capital              (PV of competitive advantage)
//   EV   = IC + PVCA + MiVoG                   (so MiVoG = EV − EPV)
//   ROIC = NOPAT / IC = (NOPAT / Rev) × (Rev / IC) = margin × scale
//   Market-implied growth (course rule) = MiVoG% × WACC
//
// All money values are in the units of the company file (USD millions).

export const COURSE_DEFAULTS = { wacc: 0.10, duration: 25 };

const last = (a) => a[a.length - 1];
const at = (s, key, i) => (s[key] ? s[key][i] : null);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

/** One period's framework metrics from raw inputs. */
export function frame({ price, shares, cash, debt, revenue, nopat, ic, wacc }) {
  const netDebt = (debt || 0) - (cash || 0);
  const marketCap = price * shares;
  const ev = marketCap + netDebt;
  const epv = nopat / wacc;
  const pvca = epv - ic;
  const mivog = ev - epv;
  const mivogPct = ev ? mivog / ev : null;
  return {
    price, shares, cash, debt, revenue, nopat, ic, wacc,
    netDebt, marketCap, ev, epv, pvca, mivog, mivogPct,
    impliedGrowthRule: mivogPct == null ? null : mivogPct * wacc,
    roic: ic ? nopat / ic : null,
    margin: revenue ? nopat / revenue : null,
    scale: ic ? revenue / ic : null,
    eva: nopat - wacc * ic,
    perShare: {
      ic: ic / shares, pvca: pvca / shares, epv: epv / shares,
      mivog: mivog / shares, ev: ev / shares, netDebt: netDebt / shares,
    },
  };
}

/** Historical framework metrics for every period in a company file. */
export function history(company) {
  const s = company.series;
  return company.periods.map((p, i) => {
    const wacc = isNum(at(s, "wacc", i)) ? s.wacc[i] : COURSE_DEFAULTS.wacc;
    const row = {
      price: at(s, "price", i), shares: at(s, "shares", i),
      cash: at(s, "cash", i) || 0, debt: at(s, "debt", i) || 0,
      revenue: at(s, "revenue", i), nopat: at(s, "nopat", i), ic: at(s, "ic", i), wacc,
    };
    const ok = ["price", "shares", "revenue", "nopat", "ic"].every((k) => isNum(row[k]));
    return { period: p, date: company.priceDates?.[i] || null, ok, ...(ok ? frame(row) : row) };
  });
}

/** Base inputs for the scenario panel = the latest period of the model. */
export function baseInputs(company, latestClose) {
  const h = history(company).filter((r) => r.ok);
  const b = last(h);
  return {
    price: latestClose?.close ?? b.price,
    shares: b.shares,
    revenue: b.revenue,
    margin: b.margin,
    scale: b.scale,
    netDebt: b.netDebt,
    wacc: b.wacc ?? COURSE_DEFAULTS.wacc,
    duration: COURSE_DEFAULTS.duration,
    teamGrowth: 0.08,
    // placeholder: latest ROIC, but never below WACC (where growth neither adds nor destroys value)
    teamRoic: Math.max(b.roic ?? 0.15, b.wacc ?? COURSE_DEFAULTS.wacc),
  };
}

/**
 * Value of growth under the course setup: NOPAT grows at g for N years, funded by
 * reinvesting g/ROIC of NOPAT each year; after year N growth stops (no-growth
 * perpetuity). Returns value of the whole stream minus EPV (= NOPAT0 / r).
 *
 * Timing: year-1 NOPAT = NOPAT0. Investment in year t (I_t = g·NOPAT_t / ROIC)
 * raises NOPAT from year t+1 by ROIC·I_t. With ROIC = r every investment has
 * zero NPV, so value of growth = 0 exactly — growth only adds value when ROIC > r.
 */
export function valueOfGrowth({ nopat0, g, roic, r, years }) {
  if (!(roic > 0) || !(r > 0)) return NaN;
  const reinvest = g / roic;
  let pv = 0, n = nopat0, df = 1;
  for (let t = 1; t <= years; t++) {
    df /= 1 + r;
    pv += n * (1 - reinvest) * df;
    n *= 1 + g;
  }
  pv += (n / r) * df; // NOPAT in year N+1 onward, flat
  return pv - nopat0 / r;
}

/** Growth rate g that makes valueOfGrowth equal a target (bisection). */
export function solveGrowth({ target, nopat0, roic, r, years, lo = -0.10, hi = 0.60 }) {
  const f = (g) => valueOfGrowth({ nopat0, g, roic, r, years }) - target;
  let flo = f(lo), fhi = f(hi);
  if (!isNum(flo) || !isNum(fhi) || flo * fhi > 0) return null; // not attainable
  for (let k = 0; k < 80; k++) {
    const mid = (lo + hi) / 2, fm = f(mid);
    if (flo * fm <= 0) { hi = mid; fhi = fm; } else { lo = mid; flo = fm; }
  }
  return (lo + hi) / 2;
}

/** Scenario = base inputs (possibly edited) → framework + growth answers. */
export function scenario(inp) {
  const revenue = inp.revenue;
  const nopat = revenue * inp.margin;
  const ic = revenue / inp.scale;
  const f = frame({
    price: inp.price, shares: inp.shares, cash: 0, debt: inp.netDebt,
    revenue, nopat, ic, wacc: inp.wacc,
  });
  const common = { nopat0: nopat, r: inp.wacc, years: inp.duration };
  const impliedGrowth25 = solveGrowth({ ...common, target: f.mivog, roic: inp.teamRoic });
  const teamVog = valueOfGrowth({ ...common, g: inp.teamGrowth, roic: inp.teamRoic });
  const teamEV = f.epv + teamVog;
  const teamPerShare = (teamEV - f.netDebt) / inp.shares;
  return {
    ...f,
    impliedGrowth25,
    team: {
      g: inp.teamGrowth, roic: inp.teamRoic, vog: teamVog, ev: teamEV,
      perShare: teamPerShare, upside: teamPerShare / inp.price - 1,
    },
  };
}

/** Implied value per share for a (g, ROIC) grid — the growth heatmap. */
export function growthGrid(inp, gs, roics) {
  const s = scenario(inp);
  return roics.map((roic) =>
    gs.map((g) => {
      const vog = valueOfGrowth({ nopat0: s.nopat, g, roic, r: inp.wacc, years: inp.duration });
      return (s.epv + vog - s.netDebt) / inp.shares;
    })
  );
}

/** Year-by-year change in EV split into change in EPV and change in MiVoG. */
export function evAttribution(hist) {
  const out = [];
  for (let i = 1; i < hist.length; i++) {
    const a = hist[i - 1], b = hist[i];
    if (!a.ok || !b.ok) { out.push({ period: b.period, dEV: null, dEPV: null, dMiVoG: null }); continue; }
    out.push({ period: b.period, dEV: b.ev - a.ev, dEPV: b.epv - a.epv, dMiVoG: b.mivog - a.mivog });
  }
  return out;
}

/** Compound annual growth of a series over the last n steps (null if not computable). */
export function cagr(values, n) {
  const v = values.filter(isNum);
  if (v.length <= n) return null;
  const a = v[v.length - 1 - n], b = v[v.length - 1];
  if (!(a > 0) || !(b > 0)) return null;
  return Math.pow(b / a, 1 / n) - 1;
}

/** Daily market-implied metrics: price moves, fundamentals held at the latest period. */
export function dailyImplied(closes, base) {
  return closes.map(([date, close]) => {
    const ev = close * base.shares + base.netDebt;
    const mivogPct = (ev - base.epv) / ev;
    return { date, close, ev, mivogPct, impliedGrowthRule: mivogPct * base.wacc };
  });
}

/** Sensitivity of key outputs to a ±pct bump in each input. */
export function sensitivity(inp, keys, pct = 0.10) {
  const base = scenario(inp);
  return keys.map((k) => {
    const up = scenario({ ...inp, [k]: inp[k] * (1 + pct) });
    const dn = scenario({ ...inp, [k]: inp[k] * (1 - pct) });
    return {
      key: k,
      teamValueUp: up.team.perShare - base.team.perShare,
      teamValueDown: dn.team.perShare - base.team.perShare,
      impliedUp: up.impliedGrowthRule - base.impliedGrowthRule,
      impliedDown: dn.impliedGrowthRule - base.impliedGrowthRule,
    };
  });
}

/**
 * Evaluate a KPI rule from a thesis file against a quarterly series.
 * rule: { kpi, op: ">=" | "<=" | ">" | "<", value, window: n, agg: "all" | "sum" | "last" }
 */
export function evalRule(rule, kpis) {
  const k = kpis?.[rule.kpi];
  if (!k) return { known: false };
  const vals = k.values.filter(isNum);
  const n = rule.window || 1;
  if (vals.length < n) return { known: false };
  const win = vals.slice(-n);
  const cmp = (x) => ({ ">=": x >= rule.value, "<=": x <= rule.value, ">": x > rule.value, "<": x < rule.value })[rule.op];
  let hit, shown;
  if (rule.agg === "sum") { shown = win.reduce((a, b) => a + b, 0); hit = cmp(shown); }
  else if (rule.agg === "last") { shown = last(win); hit = cmp(shown); }
  else { shown = last(win); hit = win.every(cmp); }
  return { known: true, hit, shown, window: win };
}
