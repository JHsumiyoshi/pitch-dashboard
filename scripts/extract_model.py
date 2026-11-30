#!/usr/bin/env python3
"""
Convert a filled-in course valuation workbook (Prof. Johnson's template) into
the JSON file the dashboard reads: data/companies/<TICKER>.json

Usage:
    python scripts/extract_model.py "path/to/CMG - September 2026.xlsx" --ticker CMG
    python scripts/extract_model.py model.xlsx --ticker ISRG --sheet ISRG --name "Intuitive Surgical"

How it works
------------
Rows are found by their LABEL (e.g. "Total IC", "NOPAT (implied)"), not by row
number, so it keeps working when a team inserts or deletes rows. Year columns are
read from the "Fiscal Year" header row (integers plus an optional "LTM").

The dashboard recomputes every framework metric (EPV, PV of competitive advantage,
MiVoG, ROIC = margin x scale ...) from these raw inputs, and the Excel's own
EPV / MiVoG are stored under "excelCheck" so you can confirm both agree.

Requires: pip install openpyxl
"""
import argparse, datetime as dt, json, re, sys
from pathlib import Path

try:
    import openpyxl
except ImportError:
    sys.exit("Missing dependency: run  pip install openpyxl")

# field -> accepted labels (case-insensitive, exact after trimming)
FIELDS = {
    "price":           ["Share Price", "Share Price:"],
    "shares":          ["Shares Outstanding"],
    "cash":            ["Less: Cash"],
    "debt":            ["Plus: Debt"],
    "ev":              ["Enterprise Value"],
    "revenue":         ["Revenue", "Revenues", "Total revenue"],
    "grossProfit":     ["Gross Profit"],
    "operatingProfit": ["Operating Profit", "Operating Income"],
    "netIncome":       ["Net Income"],
    "da":              ["D&A"],
    "ebitdaAdj":       ["EBITDA (adjusted)"],
    "maintCapex":      ["Maint. Capex", "Less: Capex Maint"],
    "capex":           ["CapEx", "Capex"],
    "taxRate":         ["tax rate"],
    "nopat":           ["NOPAT (implied)"],
    "ppe":             ["PP&E"],
    "nwc":             ["CA - CL"],
    "ic":              ["Total IC"],
    "wacc":            ["Cost of Capital", "WACC"],
}
CHECKS = {
    "epv":   ["Earnings Power Value"],
    "mivog": ["Market Implied value of NOPAT growth", "Market implied value of growth"],
}
REQUIRED = ["price", "shares", "cash", "debt", "revenue", "nopat", "ic"]


def norm(s):
    return re.sub(r"\s+", " ", str(s)).strip().lower()


def num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def load_rows(path, sheet):
    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    if sheet is None:
        sheet = wb.sheetnames[0]
    if sheet not in wb.sheetnames:
        sys.exit(f"Sheet '{sheet}' not found. Sheets: {wb.sheetnames}")
    return sheet, [list(r) for r in wb[sheet].iter_rows(values_only=True)]


def find_header(rows):
    for r in rows:
        for j, v in enumerate(r[:6]):
            if isinstance(v, str) and norm(v) == "fiscal year":
                cols, labels = [], []
                for k in range(j + 1, len(r)):
                    h = r[k]
                    if isinstance(h, (int, float)) and 1990 < h < 2100:
                        cols.append(k); labels.append(str(int(h)))
                    elif isinstance(h, str) and norm(h) == "ltm":
                        cols.append(k); labels.append("LTM")
                    elif isinstance(h, str) and norm(h).startswith("=") is False and labels and h.strip():
                        if h.strip().lower() not in ("december",):
                            break
                return cols, labels
    sys.exit("Could not find the 'Fiscal Year' header row.")


def label_match(cell, wanted, prefix):
    if not isinstance(cell, str):
        return False
    c = norm(cell)
    if not prefix:
        return c in wanted
    # prefix match: "Less: Cash ( 12/31 )" matches "less: cash", "Revenue, net" matches "revenue"
    return any(c.startswith(w) and len(c) > len(w) and not c[len(w)].isalnum() for w in wanted)


def find_series(rows, labels_wanted, cols, min_numeric=3):
    """Exact label match first; fall back to a prefix match."""
    wanted = {norm(l) for l in labels_wanted}
    for prefix in (False, True):
        for r in rows:
            if any(label_match(v, wanted, prefix) for v in r[:6]):
                vals = [num(r[c]) if c < len(r) else None for c in cols]
                if sum(v is not None for v in vals) >= min_numeric:
                    return vals
    return None


def find_dates(rows, cols):
    for r in rows:
        if any(isinstance(v, str) and norm(v) in ("share price date", "price date") for v in r[:6]):
            out = []
            for c in cols:
                v = r[c] if c < len(r) else None
                out.append(v.date().isoformat() if isinstance(v, dt.datetime) else None)
            return out
    return [None] * len(cols)


def find_title(rows):
    for r in rows[:4]:
        for v in r[:6]:
            if isinstance(v, str) and v.strip() and not v.startswith("="):
                return v.strip()
    return None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("xlsx")
    ap.add_argument("--ticker", required=True)
    ap.add_argument("--sheet", help="main financials sheet (default: sheet named like the ticker, else first)")
    ap.add_argument("--name", help="company name (default: read from the sheet title)")
    ap.add_argument("--out", help="output path (default: data/companies/<TICKER>.json)")
    a = ap.parse_args()

    ticker = a.ticker.upper()
    wb_names = openpyxl.load_workbook(a.xlsx, read_only=True).sheetnames
    sheet = a.sheet or next((s for s in wb_names if s.upper() == ticker), None)
    sheet, rows = load_rows(a.xlsx, sheet)
    cols, periods = find_header(rows)

    series, missing = {}, []
    for key, labels in FIELDS.items():
        s = find_series(rows, labels, cols)
        if s is None:
            missing.append(key)
        else:
            series[key] = s
    hard = [k for k in REQUIRED if k in missing]
    if hard:
        sys.exit(f"Required rows not found: {hard}. Check the labels in column B/D match the template.")

    checks = {k: find_series(rows, v, cols) for k, v in CHECKS.items()}
    out = {
        "ticker": ticker,
        "name": a.name or find_title(rows) or ticker,
        "currency": "USD",
        "units": "millions (per-share data in USD)",
        "source": {
            "file": Path(a.xlsx).name,
            "sheet": sheet,
            "extracted": dt.date.today().isoformat(),
            "missingRows": missing,
        },
        "periods": periods,
        "priceDates": find_dates(rows, cols),
        "series": series,
        "excelCheck": {k: v for k, v in checks.items() if v},
    }
    dest = Path(a.out) if a.out else Path(__file__).resolve().parent.parent / "data" / "companies" / f"{ticker}.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out, indent=1, default=lambda x: round(x, 6)))
    print(f"wrote {dest}  periods={periods[0]}..{periods[-1]}  missing optional rows={missing or 'none'}")


if __name__ == "__main__":
    main()
