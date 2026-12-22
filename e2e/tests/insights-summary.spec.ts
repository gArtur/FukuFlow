import { test, expect } from '../fixtures/pages.fixture';
import {
    seedAsset,
    seedSnapshot,
    seedPerson,
    getToken,
    deletePerson,
    deleteAsset,
} from '../helpers/seed';

test('Insights reconciles a selected owner’s month and moves across a year boundary', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Summary owner');
    const id = await seedAsset(request, token, { ownerId, name: 'Summary fund' });
    try {
        await seedSnapshot(request, token, id, { date: '2024-12-31', value: 250000 });
        await seedSnapshot(request, token, id, {
            date: '2025-01-15',
            investmentChange: 5000,
            value: 255000,
        });
        await seedSnapshot(request, token, id, { date: '2025-01-31', value: 258420 });
        await page.goto('/');
        await page.getByTitle('Insights', { exact: true }).click();
        await page.getByLabel('Portfolio owner', { exact: true }).selectOption(ownerId);
        const period = page.getByLabel('Period', { exact: true });
        await period.selectOption('2025-01');
        const summary = page.getByRole('region', { name: 'Summary' });
        await expect(summary).toContainText(/8[,\s.]?420/);
        await expect(summary).toContainText(/3[,\s.]?420/);
        await expect(summary).toContainText('1.34%');
        await page.getByRole('button', { name: 'Previous period', exact: true }).click();
        await expect(period).toHaveValue('2024-12');
        await page.getByRole('button', { name: 'Next period', exact: true }).click();
        await expect(period).toHaveValue('2025-01');
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
