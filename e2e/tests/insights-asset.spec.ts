import { test, expect } from '../fixtures/pages.fixture';
import {
    seedAsset,
    seedSnapshot,
    seedPerson,
    getToken,
    deletePerson,
    deleteAsset,
} from '../helpers/seed';

test('Insights switches between assets and preserves the reporting period', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Asset insights owner');
    const ids: string[] = [];
    try {
        for (const [name, opening, closing] of [
            ['Growth', 250000, 258420],
            ['Savings', 1000, 900],
        ] as const) {
            const id = await seedAsset(request, token, { ownerId, name });
            ids.push(id);
            await seedSnapshot(request, token, id, { date: '2024-12-31', value: opening });
            if (name === 'Growth')
                await seedSnapshot(request, token, id, {
                    date: '2025-01-15',
                    investmentChange: 5000,
                    value: 255000,
                });
            await seedSnapshot(request, token, id, { date: '2025-01-31', value: closing });
        }
        await page.goto('/insights');
        await page.getByTestId(`filter-person-${ownerId}`).click();
        const period = page.getByLabel('Period', { exact: true });
        await period.selectOption('2025-01');
        const scope = page.getByRole('combobox', { name: 'Asset', exact: true });
        const summary = page.getByRole('region', { name: 'Summary', exact: true });
        const ranking = page.getByRole('region', { name: 'Performance by Asset' });
        await expect(ranking).toBeVisible();
        await scope.selectOption(ids[0]);
        await expect(summary).toContainText(/8[,\s.]?420/);
        await expect(summary).toContainText(/3[,\s.]?420/);
        await expect(summary).toContainText('1.35%');
        await expect(ranking).toBeHidden();
        await expect(period).toHaveValue('2025-01');
        await summary.getByRole('button', { name: 'Waterfall', exact: true }).click();
        const waterfall = summary.getByRole('figure', { name: 'Total Worth waterfall' });
        await expect(waterfall).toContainText(/258[,\s.]?420/);
        await waterfall.getByRole('button', { name: 'Full', exact: true }).click();
        await expect(waterfall).toContainText(/5[,\s.]?000/);
        await summary.getByRole('button', { name: 'Compare', exact: true }).click();
        await expect(page.getByRole('region', { name: 'Compare periods' })).toContainText('1.35%');
        const trends = page.getByRole('region', { name: 'Trends' });
        await trends.getByRole('button', { name: 'Table', exact: true }).click();
        await expect(trends.getByRole('row').filter({ hasText: 'January 2025' })).toContainText(
            '1.35%'
        );
        await expect(summary.getByRole('group', { name: 'Valuation status' })).toContainText(
            '1/1 asset updated'
        );
        await scope.selectOption(ids[1]);
        await expect(summary).toContainText('-10.00%');
        await expect(page.getByRole('region', { name: 'Compare periods' })).toContainText(
            '-10.00%'
        );
        await expect(trends.getByRole('row').filter({ hasText: 'January 2025' })).toContainText(
            '-10.00%'
        );
        await expect(period).toHaveValue('2025-01');
        await page.getByTitle('Hide amounts', { exact: true }).click();
        await expect(waterfall.getByRole('img', { name: 'Gain/Loss: •••• → ••••' })).toBeVisible();
        await expect(waterfall).not.toContainText(/\d/);
        await page.getByTitle('Show amounts', { exact: true }).click();
        await scope.selectOption('all');
        await expect(ranking).toBeVisible();
    } finally {
        for (const id of ids) await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});

test('Asset insights retains the displayed MAX period and identifies missing or stale valuations', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Asset coverage owner');
    const assets: string[] = [];
    try {
        const older = await seedAsset(request, token, { ownerId, name: 'Established fund' });
        const newer = await seedAsset(request, token, {
            ownerId,
            name: 'Recently started fund with a particularly long descriptive name',
        });
        const empty = await seedAsset(request, token, { ownerId, name: 'No Snapshots' });
        assets.push(older, newer, empty);
        await seedSnapshot(request, token, older, { date: '2024-12-31', value: 100 });
        await seedSnapshot(request, token, older, { date: '2025-01-31', value: 120 });
        await seedSnapshot(request, token, newer, { date: '2025-03-31', value: 100 });
        await seedSnapshot(request, token, newer, { date: '2025-04-30', value: 110 });
        await page.goto('/insights');
        await page.getByTestId(`filter-person-${ownerId}`).click();
        const scope = page.getByRole('combobox', { name: 'Asset', exact: true });
        const period = page.getByLabel('Period', { exact: true });
        const summary = page.getByRole('region', { name: 'Summary', exact: true });
        await page.getByRole('button', { name: 'MAX', exact: true }).click();
        await period.selectOption('2025-01');
        await scope.selectOption(newer);
        await expect(period).toHaveValue('2025-01');
        await expect(summary).toContainText('No Snapshot history for this period.');
        await period.selectOption('2025-05');
        await expect(summary).toContainText('No new valuations in this period');
        await scope.selectOption(empty);
        await expect(period).toHaveValue('2025-05');
        await expect(summary).toContainText('No Snapshot history for this period.');
        await page.setViewportSize({ width: 320, height: 900 });
        await scope.selectOption(newer);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
            320
        );
        for (const theme of ['light', 'dark', 'high-contrast']) {
            await page.route('**/api/settings', async route => {
                const response = await route.fetch();
                await route.fulfill({ response, json: { ...(await response.json()), theme } });
            });
            await page.reload();
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            await page.getByTestId(`filter-person-${ownerId}`).click();
            await scope.selectOption(newer);
            await expect(scope).toBeVisible();
            await expect(summary).toBeVisible();
            expect(
                await page.evaluate(() => document.documentElement.scrollWidth)
            ).toBeLessThanOrEqual(320);
            await page.unroute('**/api/settings');
        }
    } finally {
        for (const id of assets) await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});

