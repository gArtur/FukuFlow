import { test, expect } from '../fixtures/pages.fixture';
import { seedPerson, deletePerson, seedAsset, seedSnapshot, getToken } from '../helpers/seed';

let token: string;
const persons: string[] = [];

test.beforeAll(async ({ request }) => {
    token = await getToken(request);

    // Seed 2 persons and 3 assets with snapshot history
    const alice = await seedPerson(request, token, 'Dashboard Alice');
    const bob = await seedPerson(request, token, 'Dashboard Bob');
    persons.push(alice, bob);

    const etfId = await seedAsset(request, token, {
        name: 'Dashboard ETF',
        ownerId: alice,
        category: 'etf',
        currentValue: 10000,
        purchaseAmount: 8000,
    });
    const cryptoId = await seedAsset(request, token, {
        name: 'Dashboard Crypto',
        ownerId: alice,
        category: 'crypto',
        currentValue: 5000,
        purchaseAmount: 3000,
    });
    const bondId = await seedAsset(request, token, {
        name: 'Dashboard Bond',
        ownerId: bob,
        category: 'bonds',
        currentValue: 7000,
        purchaseAmount: 7000,
    });

    // Add snapshots so charts have data
    const dates = ['2024-06-01', '2024-09-01', '2025-01-01'];
    for (const [assetId, values] of [
        [etfId, [8500, 9000, 10000]],
        [cryptoId, [3500, 4000, 5000]],
        [bondId, [8000, 7000, 7000]],
    ] as [string, number[]][]) {
        for (let i = 0; i < dates.length; i++) {
            await seedSnapshot(request, token, assetId, { value: values[i], date: dates[i] });
        }
    }
});

test.afterAll(async ({ request }) => {
    for (const id of persons) {
        await deletePerson(request, token, id);
    }
});

