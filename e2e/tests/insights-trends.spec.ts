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
        await expect(trends.getByRole('link', { name: 'Portfolio Heatmap' })).toBeVisible();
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
        await trends.getByRole('button', { name: /January 2025.*-5\.00%/ }).click();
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
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Paging owner');
    try {
        const id = await seedAsset(request, token, { ownerId, name: 'Paging fund' });
        await seedSnapshot(request, token, id, { date: '2024-12-31', value: 100 });
        await seedSnapshot(request, token, id, { date: '2025-01-31', value: 105 });
        await page.setViewportSize({ width: 320, height: 780 });
        await page.goto('/insights');
        const trends = page.getByRole('region', { name: 'Trends' });
        const period = page.getByLabel('Period', { exact: true });
        const selected = await period.inputValue();
        await expect(trends.getByRole('button', { name: '1Y' })).toHaveAttribute(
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
        await trends.getByRole('button', { name: '2Y' }).click();
        await page.getByRole('button', { name: 'Year', exact: true }).click();
        await trends.getByRole('button', { name: '5Y' }).click();
        await expect(trends.getByRole('button', { name: '5Y' })).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        await trends.getByRole('button', { name: 'Table' }).click();
        const first = trends.getByRole('row').nth(1);
        await first.getByRole('button').last().press('Enter');
        await expect(first).toHaveAttribute('aria-current', 'true');
    } finally {
        await deletePerson(request, token, ownerId);
    }
});
test('Portfolio Heatmap keeps missing months separate from zero and small changes', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Grid owner');
    const id = await seedAsset(request, token, { ownerId, name: 'Retirement fund' });
    try {
        for (const [date, value] of [
            ['2024-12-31', 100000],
            ['2025-01-31', 100000],
            ['2025-03-31', 100001],
        ] as const)
            await seedSnapshot(request, token, id, { date, value });
        await page.goto('/heatmap');
        await page.getByRole('button', { name: 'MAX', exact: true }).click();
        await expect(page.getByRole('dialog', { name: 'Custom date range' })).toHaveCount(0);
        await page.getByRole('button', { name: 'Custom', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Custom date range' });
        await expect(dialog.getByLabel('From', { exact: true })).toBeVisible();
        await expect(dialog.getByLabel('To', { exact: true })).toBeVisible();
        await dialog.getByRole('button', { name: 'Apply range' }).click();
        const cell = (month: string) =>
            page.getByRole('button', { name: new RegExp('Retirement fund.*' + month) });
        await expect(cell('January 2025')).toContainText('0.0%');
        await expect(cell('February 2025')).toContainText('—');
        await expect(cell('March 2025')).toContainText('+<0.01%');
        await cell('March 2025').focus();
        await expect(page.getByRole('tooltip')).toContainText('March 2025');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('tooltip')).toBeHidden();
        await page.getByRole('button', { name: 'Value', exact: true }).click();
        await expect(cell('March 2025')).toContainText('+1');
        await page.getByTitle('Hide amounts').click();
        await cell('March 2025').hover();
        await expect(page.getByRole('tooltip')).not.toContainText('100,001');
        await expect(cell('March 2025')).not.toHaveAccessibleName(/100,001/);
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
test.describe('Heatmap on touch', () => {
    test.use({ hasTouch: true, viewport: { width: 320, height: 780 } });
    test('months expand inline and the same result is inspectable on the full grid', async ({
        authedPage: page,
        request,
    }) => {
        const token = await getToken(request);
        const ownerId = await seedPerson(request, token, 'Month owner');
        const id = await seedAsset(request, token, { ownerId, name: 'Retirement fund' });
        try {
            await seedSnapshot(request, token, id, { date: '2024-12-31', value: 100000 });
            await seedSnapshot(request, token, id, { date: '2025-01-31', value: 100000.01 });
            await page.goto('/heatmap');
            await page.getByRole('button', { name: 'MAX', exact: true }).tap();
            const card = page.getByRole('button', {
                name: /View monthly detail for Retirement fund/,
            });
            await card.tap();
            await expect(card).toHaveAttribute('aria-expanded', 'true');
            const month = page.getByRole('button', { name: /Retirement fund.*January 2025/ });
            await expect(month).toContainText('Jan 25');
            await card.press('Tab');
            await page.keyboard.press('Tab');
            await expect(month).toBeFocused();
            await expect(page.getByRole('tooltip')).toContainText('January 2025');
            await page.keyboard.press('Escape');
            await expect(page.getByRole('tooltip')).toBeHidden();
            await page.getByRole('button', { name: 'Value', exact: true }).tap();
            await expect(month).toContainText('+0.01');
            await page.getByRole('button', { name: 'Show full grid', exact: true }).tap();
            await month.tap();
            await expect(page.getByRole('tooltip')).toContainText('+$0.01');
            await page.getByRole('button', { name: 'Close', exact: true }).tap();
            await expect(page.getByRole('tooltip')).toBeHidden();
            await page.setViewportSize({ width: 1440, height: 840 });
            const previous = page.getByRole('button', { name: /Retirement fund.*December 2024/ });
            await previous.press('Tab');
            await expect(month).toBeFocused();
            await expect(page.getByRole('tooltip')).toContainText('January 2025');
            await expect(
                page.getByRole('tooltip').getByRole('button', { name: 'Close' })
            ).toHaveCount(0);
            await page.keyboard.press('Escape');
            await previous.hover();
            await expect(page.getByRole('tooltip')).toContainText('December 2024');
            await expect(
                page.getByRole('tooltip').getByRole('button', { name: 'Close' })
            ).toHaveCount(0);
            await page.mouse.move(0, 0);
            await expect(page.getByRole('tooltip')).toBeHidden();
            await page.setViewportSize({ width: 320, height: 780 });
            expect(
                await page.evaluate(() => document.documentElement.scrollWidth)
            ).toBeLessThanOrEqual(320);
        } finally {
            await deleteAsset(request, token, id);
            await deletePerson(request, token, ownerId);
        }
    });
});

test('Annual Trends table fills the mobile width when history is missing', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Mobile table owner');
    const id = await seedAsset(request, token, { ownerId, name: 'Mobile table fund' });
    try {
        await seedSnapshot(request, token, id, { date: '2024-12-31', value: 100000 });
        await seedSnapshot(request, token, id, { date: '2025-12-31', value: 138932 });
        await page.route('**/api/settings', async route => {
            const response = await route.fetch();
            await route.fulfill({ response, json: { ...(await response.json()), currency: 'PLN' } });
        });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/insights');
        await page.getByTestId('filter-person-' + ownerId).click();
        await page.getByRole('button', { name: 'Year', exact: true }).click();
        await page.getByLabel('Period', { exact: true }).selectOption('2025');
        const trends = page.getByRole('region', { name: 'Trends' });
        await trends.getByRole('button', { name: '5Y' }).click();
        await trends.getByRole('button', { name: 'Table' }).click();
        const table = trends.getByRole('table');
        const measured = table.getByRole('row').filter({
            has: page.getByRole('button', { name: '2025', exact: true }),
        });
        const missing = table.getByRole('row').filter({ hasText: 'No history' }).first();
        await expect(missing).toBeVisible();
        const lastCell = measured.getByRole('cell').last();
        await expect(lastCell).toContainText('38.93%');
        const right = async (locator: typeof table) => {
            const box = await locator.boundingBox();
            if (!box) throw new Error('Expected visible table element');
            return box.x + box.width;
        };
        for (const width of [390, 320]) {
            await page.setViewportSize({ width, height: 844 });
            await expect(measured.getByRole('cell')).toHaveCount(2);
            expect(await right(lastCell)).toBeCloseTo(await right(table), 0);
            expect(await right(missing.getByRole('cell'))).toBeCloseTo(await right(table), 0);
            await expect(measured.getByRole('cell').first()).toContainText('zł');
            for (const cell of await measured.getByRole('cell').all()) {
                expect(await cell.evaluate(element => {
                    const range = document.createRange();
                    range.selectNodeContents(element);
                    return range.getClientRects().length;
                })).toBe(1);
            }
        }
        await measured.getByRole('button', { name: 'More metrics' }).click();
        const details = table.getByRole('row').filter({ hasText: 'Investment Changes' }).last();
        expect(await right(details.getByRole('cell'))).toBeCloseTo(await right(table), 0);
        await page.setViewportSize({ width: 1440, height: 844 });
        await expect(measured.getByRole('cell')).toHaveCount(4);
        expect(await right(lastCell)).toBeCloseTo(await right(table), 0);
        expect(await right(missing.getByRole('cell'))).toBeCloseTo(await right(table), 0);
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
