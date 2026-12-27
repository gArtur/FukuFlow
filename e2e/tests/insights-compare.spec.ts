import { test, expect } from '../fixtures/pages.fixture';
import {
    seedAsset,
    seedSnapshot,
    seedPerson,
    getToken,
    deletePerson,
    deleteAsset,
} from '../helpers/seed';

test('Compare flags stale valuations separately and permits another distinct month', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Comparison owner');
    const id = await seedAsset(request, token, { ownerId, name: 'Comparison fund' });
    try {
        await seedSnapshot(request, token, id, { date: '2025-01-31', value: 100, flowKind: 'opening', openingCapital: 100 });
        await seedSnapshot(request, token, id, { date: '2025-02-28', value: 120 });
        await page.goto('/insights');
        await page.getByTestId('filter-person-' + ownerId).click();
        await page.getByLabel('Period', { exact: true }).selectOption('2025-03');
        const toggle = page.getByRole('button', { name: 'Compare', exact: true });
        await toggle.click();
        const comparison = page.getByLabel('Comparison period');
        await expect(comparison).toHaveValue('previous');
        const table = page.getByRole('table', { name: 'Period comparison' });
        const ranking = page.getByRole('region', { name: 'Performance by Asset' });
        const trends = page.getByRole('region', { name: 'Trends', exact: true });
        const bounds = (await table.boundingBox())!;
        const assets = (await ranking.boundingBox())!;
        expect(bounds.y).toBeGreaterThanOrEqual(assets.y + assets.height);
        expect(bounds.width).toBeGreaterThan(assets.width);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual((await trends.boundingBox())!.y);
        const march = table.getByRole('columnheader', { name: /March 2025/ });
        await expect(march).toContainText('Provisional');
        await expect(march).toContainText('No Snapshot');
        const gains = table.getByRole('row', { name: /Gain\/Loss/ }).getByRole('cell');
        await expect(gains.first()).toHaveText('—');
        await expect(gains.last()).toHaveText('—');
        await expect(table.getByRole('columnheader', { name: /February 2025/ })).not.toContainText(
            'Provisional'
        );
        await expect(table).toContainText('20.00%');
        await comparison.selectOption('2025-01');
        await expect(table.getByRole('columnheader', { name: /January 2025/ })).toBeVisible();
        await toggle.click();
        await expect(table).toBeHidden();
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
test('a withdrawal reconciles with the opening value and Compare stays readable on mobile', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Reconciliation owner');
    const id = await seedAsset(request, token, { ownerId, name: 'Income fund' });
    try {
        await seedSnapshot(request, token, id, { date: '2025-01-31', value: 100, flowKind: 'opening', openingCapital: 100 });
        await seedSnapshot(request, token, id, { date: '2025-02-28', value: 120 });
        await seedSnapshot(request, token, id, {
            date: '2025-03-31',
            value: 90,
            investmentChange: -20,
            flowKind: 'external',
        });
        await page.setViewportSize({ width: 320, height: 780 });
        await page.goto('/insights');
        await page.getByTestId('filter-person-' + ownerId).click();
        await page.getByLabel('Period', { exact: true }).selectOption('2025-03');
        const summary = page.getByRole('region', { name: 'Summary' });
        await expect(summary).toContainText(
            /Opening\s*\$120\s*Investment Changes\s*-\$20\s*Gain\/Loss\s*-\$10\s*Closing\s*\$90/
        );
        await summary.getByRole('button', { name: 'Compare' }).click();
        const table = page.getByRole('table', { name: 'Period comparison' });
        await expect(table.getByRole('row', { name: /Period Return/ })).toContainText('-28.33 pp');
        const bounds = (await table.boundingBox())!;
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
        await summary.getByRole('button', { name: 'Waterfall' }).click();
        await expect(table).toBeVisible();
        await page.getByTitle('Hide amounts', { exact: true }).click();
        await expect(table).not.toContainText('$');
        await expect(summary).not.toContainText('$');
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