test.describe('04 - Dashboard display', () => {
    test('4.1 - TotalWorthChart renders with non-zero value', async ({ dashboard }) => {
        await dashboard.goto();
        await dashboard.expectTotalWorthVisible();
        // Value should contain a number (not be empty or $0)
        const valueText = await dashboard.totalWorthValue.textContent();
        expect(valueText).toBeTruthy();
        expect(valueText).not.toBe('$0');
    });

    test('Dashboard keeps consistent filter, chart and asset spacing across screen sizes', async ({
        dashboard,
    }) => {
        const { page } = dashboard;
        await dashboard.goto();
        const people = dashboard.familyFilter;
        const range = dashboard.timeRangeTabs;
        const worth = dashboard.totalWorthChart;
        const allocation = dashboard.allocationChart;
        const assets = page.getByRole('region', { name: 'My Assets' });
        await expect(dashboard.assetCards.first()).toBeVisible();

        for (const width of [1440, 768, 640, 390, 320]) {
            await page.setViewportSize({ width, height: 900 });
            const personBox = (await people.boundingBox())!;
            const rangeBox = (await range.boundingBox())!;
            const worthBox = (await worth.boundingBox())!;
            const allocationBox = (await allocation.boundingBox())!;
            const assetsBox = (await assets.boundingBox())!;
            const mainBox = (await page.getByRole('main').boundingBox())!;
            const firstCard = (await dashboard.assetCards.nth(0).boundingBox())!;
            const secondCard = (await dashboard.assetCards.nth(1).boundingBox())!;

            expect(
                worthBox.y - Math.max(personBox.y + personBox.height, rangeBox.y + rangeBox.height)
            ).toBeCloseTo(16);
            expect(
                assetsBox.y - Math.max(worthBox.y + worthBox.height, allocationBox.y + allocationBox.height)
            ).toBeCloseTo(16);
            expect(mainBox.y + mainBox.height - assetsBox.y - assetsBox.height).toBeCloseTo(24);
            if (width >= 1024) {
                expect(rangeBox.y).toBeCloseTo(personBox.y);
                expect(allocationBox.y).toBeCloseTo(worthBox.y);
                expect(allocationBox.x - worthBox.x - worthBox.width).toBeCloseTo(24);
            } else {
                expect(allocationBox.y - worthBox.y - worthBox.height).toBeCloseTo(
                    width <= 640 ? 8 : 16
                );
            }
            if (width <= 640) {
                expect(rangeBox.y - personBox.y - personBox.height).toBeCloseTo(8);
            }
            const cardGap =
                secondCard.y === firstCard.y
                    ? secondCard.x - firstCard.x - firstCard.width
                    : secondCard.y - firstCard.y - firstCard.height;
            expect(cardGap).toBeCloseTo(width <= 640 ? 8 : 16);
        }
    });

    test('4.2 - time range buttons toggle', async ({ dashboard }) => {
        await dashboard.goto();

        await dashboard.selectTimeRange('YTD');
        await expect(dashboard.page.getByTestId('time-range-YTD')).toHaveAttribute(
            'aria-pressed',
            'true'
        );

        await dashboard.selectTimeRange('5Y');
        await expect(dashboard.page.getByTestId('time-range-5Y')).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        await expect(dashboard.page.getByTestId('time-range-YTD')).toHaveAttribute(
            'aria-pressed',
            'false'
        );
    });

    test('Custom starts with the active range and discards invalid drafts', async ({
        dashboard,
    }) => {
        await dashboard.goto();
        const { page } = dashboard;
        await dashboard.selectTimeRange('YTD');
        await page.getByTestId('time-range-Custom').click();
        const dialog = page.getByRole('dialog', { name: 'Custom date range' });
        const initialMonth = await dialog.getByRole('heading', { level: 4 }).first().innerText();
        await dialog.getByRole('button', { name: 'Previous calendar page' }).click();
        await expect(dialog.getByRole('heading', { level: 4 }).first()).not.toHaveText(initialMonth);
        await dialog.getByRole('button', { name: 'Next calendar page' }).click();
        await expect(dialog.getByRole('heading', { level: 4 }).first()).toHaveText(initialMonth);
        const from = page.getByLabel('From', { exact: true });
        const to = page.getByLabel('To', { exact: true });
        await expect(from).toHaveValue(/^20[2-9]\d-01-01$/);
        await expect(to).not.toHaveValue('');
        await from.fill('2024-06-01');
        await to.fill('2024-09-01');
        const value = await dashboard.totalWorthValue.innerText();
        await from.fill('2025-01-01');
        await expect(page.getByRole('button', { name: 'Apply range' })).toBeDisabled();
        await expect(dashboard.totalWorthValue).toHaveText(value);
        await page.getByRole('button', { name: 'Cancel' }).click();
        await page.getByTestId('time-range-Custom').click();
        await expect(from).toHaveValue(/^20[2-9]\d-01-01$/);
        await page.getByRole('button', { name: 'Cancel' }).click();
    });

    test('4.3 - AllocationChart is visible', async ({ dashboard }) => {
        await dashboard.goto();
        await expect(dashboard.allocationChart).toBeVisible();
    });

    test('4.4 - asset cards show names and values', async ({ dashboard }) => {
        await dashboard.goto();
        const count = await dashboard.assetCards.count();
        expect(count).toBeGreaterThanOrEqual(3);

        await dashboard.expectAssetCard('Dashboard ETF');
        await dashboard.expectAssetCard('Dashboard Crypto');
        await dashboard.expectAssetCard('Dashboard Bond');
    });

    test('4.5 - navigate to heatmap page', async ({ dashboard, heatmap }) => {
        await dashboard.goToHeatmap();
        await heatmap.expectGridVisible();
    });

    test('4.6 - performance metrics row is visible with expected labels', async ({ dashboard }) => {
        await dashboard.goto();
        const metricsRow = dashboard.page.getByTestId('chart-metrics-row');
        await expect(metricsRow).toBeVisible();
        const text = await metricsRow.textContent();
        expect(text).toContain('Annualized Return');
        expect(text).toContain('Max Drawdown');
        expect(text).toContain('Volatility');
    });

    test('4.7 - metrics row remains visible after time range change', async ({ dashboard }) => {
        await dashboard.goto();
        await dashboard.selectTimeRange('YTD');
        await expect(dashboard.page.getByTestId('chart-metrics-row')).toBeVisible();
        await dashboard.selectTimeRange('MAX');
        await expect(dashboard.page.getByTestId('chart-metrics-row')).toBeVisible();
    });
});

