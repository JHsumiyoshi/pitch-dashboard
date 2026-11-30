// ui.js — small shared helpers for views.
import { evalRule } from "./model.js";
import { esc } from "./format.js";

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function colors() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n) => cs.getPropertyValue(n).trim();
  return {
    ic: v("--ic"), pvca: v("--pvca"), mivog: v("--mivog"), epv: v("--epv"),
    c: [v("--c1"), v("--c2"), v("--c3"), v("--c4")],
    ink: v("--ink"), ink2: v("--ink-2"), ink3: v("--ink-3"), axis: v("--axis"),
    good: v("--good"), warn: v("--warn"), bad: v("--bad"), neutral: v("--neutral"),
    divPos: v("--div-pos"), divNeg: v("--div-neg"), divMid: v("--div-mid"),
  };
}

/** Section card in the sample's style: eyebrow, title, ⓘ (explanation on hover), fold button. */
export function card({ title, sub, formula, actions, body = "", foot, span = 12, id, eyebrow }) {
  const tip = [sub, foot].filter(Boolean).join(" ");
  return `<div class="card span-${span}" ${id ? `id="${id}"` : ""}>
    <div class="card-h"><button class="fold" aria-label="Fold section">▾</button><div class="tt">${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ""}<h4>${title}${tip ? `<span class="info" data-tip="${esc(tip)}">i</span>` : ""}</h4></div>${formula ? `<span class="formula">${formula}</span>` : ""}${actions ? `<div style="margin-top:14px">${actions}</div>` : ""}</div>
    <div class="card-b">${body}</div></div>`;
}

/** Row of section chips with Open all / Collapse all, like the sample. */
export const secNav = (items) => `<div class="sec-nav"><span class="eyebrow">Sections</span>${items.map(([id, label]) => `<a href="#" data-jump="${id}">${label}</a>`).join("")}<span class="spacer"></span><button class="btn small" data-folds="open">Open all</button><button class="btn small" data-folds="collapse">Collapse all</button></div>`;

const ICONS = { good: "✓", warn: "!", bad: "✕", neutral: "·", todo: "✎" };
export const statusChip = (kind, label) => `<span class="status ${kind}">${ICONS[kind]} ${esc(label)}</span>`;

/** Event-path row status: kill triggered beats confirmed beats watching. */
export function pathStatus(item, kpis) {
  const ev = item.rule ? evalRule(item.rule, kpis) : { known: false };
  const kill = item.kill?.rule ? evalRule(item.kill.rule, kpis) : { known: false };
  if (kill.known && kill.hit) return { kind: "bad", label: "Kill criterion hit", ev, kill };
  if (ev.known && ev.hit) return { kind: "good", label: "Confirmed", ev, kill };
  if (!ev.known && !kill.known) return { kind: "neutral", label: "Manual", ev, kill };
  return { kind: "warn", label: "Watching", ev, kill };
}

export function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 1800);
}

export function ruleText(rule, kpis, fmtv) {
  if (!rule) return "";
  const k = kpis?.[rule.kpi];
  const name = k ? k.label : rule.kpi;
  const how = rule.agg === "sum" ? `sum of last ${rule.window}` : rule.window > 1 ? `each of last ${rule.window}` : "latest";
  const op = { ">=": "≥", "<=": "≤", ">": ">", "<": "<" }[rule.op] || rule.op;
  return `${name}: ${how} ${op} ${fmtv(rule.value, k)}`;
}
