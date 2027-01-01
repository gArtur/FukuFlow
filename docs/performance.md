# Understanding portfolio performance

FukuFlow uses one calculation model for Dashboard, My Assets, Asset Detail, Insights, both Heatmaps and Snapshot preview. See the [calculation methodology and examples](adr/0001-performance-view-shows-period-return.md) for formulas, conventions and verified scenarios.

## Portfolio movements and valuation coverage

- An **Opening Balance** records an existing holding's first observed market value. Known or unknown historical Invested Capital is kept separately from new funding.
- An **Investment Change** is a signed external contribution or withdrawal on a Snapshot date.
- A **Transfer** links a departure and arrival between assets. If both assets are included in the selected scope, the movement is internal and its in-transit value stays in that portfolio. For a scope containing only one side, that movement is external.
- Valuation coverage distinguishes measured, estimated and unavailable results. Carried-forward valuations retain their actual dates. An unavailable rate does not erase a separately known monetary gain.

## Performance metrics

- **Period Gain/Loss** is the closing valuation minus the opening valuation and signed net external movements.
- **Period Return** is a daily-weighted Modified Dietz money-weighted estimate for the selected inclusive calendar window. Dated movements are weighted by their remaining time in that window.
- **Annualized Return** is the annual equivalent of the full-period Modified Dietz estimate, available for periods of at least one full year with valid compounding. Each exposed asset's opening and closing valuations must be within its configured 1, 3, 6 or 12 calendar-month validity interval, inclusive of the anniversary and preserving month end. A carried valuation is estimated. A holding withdrawn before the period with zero value and no activity needs no update. If the selected period cannot be annualized, the Dashboard tries a full `Trailing 12M` ending on the selected closing day. If closing valuations are overdue and neither calculation qualifies, it tries the preceding month end once and labels the result with its actual closing date. Metric details lists failed attempts and the assets and dates requiring updates.
- **Monthly Max Drawdown** is the largest observed monthly peak-to-trough decline within linked comparable monthly return segments.
- **Monthly Volatility** is sample standard deviation of comparable monthly returns in the longest contiguous valid segment, with the most recent segment preferred on ties. The app shows monthly observation counts and partial coverage.

Snapshot preview and individual Snapshot History entries compare with the preceding recorded valuation. For consecutive valuations on the same calendar day, Gain/Loss and return use the preceding valuation and subsequent Investment Change, with the return explicitly labeled as an estimate when the basis is positive. Calendar YTD, monthly risk and annualization use calendar evidence. A selected-period view of a single asset with only same-day observations can also display an estimated first-to-last return.

Lifetime Gain/Loss uses known historical Invested Capital. The Dashboard's Metric details button below the metrics explains each figure, identifies months with missing data, and provides the calculation methodology. Per-asset opening and closing dates and overdue valuations are available in the expandable Insights status.

## Reading Insights

Choose All or a household member to scope the portfolio. Dashboard, Insights and Portfolio Heatmap share this choice while navigating. In Insights, choose an individual asset from the asset filter or select **View Insights** on its Asset Detail page. The asset filter follows the selected household member. Insights opens on the last completed reporting period by default, with report settings available for opening period, comparison and display preferences.

Select a month, quarter or year and use the Summary or Waterfall to see the opening valuation, external Investment Changes, Gain/Loss and closing valuation. Performance by Asset ranks results and returns. Monthly Trends offers Chart, Table and Heatmap views and preserves the visible window when selecting a period within it. Choose a shared date-range preset or fixed Custom dates to inspect portfolio history. Privacy masks financial amounts while preserving visible percentages and chart trends.

Compare periods shows differences in available amounts and returns for two measured periods of the same type. When a recorded valuation is carried forward, the difference can be shown as estimated, with the affected assets and dates identified. A previously withdrawn asset with zero value throughout the period does not require another valuation. Missing opening values, incomplete scope and different measurement intervals still prevent a reliable comparison.

See also the [project terminology](../CONTEXT.md).
