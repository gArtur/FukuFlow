import { test, expect } from '../fixtures/pages.fixture';
import {
    seedAsset,
    seedSnapshot,
    seedPerson,
    getToken,
    deletePerson,
    deleteAsset,
} from '../helpers/seed';

test('Key Insights uses the selected owner and hides conclusions in Privacy', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Insight owner');
    const id = await seedAsset(request, token, { ownerId, name: 'Insight savings' });
    try {
        await seedSnapshot(request, token, id, {
            date: '2024-12-31',
            value: 100,
            investmentChange: 100,
        });
        await seedSnapshot(request, token, id, {
            date: '2025-01-31',
            value: 120,
            investmentChange: 5,
        });
        await page.goto('/insights');
        await page.getByLabel('Portfolio owner', { exact: true }).selectOption(ownerId);
        await page.getByLabel('Period', { exact: true }).selectOption('2025-01');
        const notes = page.getByRole('region', { name: 'Key Insights' });
        await expect(notes).toContainText('75% of growth');
        await page.getByTitle('Hide amounts', { exact: true }).click();
        await expect(notes).toContainText('Privacy');
        await expect(notes).not.toContainText(/[%0-9]/);
        await page.getByTitle('Show amounts', { exact: true }).click();
        await page.getByLabel('Period', { exact: true }).selectOption('2025-02');
        await expect(notes).toContainText('Snapshot');
        await expect(notes).not.toContainText('of growth');
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
