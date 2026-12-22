import { test, expect } from '../fixtures/pages.fixture';
import {
    seedAsset,
    seedSnapshot,
    seedPerson,
    getToken,
    deletePerson,
    deleteAsset,
} from '../helpers/seed';

test('Quarter and Year retain the selected owner and include only the selected interval', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Quarter owner');
    const id = await seedAsset(request, token, { ownerId, name: 'Quarter fund' });
    try {
        await seedSnapshot(request, token, id, { date: '2024-12-31', value: 100 });
        await seedSnapshot(request, token, id, {
            date: '2025-02-14',
            investmentChange: 60,
            value: 180,
        });
        await seedSnapshot(request, token, id, { date: '2025-03-31', value: 200 });
        await seedSnapshot(request, token, id, {
            date: '2025-12-31',
            investmentChange: -50,
            value: 155,
        });
        await page.goto('/insights');
        const owner = page.getByLabel('Portfolio owner', { exact: true });
        await owner.selectOption(ownerId);
        const period = page.getByLabel('Period', { exact: true });
        await page.getByRole('button', { name: 'Quarter', exact: true }).click();
        await period.selectOption({ label: 'Q1 2025' });
        const summary = page.getByRole('region', { name: 'Summary' });
        await expect(summary).toContainText('25.00%');
        await page.getByRole('button', { name: 'Previous period', exact: true }).click();
        await expect(period).toHaveValue('2024-10');
        await page.getByRole('button', { name: 'Year', exact: true }).click();
        await period.selectOption({ label: '2025' });
        await expect(owner).toHaveValue(ownerId);
        await expect(summary).toContainText('40.91%');
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
