import { test, expect } from '../fixtures/pages.fixture';
import {
    seedAsset,
    seedSnapshot,
    seedPerson,
    getToken,
    deletePerson,
    deleteAsset,
} from '../helpers/seed';

test('Trends keeps its range when selecting an earlier result on mobile', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Trends owner');
    const id = await seedAsset(request, token, { ownerId, name: 'Trends fund' });
    try {
        await seedSnapshot(request, token, id, { date: '2024-12-31', value: 1000 });
        await seedSnapshot(request, token, id, {
            date: '2025-01-31',
            value: 1050,
            investmentChange: 100,
        });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/insights');
        await page.getByTestId('filter-person-' + ownerId).click();
        const period = page.getByLabel('Period', { exact: true });
        await period.selectOption('2025-02');
        const trends = page.getByRole('region', { name: 'Trends' });
        await trends.getByRole('button', { name: 'MAX' }).click();
        await trends.getByRole('button', { name: 'Flows + Gain/Loss' }).click();
        const month = trends.getByRole('button', { name: /January 2025.*100.*50/ });
        await page.getByTitle('Hide amounts', { exact: true }).click();
        await expect(trends.getByText('Gain/Loss', { exact: true })).toBeVisible();
        const hidden = trends.getByRole('button', { name: /January 2025/ });
        await expect(hidden).toHaveAttribute('aria-label', /••••/);
        await expect(hidden).not.toHaveAttribute('aria-label', /100|50/);
        await page.getByTitle('Show amounts', { exact: true }).click();
        await month.click();
        await expect(period).toHaveValue('2025-01');
        await expect(month).toHaveAttribute('aria-pressed', 'true');
        await expect(trends.getByRole('button', { name: 'MAX' })).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        await trends.getByRole('button', { name: 'Table' }).click();
        await trends.getByRole('button', { name: /December 2024/ }).click();
        await expect(period).toHaveValue('2024-12');
        await trends.getByRole('button', { name: 'Heatmap' }).click();
        await trends.getByRole('button', { name: /January 2025.*-4\.55%/ }).click();
        await expect(period).toHaveValue('2025-01');
        await expect(trends.getByRole('button', { name: 'MAX' })).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        await expect(page.getByTestId('filter-person-' + ownerId)).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        await trends.getByRole('link', { name: 'Portfolio Heatmap' }).click();
        await expect(page).toHaveURL(/\/heatmap$/);
        await expect(
            page.getByRole('button', { name: 'Trends owner', exact: true })
        ).toHaveAttribute('aria-pressed', 'true');
        await page.getByTitle('Dashboard', { exact: true }).click();
        await expect(page.getByTestId('filter-person-' + ownerId)).toHaveAttribute(
            'aria-pressed',
            'true'
        );
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
test('Trends pages through visible columns independently of the selected period', async ({
    authedPage: page,
}) => {
    await page.setViewportSize({ width: 320, height: 780 });
    await page.goto('/insights');
    const trends = page.getByRole('region', { name: 'Trends' });
    const period = page.getByLabel('Period', { exact: true });
    const selected = await period.inputValue();
    await expect(trends.getByRole('button', { name: '12 months' })).toHaveAttribute(
        'aria-pressed',
        'true'
    );
    const visible = trends.getByRole('status', { name: 'Visible periods' });
    const before = await visible.innerText();
    await trends.getByRole('button', { name: 'Earlier periods' }).press('Enter');
    await expect(visible).not.toHaveText(before);
    await expect(period).toHaveValue(selected);
    await trends.getByRole('button', { name: 'Later periods' }).click();
    await expect(visible).toHaveText(before);
    await page.getByRole('button', { name: 'Quarter', exact: true }).click();
    await trends.getByRole('button', { name: '6 quarters' }).click();
    await page.getByRole('button', { name: 'Year', exact: true }).click();
    await trends.getByRole('button', { name: '24 years' }).click();
    await expect(trends.getByRole('button', { name: '24 years' })).toHaveAttribute(
        'aria-pressed',
        'true'
    );
    await trends.getByRole('button', { name: 'Table' }).click();
    const first = trends.getByRole('row').nth(1);
    await first.getByRole('button').last().press('Enter');
    await expect(first).toHaveAttribute('aria-current', 'true');
});
