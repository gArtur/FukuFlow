import { test, expect } from '../fixtures/pages.fixture';
import { seedPerson, deletePerson, getToken } from '../helpers/seed';

test('report preferences change only on save or reset', async ({ authedPage: page, request }) => {
    const token = await getToken(request);
    const id = await seedPerson(request, token, 'Preference owner');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const select = (name: string) => page.getByRole('combobox', { name, exact: true });
    const pressed = (name: string) => expect(button(name)).toHaveAttribute('aria-pressed', 'true');
    try {
        await page.goto('/insights');
        await select('Portfolio owner').selectOption(id);
        for (const name of ['Quarter', 'Waterfall', 'Compare', '%']) await button(name).click();
        await select('Metric').selectOption('net');
        await select('History').selectOption('6');
        for (const name of ['Pair', 'Table', 'Report settings']) await button(name).click();
        await select('Opening period').selectOption('0');
        await select('Insight limit').selectOption('1');
        await button('Save as default').click();
        await expect(page.getByText('Saved on this device.')).toBeVisible();
        await button('Year').click();
        await page.reload();
        await expect(select('Portfolio owner')).toHaveValue(id);
        for (const name of ['Quarter', 'Waterfall', 'Compare', '%', 'Table']) await pressed(name);
        await expect(select('History')).toHaveValue('6');
        await button('Chart').click();
        await pressed('Pair');
        await button('Single').click();
        await expect(select('Metric')).toHaveValue('net');
        await button('Report settings').click();
        await expect(select('Opening period')).toHaveValue('0');
        await expect(select('Insight limit')).toHaveValue('1');
        await button('Reset to defaults').click();
        await expect(page.getByText('Defaults restored.')).toBeVisible();
        await page.reload();
        await expect(select('Portfolio owner')).toHaveValue('all');
        for (const name of ['Month', 'Summary', 'Chart', 'Single']) await pressed(name);
        await expect(select('Metric')).toHaveValue('result');
        await expect(select('History')).toHaveValue('12');
        await expect(button('Compare')).toHaveAttribute('aria-pressed', 'false');
        await expect(button('%')).toHaveAttribute('aria-pressed', 'false');
        await button('Report settings').click();
        await expect(select('Opening period')).toHaveValue('1');
        await expect(select('Insight limit')).toHaveValue('3');
    } finally {
        await deletePerson(request, token, id);
    }
});
