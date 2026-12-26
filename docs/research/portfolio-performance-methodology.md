# Portfolio performance methodology

Research date: 2026-12-26. Scope: measurement of historical performance in FukuFlow, a personal wealth dashboard. CFA Institute's GIPS standards provide the methodological reference for portfolio reporting. The product recommendations below use that reference without claiming GIPS compliance.

## Decision summary

- Use one full-period, daily weighted Modified Dietz calculation for Period Return. This preserves the intention of ADR-0001 and corrects its current unweighted calculation. The chart's final Performance point, Summary, applicable My Assets results, Insights and Heatmap for the same scope and interval must agree.
- Calculate period Gain/Loss independently of the return denominator. A valid monetary result may exist when a percentage return is unavailable.
- Treat the first recorded Snapshot of an existing asset as an opening valuation with opening Invested Capital. Historical invested capital supplied during onboarding is not a dated external cash flow. A genuinely known new funding event and an existing investment entering the measurement scope need distinct treatment.
- Resolve the selected range against one calendar and one Snapshot history. The opening and ending valuations and their coverage/quality are shared by every consumer.
- Provide annualized Modified Dietz as an approximate annual equivalent only for measured periods of at least one calendar year. Use an explicit metric label rather than a bare CAGR label when external flows are present. XIRR is an optional additional direct money-weighted metric, not a prerequisite for the correction.
- Build risk metrics from a separate series of equal-length, contiguous and valid subperiods. Use an appropriately labeled estimated linked return series where exact intervening valuations are unavailable.

## 1. Return methodology

### Primary-source findings

CFA Institute's *GIPS Standards Handbook for Firms*, provision 2.A.29 discussion, allows a single Modified Dietz MWR across the entire reported period. Provision 2.A.24 and its discussion distinguish this from estimating TWR by geometrically linking independently calculated subperiod returns. The cash flow convention may be beginning or end of day, provided it is applied consistently. Provision 2.A.23 describes professional TWR end-of-period valuation and large-flow revaluation requirements, and provision 2.A.28 requires period-end valuations for MWR. [GIPS Firms Handbook, Calculation Methodology](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/).

Using decimal rates and positive cash flows into the measured portfolio:

```text
G = V_end - V_open - sum(CF_i)
D = calendar days from opening valuation date to ending valuation date
w_i = (D - calendar days from opening valuation date to CF_i date) / D
B = V_open + sum(w_i * CF_i)
R_MD = G / B
```

The weights above assume end-of-day cash flows. A closing-day flow has weight zero. Modified Dietz is an estimate; the approximation becomes weaker for large flows and nonlinear performance, so contemporaneous valuations are particularly valuable. [GIPS Firms Handbook, Modified Dietz discussion](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/).

### Reproducible reference fixture

The official handbook's 2.A.24 example uses an opening valuation of 100,000 on May 31, a withdrawal of 2,000 on June 6, an addition of 20,000 on June 11, and a closing value of 135,000 on June 30. The month is 30 calendar days. With end-of-day timing:

| Quantity | Value |
|---|---:|
| Net external cash flows | 18,000 |
| Gain/Loss | 17,000 |
| Withdrawal weight | 24/30 |
| Addition weight | 19/30 |
| Weighted capital | 111,066.6666666667 |
| Modified Dietz return | **15.30612244898%** |

This calculation follows the [CFA Institute example](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/). A test may use a fixed calendar year such as 2025 without changing the June weights. The previous FukuFlow investigation found 14.40677966% because it used `100000 + 18000` as the denominator.

The reference handbook also supplies a second validation case for a four-year MWR under 2.A.29. Its dates and signed cash flows, in order, are 2016-12-31 +2,000,000 (opening), 2017-01-08 +200,000, 2017-12-24 −50,000, 2018-02-20 −200,000, 2018-03-06 +150,000, 2018-12-11 −20,000, 2019-06-25 +100,000, 2019-07-03 +30,000, 2019-08-14 −50,000, 2020-03-21 −200,000, 2020-06-04 +80,000, 2020-11-22 −50,000, 2020-12-03 +150,000. Closing value on 2020-12-31 is 2,300,000. Opening-to-close elapsed days are 1461. Expected cumulative MWR is 7.55% rounded; annual equivalent over four calendar years is 1.84% rounded. [GIPS Firms Handbook, MWR discussion](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/).

### Product-specific financial contract

