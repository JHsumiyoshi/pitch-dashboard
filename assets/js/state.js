// state.js — URL-hash state (shareable links), baseline pin, local storage.
//
// The hash looks like  #s.<base64url(JSON)>  and holds only what differs from defaults:
//   { v: 1, t: "CMG", view: "valuation", in: { price: 30, teamGrowth: 0.1 } }
// so a link reproduces exactly the scenario on screen.

const b64e = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64d = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

export function readHash() {
  const h = location.hash.slice(1);
  if (!h.startsWith("s.")) return {};
  try { return JSON.parse(b64d(h.slice(2))) || {}; } catch { return {}; }
}

export function writeHash({ ticker, view, inputs, defaults }) {
  const diff = {};
  for (const [k, v] of Object.entries(inputs)) {
    if (defaults[k] == null || Math.abs(v - defaults[k]) > 1e-9 * Math.max(1, Math.abs(defaults[k]))) diff[k] = +(+v).toPrecision(6);
  }
  const payload = { v: 1, t: ticker, view };
  if (Object.keys(diff).length) payload.in = diff;
  const next = "#s." + b64e(JSON.stringify(payload));
  if (location.hash !== next) history.replaceState(null, "", next);
}

// localStorage can throw (private mode, sandboxed frames) — never let that break the app.
export const store = {
  get(key, fallback = null) {
    try { const v = localStorage.getItem("pd:" + key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem("pd:" + key, JSON.stringify(value)); return true; } catch { return false; }
  },
  del(key) { try { localStorage.removeItem("pd:" + key); } catch { /* ignore */ } },
};

export function download(filename, text, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch { /* ignore */ }
    ta.remove(); return ok;
  }
}
