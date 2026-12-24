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
        await trends.getByRole('button', { name: 'Pair' }).click();
        const month = trends.getByRole('button', { name: /January 2025.*100.*50/ });
        await page.getByTitle('Hide amounts', { exact: true }).click();
        await expect(trends.getByText('Investment result', { exact: true })).toBeVisible();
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
