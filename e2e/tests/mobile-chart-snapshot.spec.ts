import { test, expect, devices } from '@playwright/test';
import { authStatePath, webOrigin } from '../environment';
import { getToken, seedPerson, deletePerson, seedAsset, seedSnapshot } from '../helpers/seed';

test('mobile charts recover their drawing scale after a canvas reset and snapshot save', async ({
    browser,
    request,
}) => {
    const token = await getToken(request);
    const owner = await seedPerson(request, token, 'Mobile chart owner');
    const context = await browser.newContext({
        ...devices['Pixel 7'],
        storageState: authStatePath,
        baseURL: webOrigin,
    });
    try {
        const asset = await seedAsset(request, token, {
            ownerId: owner,
            name: 'Mobile chart asset',
        });
        await seedSnapshot(request, token, asset, { date: '2025-01-01', value: 1000 });
        await seedSnapshot(request, token, asset, { date: '2025-03-01', value: 1200 });
        const page = await context.newPage();
        await page.goto('/');
        const dismiss = page.getByTestId('onboarding-close');
        if (await dismiss.isVisible()) await dismiss.click();
        await page.getByTestId('time-range-MAX').tap();
        const plots = [
            page.getByTestId('total-worth-chart').getByRole('img'),
            page.getByTestId('allocation-chart').getByRole('img'),
        ];
        const expectCorrectScale = async () => {
            for (const plot of plots) {
                await expect(plot).toBeVisible();
                const scale = await plot.evaluate((node: HTMLCanvasElement) => ({
                    transform: node.getContext('2d')!.getTransform().a,
                    expected: node.width / node.getBoundingClientRect().width,
                }));
                expect(scale.expected).toBeGreaterThan(1);
                expect(scale.transform).toBeCloseTo(scale.expected, 1);
            }
        };
        await expectCorrectScale();
        await page.getByTestId('add-snapshot-btn').tap();
        const modal = page.getByTestId('add-snapshot-modal');
        await modal.getByRole('combobox').fill('Mobile chart asset');
        await modal.getByRole('option', { name: /Mobile chart asset/ }).tap();
        await modal.getByTestId('snapshot-date').fill('2025-04-01');
        await modal.getByTestId('snapshot-value').fill('1500');
        // Simulate a browser resetting the drawing context without resizing the bitmap.
        await page.locator('canvas').evaluateAll(canvases => {
            for (const canvas of canvases) (canvas as HTMLCanvasElement).getContext('2d')!.reset();
        });
        await modal.getByTestId('snapshot-submit').tap();
        await expect(modal).toBeHidden();
        await expect(page.getByTestId('total-worth-value')).toContainText('1,500');
        await expectCorrectScale();
    } finally {
        await context.close();
        await deletePerson(request, token, owner);
    }
});
