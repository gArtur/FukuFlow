import { test, expect } from '../fixtures/pages.fixture';
import { getToken, seedPerson, deletePerson, seedAsset, seedSnapshot } from '../helpers/seed';

test('Snapshot History expands a signed change inline and keeps page size independent of sorting', async ({
    dashboard,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'History reader');
    try {
        const id = await seedAsset(request, token, { ownerId, name: 'Savings account' });
        for (let i = 1; i <= 11; i++)
            await seedSnapshot(request, token, id, {
                date: '2025-' + String(i).padStart(2, '0') + '-01',
                value: 200 - i,
                investmentChange: i === 1 ? 199 : 0,
            });
        const { page } = dashboard;
        await page.setViewportSize({ width: 320, height: 820 });
        await dashboard.goto();
        await dashboard.clickAssetCard('Savings account');
        const history = page.getByRole('region', { name: 'Snapshot History' });
        const size = history.getByLabel('Rows per page');
        await expect(size).toHaveValue('10');
        await history.getByRole('button', { name: 'Next' }).click();
        await expect(history).toContainText('Jan 1, 2025');
        await size.selectOption({ label: 'All' });
        const latest = history.getByRole('button', { name: /Nov 1, 2025/ });
        await expect(latest).toContainText('-$1');
        await latest.press('Enter');
        await expect(history.getByRole('button', { name: 'Edit snapshot' })).toBeVisible();
        await expect(history).toContainText('Invested Capital');
        await page.getByTitle('Hide amounts').click();
        await expect(history).not.toContainText('$');
        await expect(history.getByRole('button', { name: 'Edit snapshot' })).toBeDisabled();
        await page.setViewportSize({ width: 1440, height: 940 });
        await expect(history.getByRole('row')).toHaveCount(12);
        await history.getByRole('button', { name: /Date/ }).click();
        await expect(history.getByRole('row').nth(1)).toContainText('Jan 1, 2025');
    } finally {
        await deletePerson(request, token, ownerId);
    }
});

test('shows the estimated same-day selected-period return and separates the opening row labels', async ({
    dashboard,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Same-day owner');
    try {
        const id = await seedAsset(request, token, { ownerId, name: 'Same-day holding' });
        const today = new Date();
        const date = [
            today.getFullYear(),
            String(today.getMonth() + 1).padStart(2, '0'),
            String(today.getDate()).padStart(2, '0'),
        ].join('-');
        await seedSnapshot(request, token, id, {
            date,
            value: 24000,
            flowKind: 'opening',
            openingCapital: 23000,
        });
        await seedSnapshot(request, token, id, {
            date,
            value: 24050,
            flowKind: 'external',
            investmentChange: 5,
        });
        const { page } = dashboard;
        await page.setViewportSize({ width: 1440, height: 940 });
        await dashboard.goto();
        await dashboard.clickAssetCard('Same-day holding');
        const period = page.getByRole('region', { name: 'Selected period' });
        await period.getByRole('button', { name: 'MAX', exact: true }).click();
        const chart = period.getByTestId('total-worth-chart');
        await expect(chart.getByRole('definition').filter({ hasText: '+0.19%' })).toBeVisible();
        await expect(chart.getByText('Estimated return', { exact: true })).toBeVisible();
        await expect(chart.getByRole('img')).toHaveAccessibleName(
            /first and last valuations on the same day/i
        );
        const history = page.getByRole('region', { name: 'Snapshot History' });
        const openingRow = history.getByRole('row').filter({ hasText: 'Opening balance' });
        async function expectSeparateLabels(container: typeof openingRow) {
            const earlier = await container
                .getByText('Earlier same-day valuation', { exact: true })
                .boundingBox();
            const opening = await container
                .getByText('Opening balance', { exact: true })
                .boundingBox();
            expect(earlier).not.toBeNull();
            expect(opening).not.toBeNull();
            expect(opening!.y).toBeGreaterThanOrEqual(earlier!.y + earlier!.height - 1);
        }
        await expectSeparateLabels(openingRow);
        await page.setViewportSize({ width: 390, height: 844 });
        const openingItem = history.getByRole('button').filter({ hasText: 'Opening balance' });
        await expectSeparateLabels(openingItem);
    } finally {
        await deletePerson(request, token, ownerId);
    }
});