test('Asset insights entry points, owner scope and session selection work together', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const owners = [
        await seedPerson(request, token, 'Alice'),
        await seedPerson(request, token, 'Bob'),
        await seedPerson(request, token, 'Charlotte'),
        await seedPerson(request, token, 'Daniel'),
        await seedPerson(request, token, 'Eleanor'),
    ];
    const assets: string[] = [];
    try {
        for (const ownerId of owners) {
            const id = await seedAsset(request, token, { ownerId, name: 'Global ETF' });
            assets.push(id);
            await seedSnapshot(request, token, id, { date: '2024-12-31', value: 100 });
            await seedSnapshot(request, token, id, { date: '2025-01-31', value: 120 });
        }
        const bondId = await seedAsset(request, token, { ownerId: owners[0], name: 'Bond ETF' });
        assets.push(bondId);
        await seedSnapshot(request, token, bondId, { date: '2024-12-31', value: 500 });
        await seedSnapshot(request, token, bondId, { date: '2025-01-31', value: 510 });
        await page.goto('/insights');
        const scope = page.getByRole('combobox', { name: 'Asset', exact: true });
        await expect(scope).toHaveValue('all');
        await expect(
            scope.getByRole('option', {
                name: /^(Bond ETF|Global ETF) \((Alice|Bob|Charlotte|Daniel|Eleanor)\)$/,
            })
        ).toHaveText([
            'Bond ETF (Alice)',
            'Global ETF (Alice)',
            'Global ETF (Bob)',
            'Global ETF (Charlotte)',
            'Global ETF (Daniel)',
            'Global ETF (Eleanor)',
        ]);
        const people = page.getByTestId('family-filter');
        const periodType = page.getByRole('group', { name: 'Period type' });
        const periodNavigation = page
            .getByRole('button', { name: 'Previous period' })
            .locator('..');
        const summary = page.getByRole('region', { name: 'Summary', exact: true });
        for (const width of [1440, 1024, 768, 640, 390, 320]) {
            await page.setViewportSize({ width, height: 900 });
            const height = (element: Element) => element.getBoundingClientRect().height;
            expect(await scope.evaluate(height)).toBe(await people.evaluate(height));
            expect(await scope.evaluate(height)).toBe(await periodType.evaluate(height));
            await expect(scope).toBeInViewport();
            expect(
                await page.evaluate(() => document.documentElement.scrollWidth)
            ).toBeLessThanOrEqual(width);
            if (width <= 640) {
                const personBox = (await people.boundingBox())!;
                const assetBox = (await scope.boundingBox())!;
                const navigationBox = (await periodNavigation.boundingBox())!;
                const typeBox = (await periodType.boundingBox())!;
                const summaryBox = (await summary.boundingBox())!;
                expect(assetBox.y - personBox.y - personBox.height).toBeCloseTo(8);
                expect(navigationBox.y - assetBox.y - assetBox.height).toBeCloseTo(8);
                expect(
                    summaryBox.y -
                        Math.max(navigationBox.y + navigationBox.height, typeBox.y + typeBox.height)
                ).toBeCloseTo(16);
            }
        }
        await page.getByTestId(`filter-person-${owners[4]}`).click();
        await expect(scope.getByRole('option')).toHaveCount(2);
        await scope.selectOption(assets[4]);
        await expect(scope).toHaveValue(assets[4]);
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.getByTestId(`filter-person-${owners[0]}`).click();
        await expect(scope.locator(`option[value="${assets[1]}"]`)).toHaveCount(0);
        const period = page.getByLabel('Period', { exact: true });
        await period.selectOption('2025-01');
        const ranking = page.getByRole('region', { name: 'Performance by Asset' });
        await ranking.getByRole('button', { name: /Global ETF/ }).click();
        const heatmap = page.getByRole('region', { name: 'Asset heatmap' });
        await heatmap.getByRole('button', { name: 'View asset insights' }).click();
        await expect(scope).toHaveValue(assets[0]);
        await expect(period).toHaveValue('2025-01');
        await page.getByTestId(`filter-person-${owners[1]}`).click();
        await expect(scope).toHaveValue('all');
        await ranking.getByRole('button', { name: /Global ETF/ }).click();
        await heatmap.getByRole('link', { name: 'View asset details' }).click();
        await page.getByRole('button', { name: 'View Insights', exact: true }).click();
        await expect(scope).toHaveValue(assets[1]);
        await expect(period).toHaveValue('2025-01');
        await page.getByRole('link', { name: 'Portfolio Heatmap', exact: true }).click();
        await page.getByTitle('Insights', { exact: true }).click();
        await expect(scope).toHaveValue(assets[1]);
        await expect(period).toHaveValue('2025-01');
        for (const width of [1440, 390, 320]) {
            await page.setViewportSize({ width, height: 900 });
            await expect(scope).toBeVisible();
            expect(
                await page.evaluate(() => document.documentElement.scrollWidth)
            ).toBeLessThanOrEqual(width);
        }
        await page.reload();
        await expect(scope).toHaveValue('all');
    } finally {
        for (const id of assets) await deleteAsset(request, token, id);
        for (const id of owners) await deletePerson(request, token, id);
    }
});

