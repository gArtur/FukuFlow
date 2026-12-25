import type { Locator } from '@playwright/test';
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

async function contrast(amount: Locator) {
    return amount.evaluate(el => {
        // Composite inherited surfaces including translucent highlights and CSS color-mix.
        const ctx = document.createElement('canvas').getContext('2d')!;
        function paint(node: Element) {
            if (node.parentElement) paint(node.parentElement);
            ctx.fillStyle = getComputedStyle(node).backgroundColor;
            ctx.fillRect(0, 0, 1, 1);
        }
        function luminance() {
            const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, channel => {
                const c = channel / 255;
                return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        }
        paint(el);
        const bg = luminance();
        ctx.fillStyle = getComputedStyle(el).color;
        ctx.fillRect(0, 0, 1, 1);
        const fg = luminance();
        return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
    });
}

test('small gains and losses stay readable on normal and selected rows', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Contrast owner');
    const ids: string[] = [];
    try {
        for (const [name, value] of [
            ['Up', 101],
            ['Down', 99],
        ] as const) {
            const id = await seedAsset(request, token, { ownerId, name });
            ids.push(id);
            await seedSnapshot(request, token, id, { date: '2024-12-31', value: 100 });
            await seedSnapshot(request, token, id, { date: '2025-01-31', value });
        }
        for (const theme of ['light', 'dark', 'high-contrast']) {
            await page.route('**/api/settings', async route => {
                const response = await route.fetch();
                await route.fulfill({
                    response,
                    json: { ...(await response.json()), theme, currency: 'USD' },
                });
            });
            await page.goto('/insights');
            await page.getByTestId('filter-person-' + ownerId).click();
            await page.getByLabel('Period', { exact: true }).selectOption('2025-01');
            const panel = page.getByRole('region', { name: 'Performance by Asset' });
            for (const value of ['+$1', '-$1']) {
                const amount = panel.getByText(value, { exact: true });
                await expect(amount).toBeVisible();
                expect.soft(await contrast(amount), theme + value).toBeGreaterThanOrEqual(4.5);
                await amount.click();
                await expect(page.getByRole('region', { name: 'Asset heatmap' })).toBeVisible();
                expect
                    .soft(await contrast(amount), theme + value + ' selected')
                    .toBeGreaterThanOrEqual(4.5);
                await page.getByRole('button', { name: 'Close heatmap' }).click();
            }
        }
    } finally {
        for (const id of ids) await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
test('ranking previews five assets, then exposes the lowest result inline', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Long ranking');
    const ids: string[] = [];
    try {
        for (let i = 1; i <= 6; i++) {
            const id = await seedAsset(request, token, { ownerId, name: 'Holding ' + i });
            ids.push(id);
            await seedSnapshot(request, token, id, { date: '2024-12-31', value: 100 });
            await seedSnapshot(request, token, id, { date: '2025-01-31', value: 90 + i });
        }
        await page.goto('/insights');
        await page.getByLabel('Period', { exact: true }).selectOption('2025-01');
        const panel = page.getByRole('region', { name: 'Performance by Asset' });
        await expect(panel).toContainText('6 assets');
        await expect(panel).toContainText('Highest to lowest');
        await expect(panel.getByRole('listitem')).toHaveCount(5);
        await expect(panel.getByText('Long ranking').first()).toBeVisible();
        await panel.getByRole('button', { name: 'Show all 6 assets' }).press('Enter');
        await expect(panel.getByRole('listitem').last()).toContainText('Holding 1');
        await panel.getByRole('button', { name: 'Show fewer' }).click();
        await expect(panel.getByRole('listitem')).toHaveCount(5);
    } finally {
        for (const id of ids) await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
