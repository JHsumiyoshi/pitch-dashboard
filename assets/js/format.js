// format.js — number formatting used across the dashboard.
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

export const pct = (v, d = 1) => (isNum(v) ? `${(v * 100).toFixed(d)}%` : "—");
export const pctSigned = (v, d = 1) => (isNum(v) ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(d)}%` : "—");
export const pp = (v, d = 1) => (isNum(v) ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(d)}pp` : "—");
export const usd = (v, d = 2) => (isNum(v) ? `${v < 0 ? "−" : ""}$${Math.abs(v).toFixed(d)}` : "—");
export const usdSigned = (v, d = 2) => (isNum(v) ? `${v > 0 ? "+" : v < 0 ? "−" : ""}$${Math.abs(v).toFixed(d)}` : "—");
export const mult = (v, d = 2) => (isNum(v) ? `${v.toFixed(d)}×` : "—");
export const int = (v) => (isNum(v) ? Math.round(v).toLocaleString("en-US") : "—");

/** USD millions → compact: $46.0B, $820M */
export function musd(v, d = 1) {
  if (!isNum(v)) return "—";
  if (Math.abs(v) < 0.5) return "$0M";
  const s = v < 0 ? "−" : "", a = Math.abs(v);
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(d)}T`;
  if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(d)}B`;
  return `${s}$${a.toFixed(0)}M`;
}
/** axis ticks in USD millions: 0 / 20B / 40B */
export function musdAxis(v) {
  if (v === 0) return "0";
  const s = v < 0 ? "−" : "", a = Math.abs(v);
  if (a >= 1e6) return `${s}${+(a / 1e6).toFixed(1)}T`;
  if (a >= 1e3) return `${s}${+(a / 1e3).toFixed(1)}B`;
  return `${s}${a.toFixed(0)}M`;
}
export const pctAxis = (v) => `${+(v * 100).toFixed(1)}%`;
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
