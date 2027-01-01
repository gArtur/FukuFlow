<div align="center">
  <img src="public/logo.png" alt="FukuFlow logo" width="80" />
  <h1>FukuFlow</h1>
  <p><strong>Your wealth. Your data. Your control.</strong></p>
  <p>A self-hosted personal wealth tracker for individuals and families.<br />Track your investments, understand portfolio performance, and keep your financial data under your control.</p>
  <p>
    <a href="https://github.com/gArtur/FukuFlow/actions/workflows/ci.yml"><img src="https://github.com/gArtur/FukuFlow/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
    <a href="https://github.com/gArtur/FukuFlow/releases/latest"><img src="https://img.shields.io/github/v/release/gArtur/FukuFlow" alt="Latest release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
  </p>
  <p><a href="#quick-start">Quick Start</a> · <a href="https://github.com/gArtur/FukuFlow/releases/latest">Download for Windows</a> · <a href="#features">Features</a> · <a href="#documentation">Documentation</a></p>
  <a href="assets/readme/dashboard.png"><img src="assets/readme/dashboard.png" alt="FukuFlow Dashboard with asset allocation, Total Worth, and investment cards" width="100%" /></a>
  <p><sub>All screenshots use fictional portfolio data.</sub></p>
</div>

## Why FukuFlow?

- **See your whole portfolio.** Track investments across asset categories and family members in one place.
- **Understand what changed.** Separate external contributions from investment gains and losses, account for internal transfers, and compare results across periods.
- **Own your financial data.** Run FukuFlow on your own machine or server with a local SQLite database, password protection, backups, and no required cloud account.

## Quick Start

### Docker

Run the latest stable image. Set a long, unique `JWT_SECRET` before running the command.

```bash
docker run -d --name fukuflow-app --restart unless-stopped \
  -p 127.0.0.1:3001:3001 \
  -v fukuflow-data:/app/server/db \
  -e JWT_SECRET=replace_with_a_long_random_secret \
  ghcr.io/gartur/fukuflow:latest
```

Open [http://localhost:3001](http://localhost:3001) and follow the setup wizard. Your data is saved in the Docker volume. See [installation and updates](docs/installation.md) for image tags, Docker Compose, and remote deployment.

### Windows

Download the portable `fukuflow.exe` from the [latest release](https://github.com/gArtur/FukuFlow/releases/latest), launch it, and open the app from the system tray. It stores data in `%APPDATA%\FukuFlow\wealth.db`.

## Features

### Portfolio overview

Explore Total Worth, Invested Capital, asset allocation and lifetime or period performance. All portfolio views share a daily-weighted Modified Dietz return estimate. View Annualized Return (with a labeled Trailing 12M estimate when appropriate), Monthly Max Drawdown and Monthly Volatility. Expand Metric details for definitions, data coverage and calculation methodology. Switch between asset cards and a sortable table.

### Investment insights

Understand what drove changes in your wealth. Compare monthly, quarterly or yearly results for your entire portfolio, a household member or an individual asset, including estimated differences when valuations are carried forward. Select an asset in Insights or open its report directly from Asset Detail with **View Insights**. Inspect valuation dates, the waterfall, asset rankings and coordinated chart, table and heatmap views with consistent date ranges.

<a href="assets/readme/insights.png"><img src="assets/readme/insights.png" alt="FukuFlow Insights with period summary, asset rankings, and monthly trends" width="100%" /></a>

### Portfolio heatmap

Explore comparable monthly returns for your portfolio and individual investments. Spot strong and weak periods, see missing observations, and inspect valuation coverage.

<a href="assets/readme/heatmap.png"><img src="assets/readme/heatmap.png" alt="Portfolio Heatmap showing monthly returns across six investments" width="100%" /></a>

### Household and asset management

Track investments across household members, add assets with optional initial valuations, record opening balances and dated Snapshots, and import existing history from CSV. Preview Gain/Loss when recording or editing a Snapshot, including clearly labeled same-day return estimates. Record linked transfers between assets with calculated post-transfer values, editable estimates and separate departure and arrival dates.

<a href="assets/readme/transfer.png"><img src="assets/readme/transfer.png" alt="Linked asset transfer with calculated balances and editable post-transfer values" width="100%" /></a>

### Guided setup

Build your portfolio in four guided steps: set preferences, add people, add assets, and review the household overview. Record optional initial valuations when adding assets or enter them later. Preview Total Worth, Invested Capital and Gain/Loss, save progress as you go, and resume setup from Dashboard or Settings. Automatic setup reminders stop once your portfolio has valuation history.

<a href="assets/readme/onboarding.png"><img src="assets/readme/onboarding.png" alt="Four-step onboarding wizard with grouped household portfolio review" width="100%" /></a>

### Privacy, flexibility, and accessibility

Mask monetary amounts with Privacy mode, keep trends visible, export and restore backups, and choose a light, dark, or high-contrast theme. FukuFlow works on desktop and mobile browsers.

<table>
  <tr>
    <td width="42.5%"><a href="assets/readme/dashboard-light.png"><img src="assets/readme/dashboard-light.png" alt="Light theme" /></a><br /><strong>Light theme</strong></td>
    <td width="42.5%"><a href="assets/readme/privacy.png"><img src="assets/readme/privacy.png" alt="Privacy mode with monetary amounts masked" /></a><br /><strong>Privacy mode</strong></td>
    <td width="15%"><a href="assets/readme/mobile.png"><img src="assets/readme/mobile.png" alt="Mobile dashboard" /></a><br /><strong>Mobile</strong></td>
  </tr>
</table>

<details>
<summary>More screenshots</summary>

**Individual asset Insights**

![Insights filtered to one asset, showing its period summary and monthly trends](assets/readme/insights-asset.png)

**Optional initial valuation**

![Add Asset with optional first valuation](assets/readme/add-asset.png)

**Onboarding asset setup**

![Onboarding assets with optional valuation and portfolio preview](assets/readme/onboarding-assets.png)

**Snapshot preview**

![Snapshot preview showing the estimated Gain/Loss of a recorded valuation](assets/readme/snapshot.png)

**Metric details and Trailing 12M**

![Metric details with definitions and data coverage](assets/readme/metric-details.png)

**Period comparison**

![Insights period comparison](assets/readme/compare.png)

**Waterfall analysis**

![Waterfall analysis](assets/readme/waterfall.png)

**High-contrast theme**

![High-contrast theme](assets/readme/dashboard-high-contrast.png)

</details>

## Documentation

- [Installation and updates](docs/installation.md)
- [Portfolio performance and Insights](docs/performance.md) · [Calculation methodology and examples](docs/adr/0001-performance-view-shows-period-return.md)
- [Development, testing, and builds](docs/development.md)
- [API reference](docs/api.md)
- [Contributing](CONTRIBUTING.md)

## Built with

React · TypeScript · Vite · Chart.js · Node.js · Express · SQLite (built-in Node.js driver)

## License

FukuFlow is available under the [MIT License](LICENSE). Third-party dependencies retain their respective licenses.

<sub>Fuku (福) means good fortune. FukuFlow reflects the steady flow and management of wealth.</sub>
