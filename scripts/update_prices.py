#!/usr/bin/env python3
"""
Download daily closing prices for every company in data/companies.json and write
data/prices/<TICKER>.json. Runs every weekday in GitHub Actions
(.github/workflows/update-prices.yml); you can also run it locally.

    python scripts/update_prices.py            # all tickers
    python scripts/update_prices.py CMG ISRG   # just these

Sources, tried in order (no API key needed):
  1. Yahoo Finance chart endpoint (split-adjusted closes)
  2. Stooq daily CSV (split-adjusted closes)

Closes are split-adjusted so they line up with the split-adjusted share prices in
the course Excel models. Existing history is kept and merged, so a failed day never
deletes data. Standard library only.
"""
import csv, datetime as dt, io, json, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = {"User-Agent": "Mozilla/5.0 (pitch-dashboard price updater)"}


def http_get(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def from_yahoo(ticker):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{ticker}?range=5y&interval=1d&includeAdjustedClose=false"
    data = json.loads(http_get(url))
    res = data["chart"]["result"][0]
    ts, closes = res["timestamp"], res["indicators"]["quote"][0]["close"]
    out = []
    for t, c in zip(ts, closes):
        if c is None:
            continue
        d = dt.datetime.fromtimestamp(t, dt.timezone.utc).date().isoformat()
        out.append([d, round(float(c), 4)])
    return out


def from_stooq(ticker):
    text = http_get(f"https://stooq.com/q/d/l/?s={ticker.lower()}.us&i=d")
    rows = list(csv.DictReader(io.StringIO(text)))
    if not rows or "Close" not in rows[0]:
        raise ValueError("no data")
    cutoff = (dt.date.today() - dt.timedelta(days=5 * 366)).isoformat()
    return [[r["Date"], round(float(r["Close"]), 4)] for r in rows if r.get("Close") and r["Date"] >= cutoff]


SOURCES = [("Yahoo Finance", from_yahoo), ("Stooq", from_stooq)]


def update(ticker):
    path = ROOT / "data" / "prices" / f"{ticker}.json"
    old = json.loads(path.read_text()) if path.exists() else {"closes": []}
    errors = []
    for name, fn in SOURCES:
        try:
            new = fn(ticker)
            if len(new) < 5:
                raise ValueError(f"only {len(new)} rows")
            merged = {d: c for d, c in old.get("closes", [])}
            merged.update({d: c for d, c in new})
            closes = sorted(([d, c] for d, c in merged.items()), key=lambda x: x[0])
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps({
                "ticker": ticker, "source": name, "adjusted": "split-adjusted close",
                "updated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
                "closes": closes,
            }, separators=(",", ":")))
            print(f"{ticker}: {len(closes)} closes, last {closes[-1][0]} = {closes[-1][1]} ({name})")
            return True
        except Exception as e:  # try the next source
            errors.append(f"{name}: {e}")
    print(f"{ticker}: FAILED — " + " | ".join(errors), file=sys.stderr)
    return False


def main():
    registry = json.loads((ROOT / "data" / "companies.json").read_text())
    tickers = [t.upper() for t in sys.argv[1:]] or [c["ticker"] for c in registry["companies"]]
    ok = 0
    for t in tickers:
        ok += update(t)
        time.sleep(1)  # be polite
    if ok == 0:
        sys.exit("No prices downloaded from any source.")


if __name__ == "__main__":
    main()
