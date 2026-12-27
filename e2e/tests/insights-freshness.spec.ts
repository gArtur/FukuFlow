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
        await seedSnapshot(request, token, id, { date: '2024-11-30', value: 100, flowKind: 'opening', openingCapital: 100 });
        await seedSnapshot(request, token, id, { date: '2024-12-31', value: 100 });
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
        await seedSnapshot(request, token, id, { date: '2025-01-31', value: 100 });
        await january();
        await expect(status).toContainText('Closing 1/1');
        await expect(status).not.toContainText('Estimated');
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