- Keep `G` as a signed currency amount, even when `R_MD` is unavailable. At opening 100, closing 0 and a closing-day withdrawal of 120, `G = 20`, `B = 100` and `R_MD = 20%` under the selected convention. At an opening of 100 and closing of 0 with no withdrawal, `G = -100` and `R_MD = -100%`.
- When the known gain is zero and the capital base is strictly positive, return a valid zero. If the denominator is zero or negative, the period has no positive weighted investment base for the selected return method. Return an explicit unavailable status; preserve a calculable gain and never emit NaN, infinity, a fabricated 0%, or a sign-reversed percentage. This is a deliberate conservative product policy for a long-oriented wealth dashboard, not a claim that the GIPS handbook universally prescribes this numerical guard.
- Near-zero positive denominators can produce extreme but mathematically valid estimates. Reject unrepresentable or nonfinite arithmetic and surface the result's quality rather than clipping return values to cosmetically acceptable limits.
- A zero-duration opening point is a presentation baseline at zero, not a measured percentage. Later points use their own elapsed days and flows up to their respective closing dates.
- All currency amounts and daily-weighted flows are aggregated before the portfolio-level percentage is computed. Ratios of individual assets must not be added or averaged as a substitute for an aggregate result. Period Gain/Loss is additive across consistently scoped assets with known bases.
- Round only for display. Store calculation values at full precision appropriate to the existing monetary representation. Validate independent worked examples before asserting equality against another application calculation.

## 2. Annualization and alternative measures

The GIPS handbook's provision 2.A.12 excludes annualization of performance shorter than a year. Its four-year single-period Modified Dietz example converts the cumulative rate using `(1 + R)^(1/years) - 1`. These mechanics support the requested annual return feature without substituting a made-up short-period forecast. [GIPS Firms Handbook](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/).

Recommended product behavior:

