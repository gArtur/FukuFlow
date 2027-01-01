# FukuFlow

A single-user personal wealth management dashboard. This glossary fixes the language used across the portfolio, its charts, and its time-series snapshots.

## Language

### Portfolio & value

**Total Worth**:
The current aggregate market value of the whole portfolio (sum of each asset's latest value). Also the name of the dashboard's main chart card, and the name of that chart's currency view.
_Avoid_: net worth, balance, total value.

**Invested Capital**:
The cumulative net capital deployed into the portfolio over time - the sum of recorded historical opening capital and subsequent signed Investment Changes. Drawn as a line on the chart.
_Avoid_: cost basis, principal, deposits, contributions.

**Gain/Loss**:
Measured Period Gain/Loss is the closing valuation minus the opening valuation and signed net external Investment Changes (including scope additions when needed). Lifetime Gain/Loss is the latest Total Worth minus known cumulative Invested Capital. Both monetary amounts are independent of whether their percentage is available.
_Avoid_: profit, return amount, P&L.

### Chart views

**Performance** (view):
The chart view that plots **Period Return** - the return accumulated *within the selected time range*, rebased so the first point of the range is 0%. The Invested Capital line is drawn flat at 0% as that starting baseline, so the line shows how the portfolio moved during the period, independent of where it stood before.
_Avoid_: returns view, ROI chart, percentage mode.

**Period Return**:
The full-period Modified Dietz money-weighted estimate from the effective opening close to the closing date. Divide Period Gain/Loss by opening value plus each signed external Investment Change weighted by the remaining calendar days / elapsed calendar days (EOD convention). The chart starts at its established 0% baseline; the final point equals the headline. A non-positive or invalid weighted basis, missing observation or missing opening/closing evidence yields an unavailable rate.
_Avoid_: ROI (which implies an all-time figure), TWR.

**Annualized Return**:
Annual equivalent of the full-period Modified Dietz estimate, shown only for valid compounding and adequate valuation coverage over at least one complete calendar year. Opening and closing valuations remain eligible until their configured calendar-month anniversary inclusive, preserving month end. Carried valuations are estimates. Full anniversary years count exactly backwards from the closing date, including leap years; actual days determine any partial year. An eligible trailing annual estimate may use the selected close or the preceding month end, with the latter date shown explicitly.
_Avoid_: bare CAGR for cash-flow-adjusted returns, annualized short-term performance.

**Monthly Volatility**:
Sample standard deviation of at least two comparable complete-month Modified Dietz returns within the longest contiguous linked segment, with the most recent segment preferred on ties. Coverage and observation count are visible. Expressed at monthly cadence.

**Monthly Max Drawdown**:
Largest observed monthly peak-to-trough decline in geometrically linked Modified Dietz estimates (an estimated TWR wealth index). Invalid or missing monthly observations break linkage; total loss ends a segment and later funding starts another. Partial coverage and observation cadence are identified.
**Total Worth** (view):
The chart view that plots actual currency values: the Total Worth line plus the Invested Capital line, which steps upward as capital is deposited over time.
_Avoid_: value mode, absolute view, portfolio value.

**Privacy** (a.k.a. Hide):
An independent toggle that masks the actual monetary figures (header amount, axis labels, tooltips) while leaving the chart shape and the active view unchanged.
_Avoid_: blur mode, incognito.

### Asset views

**My Assets**:
The dashboard section listing every asset, shown as either the Cards View or the Table View.
_Avoid_: holdings, positions, movers.

**Cards View**:
The default My Assets layout - one card per asset showing its value, Gain/Loss and a sparkline.
_Avoid_: tiles, grid view.

**Table View**:
The alternative My Assets layout - a sortable table with one row per asset, showing the same data in orderable columns. On narrow screens only the highest-priority columns (name, value, percentage) are shown.
_Avoid_: list view, grid.

### Time series

**Snapshot**:
A recorded value of an asset on a given date, optionally carrying an investment change.
_Avoid_: entry, update, transaction, reading.

For consecutive Snapshots on the same calendar day, the preview and Snapshot History Period Gain/Loss use the preceding Snapshot as an estimated opening valuation, with the new Investment Change deducted and a positive preceding value required for a return. YTD and Lifetime Gain/Loss retain their canonical methodologies. A selected period for one asset with only same-day observed valuations estimates its return across the first and last valuations on that day, retaining all subsequent Investment Changes. Monthly risk and annualized statistics continue to require calendar-period coverage.

**Investment Change**:
The net cash flow into or out of an asset recorded on a snapshot (deposit positive, withdrawal negative). Summed with recorded historical opening capital it produces Invested Capital.
_Avoid_: flow, contribution, deposit (as the field name).

**Opening Balance**:
The first recorded market valuation for an existing holding. Historical Invested Capital can be known or unknown and is kept separately from any dated Investment Change. A legacy first Snapshot without classification supplies an estimated opening valuation; its numeric capital and original date are preserved. An opening balance appearing later within an already measured scope is a scope addition and has estimated coverage.

**Transfer**:
A paired, explicitly linked departure and arrival between assets. When both assets are included in the scope, the movement is internal and its amount is counted as in-transit value between the two recorded dates. With only one asset included, its signed leg is an external Investment Change. Unmatched and unclassified legacy movements retain their recorded amounts with estimated classification.

**Sub-period Return**:
The cash-flow-adjusted return over a single sub-period (typically one calendar month), independently calculated with dated weighted movements. Linking these estimates geometrically for risk is distinct from the full-period money-weighted Modified Dietz estimate. Insights, Portfolio and Asset Heatmaps use the same calendar-period estimates and show actual valuation dates when carried forward. Monthly risk uses geometrically linked comparable observations.
_Avoid_: sub-period gain, raw monthly change.


## Relationships

- An asset's derived columns are always re-derived from its **Snapshot** history, never nudged incrementally. `currentValue` holds the asset's latest **Total Worth** (the latest snapshot's value, by `date DESC, id DESC`); `purchaseAmount` holds its **Invested Capital** (`SUM(investmentChange + COALESCE(openingCapital, 0))`). A single `reconcileAsset` operation (`server/db-helpers.js`) enforces this invariant; every snapshot add/update/delete calls it inside a transaction, and startup initialization runs that operation over all assets in a transaction. Deleting the final Snapshot clears its derived value and capital. Startup and restoration may preserve a legacy imported value for an asset that has no recorded Snapshot. The column names are historical and are not renamed.
- The **Total Worth** chart card offers two **views**: **Performance** (percentage) and **Total Worth** (currency).
- **Performance** plots **Period Return** from the effective opening close. The requested calendar interval remains explicit. The first recorded opening balance may establish the effective baseline. Valuation coverage is measured, estimated or unavailable; actual dates are preserved whenever a valuation is carried forward.
- **Invested Capital** at a date = recorded historical opening capital plus the running sum of every **Investment Change** up to that date.
- **Privacy** is orthogonal to the active view - it hides figures in either view.
- The **My Assets** section offers two **views**: **Cards** (default) and **Table**. Sorting applies to the **Table View** only; **Cards View** stays ordered by name.

## Example dialogue

> **Dev:** "In the Performance view, why does the line always start at zero, even for a 1-year window?"
> **Domain expert:** "Because Performance shows **Period Return** - how the portfolio moved *during the selected range*, not since inception. The start of the range is the 0% baseline (that's the flat Invested Capital line), so you read off how much you're up or down for this period. Switch to the Total Worth view and that same baseline becomes the wavy capital-deployed line in currency."

## Flagged ambiguities

- "Total Worth" names both the chart card and its currency view. Resolved as intentional: the currency view *is* the total worth, so the toggle label and card concept coincide. The percentage view is the only one needing a distinct name - **Performance**.
- "Invested capital" vs "cost basis" - use **Invested Capital** everywhere; it includes recorded historical opening capital and subsequent signed Investment Changes.
- "view" labels two distinct toggles: **chart views** (Performance / Total Worth) and **asset views** (Cards / Table). They live in different sections and are unrelated.
- "list or table" - resolved to a single **Table View** (sortable rows). "List" is an avoided alias, not a separate view.
