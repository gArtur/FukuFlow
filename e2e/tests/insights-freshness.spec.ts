import { test, expect } from '../fixtures/pages.fixture';
import {
    seedAsset,
    seedSnapshot,
    seedPerson,
    getToken,
    deletePerson,
    deleteAsset,
} from '../helpers/seed';

test('a fresh Snapshot replaces an estimated valuation for the selected owner', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Freshness owner');
    const id = await seedAsset(request, token, { ownerId, name: 'Monthly fund' });
    try {
        await seedSnapshot(request, token, id, {
            date: '2024-11-30',
            value: 100,
            flowKind: 'opening',
            openingCapital: 100,
        });
        await seedSnapshot(request, token, id, { date: '2024-12-31', value: 100 });
        await page.goto('/');
        await page.getByTestId('filter-person-' + ownerId).click();
        await page.getByTestId('time-range-MAX').click();
        const chart = page.getByTestId('total-worth-chart');
        await expect(chart.getByRole('img')).toBeVisible();
        await expect(chart.getByRole('img')).toHaveAccessibleName(/Valuations as of Dec 31, 2024/);
        await expect(chart).not.toContainText('Estimated closing value on');
        await expect(chart).not.toContainText('Estimated period result');
        const valuationDetails = chart.getByText('Valuations as of Dec 31, 2024', { exact: false });
        await expect(valuationDetails).toBeHidden();
        await expect(chart.getByTestId('risk-coverage')).toBeHidden();
        await page.setViewportSize({ width: 390, height: 844 });
        await chart.getByRole('button', { name: 'Metric details' }).click();
        await expect(chart.getByTestId('risk-coverage')).toBeVisible();
        await expect(valuationDetails).toBeVisible();
        await chart.getByRole('button', { name: 'Metric details' }).click();
        await expect(chart.getByTestId('risk-coverage')).toBeHidden();
        await page.setViewportSize({ width: 1280, height: 720 });
        const january = async () => {
            await page.goto('/insights');
            await page.getByTestId('filter-person-' + ownerId).click();
            await page.getByLabel('Period', { exact: true }).selectOption('2025-01');
        };
        await january();
        const status = page.getByLabel('Valuation status', { exact: true });
        await status.locator('summary').click();
        await expect(status).toContainText('Monthly fund');
        await expect(status).toContainText('at start 1/1');
        await expect(status).toContainText('At end 0/1');
        await expect(status).toContainText('Return unavailable');
        const dates = status.getByRole('table', { name: 'Asset valuation dates' });
        await expect(dates).toBeVisible();
        await expect(
            dates.getByRole('rowheader', { name: /Monthly fund.*Update closing value/ })
        ).toBeVisible();
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(dates).toBeVisible();
        expect(await status.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await page.setViewportSize({ width: 1280, height: 720 });
        await seedSnapshot(request, token, id, { date: '2025-01-15', value: 100 });
        await january();
        await expect(status).toContainText('At end 1/1');
        await expect(status).toContainText('Estimated');
        await status.locator('summary').click();
        await expect(
            dates.getByRole('rowheader', { name: 'Monthly fund', exact: true })
        ).toBeVisible();
        await expect(dates.getByText('Update closing value')).toHaveCount(0);
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
