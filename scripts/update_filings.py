#!/usr/bin/env python3
"""
Download the recent SEC filings list (10-K, 10-Q, 8-K, proxy) for every company in
data/companies.json and write data/filings/<TICKER>.json. Runs every weekday in
GitHub Actions next to update_prices.py; you can also run it locally.

    python scripts/update_filings.py            # all tickers
    python scripts/update_filings.py ISRG       # just one

Source: SEC EDGAR submissions API (free, official). SEC asks every client to send a
User-Agent with a contact address: set SEC_CONTACT (e.g. in the workflow) to yours.
Standard library only.
"""
import datetime as dt, json, os, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = {"User-Agent": f"pitch-dashboard {os.environ.get('SEC_CONTACT', 'student-project@example.com')}"}
KEEP = {"10-K", "10-K/A", "10-Q", "10-Q/A", "8-K", "8-K/A", "DEF 14A", "20-F", "S-1"}
ITEMS_8K = {
    "1.01": "Material agreement", "1.02": "Agreement terminated", "2.01": "Acquisition / disposal",
    "2.02": "Earnings release", "2.03": "New debt obligation", "2.05": "Restructuring costs",
    "2.06": "Impairment", "3.02": "Equity issued", "5.02": "Executive / board change",
    "5.03": "Charter / bylaw change", "5.07": "Shareholder vote results", "7.01": "Investor presentation / Reg FD",
    "8.01": "Other event",
}
FORM_LABEL = {"10-K": "Annual report", "10-K/A": "Annual report (amended)", "10-Q": "Quarterly report",
              "10-Q/A": "Quarterly report (amended)", "DEF 14A": "Proxy statement", "20-F": "Annual report (foreign)", "S-1": "Registration"}


def http_json(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def label(form, items):
    if form.startswith("8-K"):
        codes = [i.strip() for i in (items or "").split(",") if i.strip() and i.strip() != "9.01"]
        names = [ITEMS_8K.get(c, f"Item {c}") for c in codes]
        if "2.02" in codes:  # earnings first
            names.remove("Earnings release"); names.insert(0, "Earnings release")
        return " · ".join(names) or "Current report"
    return FORM_LABEL.get(form, form)


def row(cik, date, form, acc, doc, items, period):
    acc_nd = acc.replace("-", "")
    return {
        "date": date, "form": form, "label": label(form, items), "period": period,
        "items": [i for i in (items or "").split(",") if i],
        "url": f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc_nd}/{doc}",
        "index": f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc_nd}/{acc}-index.htm",
    }


def build(ticker, sub, limit=60):
    cik = int(sub["cik"])
    f = sub["filings"]["recent"]
    rows = []
    for i, form in enumerate(f["form"]):
        if form in KEEP:
            rows.append(row(cik, f["filingDate"][i], form, f["accessionNumber"][i], f["primaryDocument"][i], f["items"][i], f["reportDate"][i]))
        if len(rows) >= limit:
            break
    return {
        "ticker": ticker, "cik": cik, "name": sub.get("name"), "sic": sub.get("sicDescription"),
        "fiscalYearEnd": sub.get("fiscalYearEnd"), "source": "SEC EDGAR",
        "updated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "filings": rows,
    }


def main():
    registry = json.loads((ROOT / "data" / "companies.json").read_text())
    wanted = [t.upper() for t in sys.argv[1:]]
    companies = [c for c in registry["companies"] if not wanted or c["ticker"] in wanted]
    need_map = [c for c in companies if not c.get("cik")]
    cmap = {}
    if need_map:
        tickers = http_json("https://www.sec.gov/files/company_tickers.json")
        cmap = {v["ticker"].upper(): int(v["cik_str"]) for v in tickers.values()}
    ok = 0
    for c in companies:
        t = c["ticker"]
        cik = c.get("cik") or cmap.get(t)
        if not cik:
            print(f"{t}: no CIK found (non-US listing?) — skipped", file=sys.stderr)
            continue
        try:
            sub = http_json(f"https://data.sec.gov/submissions/CIK{int(cik):010d}.json")
            out = build(t, sub)
            path = ROOT / "data" / "filings" / f"{t}.json"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(out, separators=(",", ":")))
            print(f"{t}: {len(out['filings'])} filings, latest {out['filings'][0]['date']} {out['filings'][0]['form']}")
            ok += 1
        except Exception as e:
            print(f"{t}: FAILED — {e}", file=sys.stderr)
        time.sleep(0.3)  # SEC allows 10 requests/second; stay well under
    if companies and ok == 0:
        sys.exit("No filings downloaded.")


if __name__ == "__main__":
    main()
