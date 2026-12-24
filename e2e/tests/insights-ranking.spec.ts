import { test, expect } from '../fixtures/pages.fixture';
import {
    seedAsset,
    seedSnapshot,
    seedPerson,
    getToken,
    deletePerson,
    deleteAsset,
} from '../helpers/seed';

test('Performance by Asset ranks both ways and opens the asset’s monthly heatmap', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Ranking owner');
    const ids: string[] = [];
    try {
        for (const [name, opening, closing] of [
            ['Blue', 1000, 1100],
            ['Green', 100, 125],
            ['Red', 200, 75],
        ] as const) {
            const id = await seedAsset(request, token, { ownerId, name });
            ids.push(id);
            await seedSnapshot(request, token, id, { date: '2024-12-31', value: opening });
            await seedSnapshot(request, token, id, { date: '2025-01-31', value: closing });
        }
        await page.goto('/insights');
        await page.getByTestId('filter-person-' + ownerId).click();
        await page.getByLabel('Period', { exact: true }).selectOption('2025-01');
        const panel = page.getByRole('region', { name: 'Performance by Asset' });
        const ranking = panel.getByRole('listitem');
        await expect(ranking.first()).toContainText('Blue');
        await panel.getByRole('button', { name: '%', exact: true }).click();
        await expect(ranking.first()).toContainText('Green');
        await expect(ranking.last()).toContainText('-62.50%');
        const trends = page.getByRole('region', { name: 'Trends' });
        const month = trends.getByRole('button', { name: /January 2025/, pressed: true });
        const otherMonth = trends.getByRole('button', { name: /December 2024/, pressed: false });
        const asset = ranking.first().getByRole('button');
        await otherMonth.hover();
        const hover = await otherMonth.evaluate(el => getComputedStyle(el).backgroundColor);
        const active = await month.evaluate(el => getComputedStyle(el).backgroundColor);
        expect(hover).not.toBe(active);
        await asset.hover();
        await expect(asset).toHaveCSS('background-color', hover);
        await asset.click();
        await expect(asset).toHaveCSS('background-color', active);
        await expect(
            page
                .getByRole('region', { name: 'Asset heatmap' })
                .getByRole('heading', { name: /Sub-period Return/ })
        ).toBeVisible();
        await page.getByRole('button', { name: 'Close heatmap' }).click();
        await expect(page.getByRole('region', { name: 'Asset heatmap' })).toBeHidden();
        await asset.hover();
        await expect(asset).toHaveCSS('background-color', hover);
    } finally {
        for (const id of ids) await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
