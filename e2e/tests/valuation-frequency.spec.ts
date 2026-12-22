import { test, expect } from '../fixtures/pages.fixture';
import { seedPerson, deletePerson, getToken } from '../helpers/seed';

test('valuation frequency survives creation, edits and reload', async ({
    dashboard,
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const owner = 'Valuation Owner';
    const name = 'Valuation Property';
    const person = await seedPerson(request, token, owner);
    try {
        await dashboard.goto();
        const modal = await dashboard.openAddAsset();
        await modal.fill({ name, owner });
        const frequency = page.getByLabel('Valuation frequency');
        await expect(frequency).toHaveValue('monthly');
        await frequency.selectOption('quarterly');
        await modal.submit();
        await dashboard.clickAssetCard(name);
        await page.getByTitle('Edit Asset', { exact: true }).click();
        await expect(frequency).toHaveValue('quarterly');
        await frequency.selectOption('annual');
        const saved = page.waitForResponse(
            r => r.url().includes('/api/assets/') && r.request().method() === 'PUT' && r.ok()
        );
        await page.getByTestId('add-asset-submit').click();
        await saved;
        await page.reload();
        await page.getByTitle('Edit Asset', { exact: true }).click();
        await expect(frequency).toHaveValue('annual');
    } finally {
        await deletePerson(request, token, person);
    }
});