- Determine complete calendar-year eligibility using actual effective measurement boundaries. A complete calendar year remains eligible across leap years. Use a documented year-fraction convention, preferably actual days divided by actual calendar-year length for any partial-year fraction, with complete calendar years counting as exactly one. Keep this convention versioned with the return method.
- Compute the annual equivalent of a valid cumulative Modified Dietz rate for a sufficiently covered period of at least one year. For exactly one measured year it equals the period rate. A valid total loss of 100% can annualize to −100%; a rate below −100%, an undefined base, or absent effective measurement data is unavailable for geometric annualization. Label the metric `Annualized return (Modified Dietz)` or equivalent with an estimate explanation. `CAGR` of opening and closing values is appropriate in the absence of external flows.
- When the effective closing valuation is unknown or stale, do not claim a confirmed annualized result through the requested ending date. A carried-forward estimate may be explicitly marked as such, with effective measurement dates and provenance. Prefer withholding annualization when boundaries or coverage are inadequate.
- XIRR is optional future functionality. It is an iterative annualized discount rate for irregular dated cash flows using a 365-day year in Excel. The investor perspective uses negative investments and positive withdrawals/terminal valuation. At least one of each sign is necessary. A numerical solver must also handle absence or nonuniqueness of roots, nonconvergence and validation of residuals. [Microsoft XIRR function documentation](https://support.microsoft.com/en-us/excel/functions/xirr-function?nochrome=true). For shorter-than-year displays use the actual-period equivalent of a valid annualized XIRR, `(1 + r_annual)^(D/365) - 1`. [GIPS Firms Handbook, 2.A.12](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/).
- Do not label linked TWR, direct XIRR and one-period Modified Dietz as interchangeable. They answer different measurement questions. FukuFlow's existing Period Return contract is best served by the single-period day-weighted estimate. An optional investor XIRR or comparison-oriented TWR can be displayed as a separately identified metric in a future product decision.

## 3. Valuation boundaries and inception semantics

The portfolio calculation must operate on a documented valuation convention before selecting financial formulas. Recommended convention for existing date-only Snapshots:

1. Use local calendar date IDs with calendar-day arithmetic rather than elapsed clock hours; this avoids daylight-saving and timezone off-by-one effects. Treat stored Snapshot dates as their documented business-calendar date. Inject the report date instead of obtaining the current date independently in each caller.
2. Resolve a requested inclusive range `[S, E]` through `E <= reportDate`. An asset with an existing prior close uses the close as of `S - 1` as its opening boundary. The last-day close and all dated external flows from `S` through `E` are included. Same-day flows are aggregated with their sign; the final same-day Snapshot by ID determines closing value, consistently with the persistence invariant.
3. If an actual opening valuation is unavailable, the first available recorded close can establish an effective opening date; its value is a baseline. A newly funded position with independently known zero starting valuation can use verified inception and actual funding flow. Unexplained missing opening capital or a late-imported existing position cannot be silently assumed to have earned its historical gain during the report period. Mark insufficient coverage or use a specifically disclosed scope entry treatment.
4. At any date, a carried-forward Snapshot is an as-of estimate, with the original valuation date retained. Report the requested and effective dates plus the freshness/coverage status. Do not equate an estimated closing value with a new observed Snapshot. Closing points and time labels must agree with the date selection.
5. MAX derives from the earliest eligible recorded valuation in the selected scope, not an arbitrary year-2000 floor. Calendar presets become resolved date intervals; an identical scope and resolved interval must always produce identical financial results, including Custom and MAX. Granularity changes display/grouping, never the meaning of the underlying date interval.
6. Preserve explicit calendar ranges when an owner change creates no data overlap; return a clear empty/unavailable status and leave the calendar editable. MAX may intentionally resolve to scope-specific history. Keep Custom calendar bounds stable across presets, and serialize validated preset, absolute range, opening selection and relative anchor where relevant.

### First Snapshot and existing Invested Capital

`CONTEXT.md` defines Investment Change as cash entering or leaving an asset and Invested Capital as cumulative net capital. The current onboarding asks for cumulative Invested Capital alongside the first value, then persists it in the first Snapshot's `investmentChange` field. Dates assigned to historical capital may therefore represent only the onboarding/valuation date. No return calculator can reconstruct unrecorded historical timing from these fields.

For an existing asset first valued at 150 with opening Invested Capital 100, preserve a lifetime difference of 50. That first close establishes a measured-period baseline of 150; a later valuation of 170 with no actual external flow produces measured Gain/Loss 20 and return 13.3333333333%. The lifetime difference is 70. This interpretation explains the observed +20/+70 inconsistency when MAX and Custom currently use different opening conventions.

Add an explicit provenance distinction between an opening valuation with known or unknown preexisting Invested Capital, a verified funding event, and a later dated Investment Change. Existing ambiguous first rows should have a deterministic backward-compatible interpretation as opening information; retain raw amounts and Snapshot history and avoid automatically rewriting them as newly dated transactions. If a data import provides independently known opening/transaction semantics, preserve that evidence. For an asset introduced partway through a portfolio report, separately classify verified new investment, internal transfer, or existing asset entering scope, and disclose incomplete historical data when the classification is unavailable.

## 4. Transfers, income and cash flow scope

An external cash flow is defined relative to the measured portfolio; a reallocation can be external at the asset/segment level and internal in the enclosing portfolio. Investment income and transaction costs are not capital additions, and fee treatment needs an explicit net/gross policy. [GIPS Q&A 4807](https://www.gipsstandards.org/qadatabase/4807/) and [Guidance Statement on the Treatment of Significant Cash Flows](https://www.gipsstandards.org/wp-content/uploads/2021/03/significant_cash_flows_gs_2011.pdf).

Implications for FukuFlow:

- Measure scope by the selected owner/assets. The same transfer is an outflow for the source asset and an inflow for the destination asset. When both sides belong to the selected scope and share the effective date, they cancel as external portfolio cash flows before return calculation.
- Transfers crossing dates or owner scopes cannot safely be classified from matching amounts alone. A linked transfer identifier, explicit source/destination, effective dates and custody/in-transit value policy are needed for accurate handling. Until the data records such facts, document the legacy behavior and classify ambiguous periods as estimates when ambiguity is detected. Do not invent transfer links, cash-in-transit valuations, or implied historical trades.
- The intended return is net of costs reflected in asset valuation. Reinvested income and fees deducted inside the measured portfolio appear through its valuation changes. Income paid out of the selected scope is a distribution crossing the measurement boundary. Explicit outside-paid fees and missing income/FX data may require new facts; results cannot be guaranteed as complete net or total return when relevant facts are absent.
- Aggregate all calculations in the same valuation currency. Multi-currency portfolios require time-consistent FX data and flow conversion before aggregation. No currency gain can be inferred from a display symbol or an undated current exchange rate.

## 5. Risk methodology and sparse Snapshots

For TWR, independently measured subperiod returns are linked as `product(1 + r_i) - 1`. True TWR uses valuations at each external flow with the timing convention applied to pre/post-flow values (or exact daily revaluations with a consistent daily-flow assumption); geometric linking of valid monthly Modified Dietz estimates is an approximate TWR when intermediate observations are missing. Twelve linked monthly Modified Dietz estimates are a different calculation from one full-year Modified Dietz MWR. [GIPS Firms Handbook, 2.A.23–2.A.24 and 2.A.41](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/).

The GIPS three-year annualized standard-deviation methodology under provision 4.A.1 uses 36 equally spaced monthly returns and multiplies monthly standard deviation by `sqrt(12)`; it permits either population or sample variance with documented consistent use. Provision 4.C.36 explains disclosure when the required frequency/coverage is absent. [GIPS Firms Handbook, Ex Post Standard Deviation](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/).

Recommended FukuFlow risk behavior:

- Use complete calendar-month subperiod boundaries and separately calculate each day's weighted in-month flows. Confirm observation coverage or mark an explicitly estimated monthly return. Do not label January-to-April as one monthly observation, insert a zero for missing February/March, or drop invalid returns and silently join across gaps.
- Build a linked wealth index from the valid contiguous subperiod returns. Drawdown at an observed point is `index / runningPeak - 1`, with `runningPeak` initially 1. Maximum drawdown is the most negative observation, displayed consistently with the current UI sign convention. A full-range drawdown requires coverage across the selected range. A partial interval may be reported only with explicit coverage. Monthly observations miss intra-month troughs; disclose the observation granularity. [CFA Institute, Performance Drawdowns in Asset Management](https://rpc.cfainstitute.org/research/cfa-digest/2018/01/dig-v48-n1-3).
- If a wealth index reaches zero, the drawdown is −100%; do not silently link a later newly funded position through a zero index. If the index or required return is invalid, report insufficient coverage unless a new measurement segment is identified.
- For a general personal-dashboard annualized volatility metric, use a selected, documented window of at least twelve consecutive complete months as a product threshold, with sample standard deviation `sqrt(sum((r_i - mean)^2)/(n-1)) * sqrt(12)` and period count displayed. A distinct monthly-only statistic can report sample standard deviation when at least two valid monthly observations are available. When reporting the specific GIPS-style three-year ex-post statistic, require exactly 36 monthly observations. An estimate from quarterly-only or forward-filled data cannot be labeled directly comparable monthly volatility. Product requirements may intentionally choose the stricter 36-month window instead.
- Require freshness/coverage for risk calculations. Available data for assets valued quarterly or annually can still support an appropriately labeled full-period Modified Dietz estimate if boundary valuations and dated capital flows exist. It cannot recover missing intra-quarter price paths or confirm month-by-month risk measures.

## 6. Implementation and acceptance implications

### Current implementation facts

`src/utils/performance.ts` and `src/utils/subPeriodReturn.ts` use opening value plus unweighted net flow as their denominator; the former's `includeStartInTimeline` changes the opening policy, while the latter's monthly series discards month keys before pairing values. The previous investigation also reproduced an absent historical closing point, an unguarded sub-year/negative-base CAGR, first Snapshot differences across Insights and Heatmap, stale cached dashboard dates, and a year-2000 MAX floor. `src/utils/insights.ts` and Heatmap currently perform overlapping calculations. The derived Asset columns and existing Snapshot histories must remain the facts used by the shared calculation.

### Invariants for the new module

- Identical scope, normalized dates and measurement policy imply identical period Gain/Loss, Period Return, quality and effective boundaries at every consumer. An unavailable value remains unavailable across the chart, Summary, My Assets and Heatmap.
- Performance ends on the headline return, with an explicit opening baseline; the tooltip and closing point reuse exactly the module's numerator and denominator interpretation.
- A no-flow positive-base period matches ordinary value return; a pure capital transfer or funding change at constant economic value creates zero gain when adequate data and a positive weighted base exist. Early versus late flow timing changes Modified Dietz when the same gain is measured over differing weighted capital; the two simulated June investments from 1000 with a 1000 addition and 2100 ending value yield 6% and 9.67741935% when the addition is on June 10 and June 29 respectively.
- A valid full liquidation preserves both lifetime and period gain and uses a legitimate zero closing value. Missing data, stale data and a true zero closing valuation stay distinguishable.
- Independent tests pin the clock, use documented financial fixture expectations and test through the shared report interface plus UI behavior. Test leap years, same-day Snapshot ID order, identical MAX/Custom dates, final-day flows, denominator zero/non-positive, zero-duration baseline, negative/undefined CAGR, opening classification, portfolio scope changes/transfers, sparse valuations, and interrupted risk chains. Existing navigation tests cover preset/anchor consistency and should be expanded where necessary.
- Update `CONTEXT.md` and ADR-0001 or supersede the methodology ADR to state the daily-weighted full-period contract, the inception and flow convention, measurement quality, and distinct risk-series methodology. Add versioning to any new stored classification of opening Snapshot/transfer/preference state. Preserve original financial records and recompute derived display results.

### Delivery strategy

Deliver the correct opening/closing measurement context and one fully wired Dashboard slice first. Migrate other views onto that interface in verifiable slices; reusing dated raw Snapshot flows is necessary even when displayed periods are monthly. Provide the affected metrics' quality information at each view before removing old formulas. Implement navigation/persistence rules once the date semantics are defined. Finish with cross-view invariants and updated methodology documentation.