test('Dashboard labels the range and matches Period Return at the chart endpoint', async ({
    dashboard,
}) => {
    await dashboard.goto();
    await dashboard.filterBy('Dashboard Alice');
    const chart = dashboard.totalWorthChart;
    const page = dashboard.page;
    await dashboard.selectTimeRange('MAX');
    await expect(chart.getByText('Invested Capital', { exact: true })).toBeVisible();
    await chart.getByRole('button', { name: 'Performance' }).click();
    await expect(chart.getByText('0% baseline')).toBeVisible();
    const plot = chart.getByRole('img');
    await expect(chart).toContainText('Period Return+25.00%');
    await expect(plot).toHaveAccessibleName(/Period Return.*0\.00%.*\+25\.00%/);
    await dashboard.selectTimeRange('Custom');
    await page.getByLabel('From', { exact: true }).fill('2024-06-02');
    await page.getByLabel('To', { exact: true }).fill('2024-09-01');
    await page.getByRole('button', { name: 'Apply range' }).click();
    await expect(page.getByTestId('time-range-Custom')).toHaveAttribute('aria-description', 'Jun 2, 2024 – Sep 1, 2024');
    await expect(chart).toContainText('Gain/Loss+$1,000');
    await expect(chart).toContainText('Period Return+8.33%');
    await expect(plot).toHaveAccessibleName(/Period Return.*0\.00%.*\+8\.33%/);
    await dashboard.filterBy('Dashboard Bob');
    await expect(chart).toContainText('Gain/Loss-$1,000');
    await expect(chart).toContainText('Period Return-12.50%');
    await expect(plot).toHaveAccessibleName(/Period Return.*0\.00%.*-12\.50%/);
    await dashboard.selectTimeRange('Custom');
    await page.getByLabel('From', { exact: true }).fill('2024-06-01');
    await page.getByRole('button', { name: 'Apply range' }).click();
    await expect(chart).toContainText('Gain/Loss-$1,000');
    await expect(chart).toContainText('Period Return-12.50%');
    await chart.getByRole('button', { name: 'Metric details' }).click();
    await expect(chart.getByText('Return is calculated from the first recorded valuation', { exact: true })).toBeVisible();
    await chart.getByRole('button', { name: 'Metric details' }).click();
    await dashboard.selectTimeRange('Custom');
    await page.getByLabel('From', { exact: true }).fill('2024-06-02');
    await page.getByRole('button', { name: 'Apply range' }).click();
    await dashboard.page.getByTitle('Hide amounts', { exact: true }).click();
    await expect(chart).not.toContainText('$');
    await chart.getByRole('button', { name: 'Total Worth' }).click();
    await expect(plot).not.toHaveAccessibleName(/\$/);
});

test('Allocation links the chart and ordered legend with keyboard, pointer and Privacy', async ({
    dashboard,
}) => {
    await dashboard.goto();
    await dashboard.filterBy('Dashboard Alice');
    const card = dashboard.allocationChart;
    const center = card.getByRole('status');
    await expect(center).toContainText('Total Worth');
    const largest = card.getByRole('button', { name: /66\.7%/ });
    await largest.hover();
    await expect(center).toContainText('$10,000');
    await expect(largest).toHaveAttribute('aria-pressed', 'true');
    await card.getByRole('button', { name: 'Investments' }).click();
    await expect(center).toContainText('Total Worth');
    const etf = card.getByRole('button', { name: /Dashboard ETF/ });
    await dashboard.page.keyboard.press('Tab');
    await expect(etf).toBeFocused();
    await expect(center).toContainText('Dashboard ETF');
    await dashboard.page.keyboard.press('Tab');
    await expect(center).toContainText('Dashboard Crypto');
    await expect(center).toContainText('33.3%');
    await dashboard.page.keyboard.press('Escape');
    await expect(center).toContainText('Total Worth');
    const chart = card.getByRole('img');
    const bounds = (await chart.boundingBox())!;
    await chart.hover({
        position: {
            x: bounds.width / 2 + Math.min(bounds.width, bounds.height) * 0.43,
            y: bounds.height / 2,
        },
    });
    await expect(etf).toHaveAttribute('aria-pressed', 'true');
    await expect(center).toContainText('Dashboard ETF');
    await dashboard.page.getByTitle('Hide amounts', { exact: true }).click();
    await etf.click();
    await expect(center).toContainText('66.7%');
    await expect(card).not.toContainText('$');
    await dashboard.filterBy('Dashboard Bob');
    await expect(center).toContainText('Total Worth');
    await expect(card).not.toContainText('Dashboard ETF');
});

test.describe('Allocation on touch screens', () => {
    test.use({ hasTouch: true, viewport: { width: 320, height: 800 } });
    test('tap a slice or a legend entry and tap again to clear', async ({ dashboard }) => {
        await dashboard.goto();
        await dashboard.filterBy('Dashboard Alice');
        const card = dashboard.allocationChart;
        const center = card.getByRole('status');
        const slice = card.getByRole('img');
        const box = (await slice.boundingBox())!;
        const position = {
            x: box.width / 2 + Math.min(box.width, box.height) * 0.43,
            y: box.height / 2,
        };
        await slice.tap({ position });
        await expect(center).toContainText('66.7%');
        await slice.tap({ position });
        await expect(center).toContainText('Total Worth');
        const row = card.getByRole('button', { name: /33\.3%/ });
        await row.tap();
        await expect(center).toContainText('33.3%');
        await row.tap();
        await expect(center).toContainText('Total Worth');
    });
});

