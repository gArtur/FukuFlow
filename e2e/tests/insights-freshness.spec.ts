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
        await expect(chart).not.toContainText('Valuation carried forward from an earlier date');
        const january = async () => {
            await page.goto('/insights');
            await page.getByTestId('filter-person-' + ownerId).click();
            await page.getByLabel('Period', { exact: true }).selectOption('2025-01');
        };
        await january();
        const status = page.getByLabel('Valuation status', { exact: true });
        await status.locator('summary').click();
        await expect(status).toContainText('Monthly fund');
        await expect(status).toContainText('Opening 1/1');
        await expect(status).toContainText('Closing 0/1');
        await expect(status).toContainText('Estimated');
        const dates = status.getByRole('table', { name: 'Asset valuation dates' });
        await expect(dates).toBeVisible();
        await expect(
            dates.getByRole('rowheader', { name: /Monthly fund.*Check valuation/ })
        ).toBeVisible();
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(dates).toBeVisible();
        expect(await status.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await page.setViewportSize({ width: 1280, height: 720 });
        await seedSnapshot(request, token, id, { date: '2025-01-31', value: 100 });
        await january();
        await expect(status).toContainText('Closing 1/1');
        await expect(status).not.toContainText('Estimated');
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
