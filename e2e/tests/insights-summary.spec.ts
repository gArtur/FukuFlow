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
        const owner = page.getByTestId('filter-person-' + ownerId);
        await owner.click();
        const size = (element: Element) => {
            const s = getComputedStyle(element);
            return [s.fontFamily, s.fontSize, s.fontWeight, s.height];
        };
        const filter = await owner.boundingBox();
        const view = await page.getByTestId('view-total-worth').evaluate(size);
        const time = await page.getByTestId('time-range-YTD').evaluate(size);
        await page.getByTitle('Insights', { exact: true }).click();
        await expect(owner).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByRole('region', { name: 'Summary' })).toBeVisible();
        await expect.poll(() => owner.boundingBox()).toEqual(filter);
        expect(
            await page.getByRole('button', { name: 'Summary', exact: true }).evaluate(size)
        ).toEqual(view);
        expect(
            await page.getByRole('button', { name: 'Month', exact: true }).evaluate(size)
        ).toEqual(time);
        const period = page.getByLabel('Period', { exact: true });
        const month = page.getByRole('button', { name: 'Month', exact: true });
        expect(await owner.evaluate(size)).toEqual(await month.evaluate(size));
        expect(await period.evaluate(size)).toEqual(await month.evaluate(size));
        await period.selectOption('2025-01');
        const summary = page.getByRole('region', { name: 'Summary' });
        await expect(summary).toContainText(/8[,\s.]?420/);
        await expect(summary).toContainText(/3[,\s.]?420/);
        await expect(summary).toContainText('1.34%');
        await page.getByRole('button', { name: 'Previous period', exact: true }).click();
        await expect(period).toHaveValue('2024-12');
        await page.getByRole('button', { name: 'Next period', exact: true }).click();
        await expect(period).toHaveValue('2025-01');

        for (const width of [640, 390, 320]) {
            await page.setViewportSize({ width, height: 900 });
            const height = (element: Element) => element.getBoundingClientRect().height;
            const segmentHeight = await owner.evaluate(height);
            expect(segmentHeight).toBe(36);
            expect(await month.evaluate(height)).toBe(segmentHeight);
            expect(await period.evaluate(height)).toBe(segmentHeight);
            expect(
                await page.getByRole('button', { name: 'Previous period' }).evaluate(height)
            ).toBe(segmentHeight);

            await page.goto('/');
            const date = page.getByTestId('time-range-YTD');
            await expect(date).toBeVisible();
            expect(await owner.evaluate(height)).toBe(segmentHeight);
            expect(await date.evaluate(height)).toBe(segmentHeight);
            expect(await page.getByTestId('time-range-Custom').evaluate(height)).toBe(
                segmentHeight
            );
            await page.goto('/insights');
            await expect(month).toBeVisible();
        }
    } finally {
        await deleteAsset(request, token, id);
        await deletePerson(request, token, ownerId);
    }
});