test('My Assets labels its effective Gain/Loss range in Cards and Table', async ({ dashboard }) => {
    const { page } = dashboard;
    let follow = true;
    await page.route('**/api/settings', async route => {
        const response = await route.fetch();
        await route.fulfill({
            response,
            json: { ...(await response.json()), assetsFollowGeneral: follow, currency: 'USD' },
        });
    });
    await dashboard.goto();
    await dashboard.filterBy('Dashboard Alice');
    await dashboard.selectTimeRange('Custom');
    await page.getByLabel('From', { exact: true }).fill('2024-06-02');
    await page.getByLabel('To', { exact: true }).fill('2024-09-01');
    await page.getByRole('button', { name: 'Apply range' }).click();
    const assets = page.getByRole('region', { name: 'My Assets' });
    const dates = 'Jun 2, 2024 – Sep 1, 2024';
    await expect(page.getByTestId('time-range-Custom')).toHaveAttribute('aria-description', dates);
    await expect(assets).toHaveAccessibleDescription(/Dashboard range/);
    await expect(dashboard.assetCard('Dashboard ETF')).toContainText('+$500');
    await assets.getByRole('button', { name: 'Table' }).click();
    await expect(page.getByTestId('time-range-Custom')).toHaveAttribute('aria-description', dates);
    await expect(assets).toHaveAccessibleDescription(/Dashboard range/);
    const value = assets.getByRole('button', { name: /^Value/ });
    await value.click();
    await expect(assets.getByTestId('asset-row').first()).toContainText('Dashboard ETF');
    await value.click();
    await expect(assets.getByTestId('asset-row').first()).toContainText('Dashboard Crypto');
    await dashboard.selectTimeRange('MAX');
    await expect(assets).toHaveAccessibleDescription(/Dashboard range/);
    follow = false;
    await page.reload();
    await dashboard.selectTimeRange('YTD');
    await expect(assets).toHaveAccessibleDescription(/Lifetime Gain\/Loss/);
    await assets.getByRole('button', { name: 'Cards' }).click();
    await expect(assets).toHaveAccessibleDescription(/Lifetime Gain\/Loss/);
    await expect(assets).not.toContainText('YTD');
});

test('copies an asset value when the Clipboard API is unavailable', async ({ dashboard }) => {
    await dashboard.goto();
    const { page } = dashboard;
    const card = dashboard.assetCard('Dashboard ETF');
    await page.context().grantPermissions(['clipboard-write', 'clipboard-read']);
    await page.evaluate(async () => {
        await navigator.clipboard.writeText('previous clipboard contents');
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    });

    await card.getByRole('button', { name: /Copy value for Dashboard ETF/ }).click();
    await expect(card.getByRole('status')).toHaveText('Copied!');
    await expect(page).toHaveURL('/');

    const copiedValue = await page.evaluate(() => {
        Reflect.deleteProperty(navigator, 'clipboard');
        return navigator.clipboard.readText();
    });
    expect(copiedValue).toBe('10000');
});

test('five alphabetical cards fit the desktop and retain distinct keyboard actions at 320px', async ({
    dashboard,
    request,
}) => {
    const ownerId = await seedPerson(request, token, 'Card owner');
    const longName = 'International emerging markets retirement account';
    try {
        for (const name of [longName, 'Alpha', 'Zeta', 'Delta', 'Beta']) {
            await seedAsset(request, token, { ownerId, name });
        }
        const { page } = dashboard;
        await page.setViewportSize({ width: 1440, height: 940 });
        await dashboard.goto();
        await dashboard.filterBy('Card owner');
        const cards = dashboard.assetCards;
        await expect(cards).toHaveCount(5);
        await expect(cards.first()).toContainText('Alpha');
        await expect(cards.last()).toContainText('Zeta');
        const tops = await cards.evaluateAll(els => els.map(el => el.getBoundingClientRect().top));
        expect(new Set(tops).size).toBe(1);
        await page.setViewportSize({ width: 320, height: 800 });
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
        const title = await page.getByRole('heading', { name: 'My Assets' }).boundingBox();
        const actions = await page.getByRole('group', { name: 'Asset view' }).boundingBox();
        expect(actions!.y).toBeGreaterThanOrEqual(title!.y + title!.height);
        const card = dashboard.assetCard(longName);
        const copy = card.getByRole('button', { name: 'Copy value for ' + longName });
        await page.context().grantPermissions(['clipboard-write', 'clipboard-read']);
        await copy.press('Enter', { timeout: 2500 });
        await expect(card.getByRole('status')).toContainText('Copied');
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('1000');
        await expect(page).toHaveURL('/');
        const snapshot = card.getByRole('button', { name: /Add snapshot for/i });
        await snapshot.press('Enter');
        const modal = page.getByTestId('add-snapshot-modal');
        await expect(modal).toContainText(longName);
        await expect(page).toHaveURL('/');
        await modal.getByRole('button', { name: 'Close modal' }).click();
        await page.getByTitle('Hide amounts', { exact: true }).click();
        await expect(snapshot).toBeDisabled();
        await expect(copy).toBeDisabled();
        await expect(card).not.toContainText('$');
        await card.getByRole('button', { name: 'Open ' + longName }).press('Enter');
        await expect(page.getByRole('heading', { name: longName })).toBeVisible();
    } finally {
        await deletePerson(request, token, ownerId);
    }
});
