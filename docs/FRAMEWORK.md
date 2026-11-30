# Framework notes

The dashboard implements the valuation framework from Applied Security Analysis
(Yale SOM, Prof. Paul Johnson; *Pitch the Perfect Investment*, Sonkin & Johnson).
All math lives in [`assets/js/model.js`](../assets/js/model.js) as pure functions and is
tested against the course Excel models in [`tests/model.test.mjs`](../tests/model.test.mjs).

## 1. Decomposition of enterprise value

| Term | Formula | Template source row |
|---|---|---|
| Enterprise value | Price × Shares − Cash + Debt (incl. operating leases) | `Enterprise Value` |
| NOPAT (implied) | (EBITDA adj. − Maintenance capex) × (1 − tax rate) | `NOPAT (implied)` |
| Invested capital | PP&E (incl. leases) + (Current assets − Current liabilities) | `Total IC` |
| **EPV** | NOPAT ÷ WACC (10% by course convention) | `Earnings Power Value` |
| **PV of competitive advantage** | EPV − Invested capital | `Present value of competitive advantage` |
| **MiVoG** | EV − EPV | `Market Implied value of NOPAT growth` |
| MiVoG % of EV | MiVoG ÷ EV | |
| Market-implied growth (course rule) | MiVoG% × WACC | `Implied growth` |

So **EV = IC + PVCA + MiVoG**, the stacked bar on the Valuation view (the template's
"historical valuation" chart).

## 2. Return on invested capital

ROIC = NOPAT ÷ IC = (NOPAT ÷ Revenue) × (Revenue ÷ IC) = **margin × scale**.
EVA = NOPAT − WACC × IC. Because ROIC is a product, constant-ROIC curves are straight
lines on a log–log margin/scale chart (ROIC view).

## 3. Value of growth (Growth view)

The Growth lecture: *MiVoG = f(growth, duration, ROIC − WACC spread). Hold duration at
25 years and set WACC at 10%, then MiVoG = f(growth, ROIC).*

The dashboard makes that function explicit:

- Year-1 NOPAT = today's NOPAT (N₀). NOPAT grows at *g* for *N* years.
- Growth is funded: each year the company reinvests *g ÷ ROIC* of NOPAT, so
  free cash flow = NOPAT × (1 − g/ROIC).
- After year *N* growth stops: a no-growth perpetuity of NOPAT ÷ WACC.
- **Value of growth = PV(stream) − N₀ ÷ WACC.**

Properties (all unit-tested): with ROIC = WACC the value of growth is exactly zero;
above WACC growth adds value; below WACC it destroys value. The “required growth” on
the Growth view solves *Value of growth(g) = MiVoG* for *g* by bisection; when ROIC ≤
WACC no *g* can justify a positive MiVoG and the dashboard says so.

The course rule of thumb (MiVoG% × r) and the 25-year solve answer slightly different
questions, so both are shown and labelled.

## 4. EV change attribution

ΔEV(t) = ΔEPV(t) + ΔMiVoG(t): did value move because earnings power changed, or because
expectations changed? (The `growth` sheet in the course CMG workbook.)

## 5. What the dashboard deliberately leaves out

The final-presentation rubric penalises a DCF with a short explicit forecast period,
investment-banking comp tables (EV/EBITDA, P/E), and SWOT. None of those appear.

## 6. Design notes

- Colours: invested capital = 朱 vermilion, competitive advantage = 藍 indigo, growth =
  若竹 green, the same meaning on every chart. The palette was checked with a
  colour-vision-deficiency validator.
- Layout follows a working-tool style: IBM Plex Sans / Mono and Archivo, cool grey paper,
  yellow boxes only where the user can type, sources and formulas behind hover (i).
- One y-axis per chart; two measures with different units get two charts.
- Every chart has a hover tooltip; values are also in tables or the CSV export.