test('Asset insights follows asset edits and clears invalid selections', async ({
    authedPage: page,
    dashboard,
    assetDetail,
    request,
}) => {
    const token = await getToken(request);
    const owner = await seedPerson(request, token, 'Insight editor');
    const otherOwner = await seedPerson(request, token, 'Other insight editor');
    const id = await seedAsset(request, token, { ownerId: owner, name: 'Editable fund' });
    const emptyId = await seedAsset(request, token, {
        ownerId: otherOwner,
        name: 'Unvalued asset',
    });
    try {
        await seedSnapshot(request, token, id, { date: '2024-12-31', value: 100 });
        await seedSnapshot(request, token, id, { date: '2025-01-31', value: 120 });
        await page.goto('/insights');
        await page.getByTestId(`filter-person-${owner}`).click();
        const scope = page.getByRole('combobox', { name: 'Asset', exact: true });
        await scope.selectOption(id);
        const period = page.getByLabel('Period', { exact: true });
        await period.selectOption('2025-01');
        await page.getByTitle('Dashboard', { exact: true }).click();
        await dashboard.clickAssetCard('Editable fund');
        const edit = await assetDetail.editFirstSnapshot();
        await edit.updateValue('130');
        await page.getByRole('button', { name: 'View Insights', exact: true }).click();
        await expect(period).toHaveValue('2025-01');
        await expect(page.getByRole('region', { name: 'Summary', exact: true })).toContainText(
            '30.00%'
        );
        await page.getByTitle('Dashboard', { exact: true }).click();
        await dashboard.clickAssetCard('Editable fund');
        await assetDetail.editBtn.click();
        await dashboard.addAssetModal.fill({ name: 'Renamed fund' });
        await dashboard.addAssetModal.submit();
        await page.getByTitle('Insights', { exact: true }).click();
        await expect(scope).toHaveValue(id);
        await expect(
            scope.getByRole('option', { name: 'Renamed fund', exact: true })
        ).toBeAttached();
        await page.getByTitle('Dashboard', { exact: true }).click();
        await dashboard.clickAssetCard('Renamed fund');
        await assetDetail.editBtn.click();
        await dashboard.addAssetModal.fill({ name: 'Renamed fund', owner: 'Other insight editor' });
        await dashboard.addAssetModal.submit();
        await page.getByTitle('Insights', { exact: true }).click();
        await expect(scope).toHaveValue('all');
        await page.getByTestId(`filter-person-${otherOwner}`).click();
        await scope.selectOption(id);
        await page.getByTitle('Dashboard', { exact: true }).click();
        await dashboard.clickAssetCard('Renamed fund');
        await assetDetail.deleteAsset();
        await page.getByTitle('Insights', { exact: true }).click();
        await expect(scope).toHaveValue('all');
        await expect(scope.locator(`option[value="${id}"]`)).toHaveCount(0);
        await scope.selectOption(emptyId);
        await expect(page.getByRole('region', { name: 'Summary', exact: true })).toContainText(
            'No Snapshot history for this period.'
        );
    } finally {
        await deleteAsset(request, token, id);
        await deleteAsset(request, token, emptyId);
        await deletePerson(request, token, owner);
        await deletePerson(request, token, otherOwner);
    }
});
