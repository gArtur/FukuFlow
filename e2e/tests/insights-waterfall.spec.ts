import { test, expect } from '../fixtures/pages.fixture';
import {
    seedAsset,
    seedSnapshot,
    seedPerson,
    getToken,
    deletePerson,
    deleteAsset,
} from '../helpers/seed';

test('Waterfall connects signed movements on both scales and masks the endpoints', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Waterfall owner');
    const id = await seedAsset(request, token, { ownerId, name: 'Waterfall fund' });
    try {
        await seedSnapshot(request, token, id, { date: '2024-12-31', value: 250000 });
        await seedSnapshot(request, token, id, {
            date: '2025-01-31',
            investmentChange: 5000,
            value: 248000,
        });
        await page.goto('/insights');
        await page.getByLabel('Portfolio owner', { exact: true }).selectOption(ownerId);
        await page.getByLabel('Period', { exact: true }).selectOption('2025-01');
        await page.getByRole('button', { name: 'Waterfall', exact: true }).click();
        const figure = page.getByRole('figure', { name: 'Total Worth waterfall' });
        for (const name of ['Full scale', 'Zoom in']) {
            await expect(
                figure.getByRole('img', { name: /Gain\/Loss:.*255[,\s.]?000.*→.*248[,\s.]?000/ })
            ).toBeVisible();
            await figure.getByRole('button', { name }).click();
        }
        await page.getByTitle('Hide amounts').click();
        await expect(figure.getByRole('img', { name: 'Gain/Loss: •••• → ••••' })).toBeVisible();
        await expect(figure).not.toContainText(/\d/);
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
