# Performance view shows daily-weighted Modified Dietz for the selected range

Dashboard, My Assets, Asset Detail, Insights, both Heatmaps and Snapshot preview use one inclusive calendar window and selected owner/asset scope. The requested dates are preserved, including the latest requested closing day. Ordinary periods have an opening boundary at the preceding day's close. If there is no prior valuation and the first recorded day establishes an opening inventory, that close becomes the effective baseline. Its historical capital remains separate. Explicit first funding is a dated Investment Change. Legacy first valuations are estimated opening balances. A legacy zero Investment Change could have been an omitted capital figure, so it remains recorded without claiming known lifetime capital. Later scope additions use their observed market value as an estimated addition.

The shared result reports the measured opening day, closing day, actual valuation dates and observed coverage per asset. Carried valuations and uncertain movements are marked as estimates. Estimate details are available in the valuation status and metric information disclosure, and through accessible descriptions and hover details on individual results without repeating a visible label beside each value. With no new observations, no known opening basis or no closing valuation, the period result is unavailable. The absence of a rate does not erase a separately known monetary gain.

## Method

For an opening close on day 0, closing close on day D, and signed dated flows F_i on elapsed day d_i:

- Period Gain/Loss = closing value − opening value − sum(F_i).
- Weighted capital = opening value + sum(F_i × (D − d_i) / D).
- Period Return = Period Gain/Loss / weighted capital × 100, when the basis and evidence permit it.

Dates are counted in UTC-safe calendar days and the end-of-day convention gives a closing-day flow zero weight. Valuations are ordered by calendar date and Snapshot ID, with each day's closing valuation used once and all signed movements retained. Internal paired transfers are neutral when both assets are included and their in-transit value remains in the portfolio until arrival. A one-sided transfer is an external flow for that scope. Aggregate the valuations and dated flows before computing the rate. A non-positive or non-finite denominator makes the rate unavailable. It never substitutes a confirmed 0%.

Every Performance point applies this same method to the prefix ending on its date. The opening baseline is 0% when it can be established, the final plotted point equals the headline and a missing percentage remains a chart gap. The tooltip reads the monetary and percentage results independently. The Total Worth view also labels separately any known lifetime Gain/Loss, calculated from historical invested capital and the valuation. MAX and Custom with identical dates yield identical measured period results. The My Assets preference determines whether the cards and table show measured Dashboard-period figures or lifetime figures. Latest displayed asset values are labeled separately from period-end balances. Snapshot History uses the same canonical period, year-to-date and lifetime calculations. Earlier same-day records are identified as estimates; the daily close retains all signed movements and resolves the final valuation by Snapshot ID. CSV exports use this same close order.

## Rationale and alternatives

Daily weighting accounts for capital actually at work during the period and avoids treating a late contribution as if it were present from the opening date. Independent GIPS fixtures establish 15.30612244898% for the June example and 7.548461471394573% for the four-year example. See the [methodology research](https://github.com/gArtur/FukuFlow/blob/9b4fd24/docs/research/portfolio-performance-methodology.md).

## Annualized Return

Annualized Return is the annual equivalent of the single full-period Modified Dietz estimate, `(1 + R)^(1 / years) - 1`. It requires at least one full calendar year and current effective boundary valuations according to each exposed asset's configured valuation frequency, using the same calendar-month freshness rule as Insights. Previously liquidated holdings with known zero value throughout the period and no movement are exempt, even if a zero valuation was recorded during that period. Count completed anniversaries as whole years and divide remaining actual calendar days by the actual elapsed days between the adjacent anniversaries. February 29 anniversaries are clamped to February 28 in non-leap years. A complete leap calendar year therefore annualizes to the same period rate. A valid total loss can annualize to −100%. A return below −100%, invalid weighted capital, missing or overdue boundary valuation or less than a full measured year is unavailable. The Dashboard information disclosure identifies this as a Modified Dietz estimate, including when there are external flows. A legacy opening classification can supply a disclosed estimate when the market-value boundaries are recorded.

## Monthly risk estimates

Monthly Volatility and Monthly Max Drawdown use the same dated-flow weighted return separately for each complete calendar month. Each exposed asset must have valuations observed in the opening and closing months (or recorded new funding from zero exposure); a previously liquidated holding with known zero value and no movement adds no exposure. An intra-month last valuation can be carried to month-end as an explicitly estimated observation. The preceding month's valuation cannot be carried across an unobserved month and counted as a fresh monthly risk observation. Partial starting/ending months are outside this monthly series. Invalid compounding, negative portfolio value, incomplete scope and non-positive weighted bases do not enter the series.

We geometrically link the valid contiguous observations into an estimated time-weighted (TWR) wealth index, with each segment starting at one. This is a separate estimate from the single full-period money-weighted Modified Dietz rate. Missing/invalid months break the path. Total loss reaches zero and gives −100% drawdown; later funding begins an independent segment. The most negative observed monthly peak-to-trough drawdown across those separately linked segments is reported; intra-month troughs are not measured. Partial coverage is labeled when the selected interval has gaps, incomplete monthly endpoints or multiple segments. Monthly Volatility is sample standard deviation (`sqrt(sum((r_i - mean)^2) / (n - 1))`) for the longest contiguous segment of at least two valid observations, preferring the latest segment on ties. The UI labels observation count, coverage and the exact segment used for volatility. Volatility is monthly, without annualization. Best/Worst Month in Portfolio Heatmap use these same comparable observations.

## Release behavior and examples

| Scenario | Updated behavior |
| --- | --- |
| Official June example, opening 100,000, closing 135,000, flows −2,000 Jun 6 and +20,000 Jun 11 | Gain/Loss +17,000 and Period Return +15.31% (previous simplified basis yielded +14.41%). |
| Existing opening holding worth 150 with historical capital 100 and later value 170 | Lifetime Gain/Loss +70; measured Gain/Loss +20 and Period Return +13.33%, including equivalent MAX and Custom intervals. |
| Opening value 100 and a closing-day withdrawal of 120, leaving zero | Measured Gain/Loss +20 and Period Return +20.00%. Zero closing value remains a valid recorded Snapshot. |
| Official four-year GIPS example | Period Return +7.55%; Annualized Return +1.84%. A partial-year return no longer displays an annualized percentage. |
| January-to-April observations with missing February and March | Period results may be estimated for the wider window, but no single observed monthly risk return is inferred across the gap. A genuinely flat measured month remains 0%. |
| Existing holding or linked movement imported from a backup or CSV | Source values, dates, capital and notes are retained. Historical opening capital is separate from signed flows; unclassified legacy movements are flagged as estimates. Legacy CSV retains zero and negative valuations, including full withdrawals. |

Explicit range defaults, relative Trends anchor and opening-period selection retain their saved behavior. Fixed Custom dates remain selected when changing owners. All compatible financial values are rendered from the shared result; no screen substitutes zero for an undefined percentage or uses the old simplified denominator.
