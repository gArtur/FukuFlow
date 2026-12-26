# Performance view shows daily-weighted Modified Dietz for the selected range

The Dashboard and Asset Detail use the inclusive calendar window and selected owner/asset scope. The requested dates are preserved, including the latest requested closing day. Ordinary periods have an opening boundary at the preceding day's close. If there is no prior valuation and the first recorded day establishes an opening inventory, that close becomes the effective baseline. Its historical capital remains separate. Explicit first funding is a dated Investment Change. Legacy first valuations are estimated opening balances. A legacy zero Investment Change could have been an omitted capital figure, so it remains recorded without claiming known lifetime capital. Later scope additions use their observed market value as an estimated addition.

The shared result reports the measured opening day, closing day, actual valuation dates and observed coverage per asset. Carried valuations and uncertain movements are marked as estimates. With no new observations, no known opening basis or no closing valuation, the period result is unavailable. The absence of a rate does not erase a separately known monetary gain.

## Method

For an opening close on day 0, closing close on day D, and signed dated flows F_i on elapsed day d_i:

- Period Gain/Loss = closing value − opening value − sum(F_i).
- Weighted capital = opening value + sum(F_i × (D − d_i) / D).
- Period Return = Period Gain/Loss / weighted capital × 100, when the basis and evidence permit it.

Dates are counted in UTC-safe calendar days and the end-of-day convention gives a closing-day flow zero weight. Valuations are ordered by calendar date and Snapshot ID, with each day's closing valuation used once and all signed movements retained. Internal paired transfers are neutral when both assets are included and their in-transit value remains in the portfolio until arrival. A one-sided transfer is an external flow for that scope. Aggregate the valuations and dated flows before computing the rate. A non-positive or non-finite denominator makes the rate unavailable. It never substitutes a confirmed 0%.

Every Performance point applies this same method to the prefix ending on its date. The opening baseline is 0% when it can be established, the final plotted point equals the headline and a missing percentage remains a chart gap. The tooltip reads the monetary and percentage results independently. The Total Worth view also labels separately any known lifetime Gain/Loss, calculated from historical invested capital and the valuation. MAX and Custom with identical dates yield identical measured period results. The My Assets preference determines whether the cards and table show measured Dashboard-period figures or lifetime figures. Latest displayed asset values are labeled separately from period-end balances.

## Rationale and alternatives

Daily weighting accounts for capital actually at work during the period and avoids treating a late contribution as if it were present from the opening date. Independent GIPS fixtures establish 15.30612244898% for the June example and 7.548461471394573% for the four-year example. See the [methodology research](https://github.com/gArtur/FukuFlow/blob/9b4fd24/docs/research/portfolio-performance-methodology.md).

A geometrically linked series of time-weighted sub-period returns is a distinct metric and requires adequate contemporaneous observations. Annualization and monthly risk policy will be finalized in #84. The existing risk and remaining report/heatmap adapters are transitional within the controlled integration rollout.
