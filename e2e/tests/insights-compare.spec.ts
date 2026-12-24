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
        await seedSnapshot(request, token, id, { date: '2025-01-31', value: 100 });
        await seedSnapshot(request, token, id, { date: '2025-02-28', value: 120 });
        await page.goto('/insights');
        await page.getByTestId('filter-person-' + ownerId).click();
        await page.getByLabel('Period', { exact: true }).selectOption('2025-03');
        const toggle = page.getByRole('button', { name: 'Compare', exact: true });
        await toggle.click();
        const comparison = page.getByLabel('Comparison period');
        await expect(comparison).toHaveValue('2025-02');
        const table = page.getByRole('table', { name: 'Period comparison' });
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
