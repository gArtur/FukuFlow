import { test, expect } from '../fixtures/pages.fixture';
import { seedPerson, deletePerson, getToken, seedAsset, seedSnapshot } from '../helpers/seed';

test('report preferences change only on save or reset', async ({ authedPage: page, request }) => {
    const token = await getToken(request);
    const id = await seedPerson(request, token, 'Preference owner');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const select = (name: string) => page.getByRole('combobox', { name, exact: true });
    const pressed = (name: string) => expect(button(name)).toHaveAttribute('aria-pressed', 'true');
    try {
        const asset = await seedAsset(request, token, { ownerId: id, name: 'Preference fund' });
        await seedSnapshot(request, token, asset, { date: '2024-12-31', value: 100 });
        await seedSnapshot(request, token, asset, { date: '2025-01-31', value: 105 });
        await page.goto('/insights');
        await button('Preference owner').click();
        for (const name of ['Quarter', 'Waterfall', 'Compare', '%']) await button(name).click();
        await select('Metric').selectOption('net');
        await button('2Y').click();
        for (const name of ['Flows + Gain/Loss', 'Table', 'Report settings'])
            await button(name).click();
        await select('Opening period').selectOption('0');
        await select('Insight limit').selectOption('1');
        await button('Save as default').click();
        await expect(page.getByText('Saved on this device.')).toBeVisible();
        await pressed('Preference owner');
        await button('Year').click();
        await page.reload();
        await pressed('All');
        await button('Preference owner').click();
        for (const name of ['Quarter', 'Waterfall', 'Compare', '%', 'Table']) await pressed(name);
        await pressed('2Y');
        await button('Chart').click();
        await pressed('Flows + Gain/Loss');
        await button('One metric').click();
        await expect(select('Metric')).toHaveValue('net');
        await button('Report settings').click();
        await expect(select('Opening period')).toHaveValue('0');
        await expect(select('Insight limit')).toHaveValue('1');
        await button('Reset to defaults').click();
        await pressed('Preference owner');
        await expect(page.getByText('Defaults restored.')).toBeVisible();
        await page.reload();
        await pressed('All');
        for (const name of ['Month', 'Summary', 'Chart', 'One metric']) await pressed(name);
        await expect(select('Metric')).toHaveValue('result');
        await pressed('1Y');
        await expect(button('Compare')).toHaveAttribute('aria-pressed', 'false');
        await expect(button('%')).toHaveAttribute('aria-pressed', 'false');
        await button('Report settings').click();
        await expect(select('Opening period')).toHaveValue('1');
        await expect(select('Insight limit')).toHaveValue('3');
    } finally {
        await deletePerson(request, token, id);
    }
});
