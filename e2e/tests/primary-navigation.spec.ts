import { test, expect } from '../fixtures/pages.fixture';
import { getToken, seedPerson, deletePerson, seedAsset, seedSnapshot } from '../helpers/seed';

let token: string;
let ownerId: string;
test.beforeAll(async ({ request }) => {
    token = await getToken(request);
    ownerId = await seedPerson(request, token, 'Navigation owner');
    const id = await seedAsset(request, token, { ownerId, name: 'Family reserve' });
    await seedSnapshot(request, token, id, {
        date: '2025-01-01',
        value: 150,
        investmentChange: 100,
    });
});
test.afterAll(async ({ request }) => {
    await deletePerson(request, token, ownerId);
});

test('direct links and history retain the parent section', async ({ dashboard, assetDetail }) => {
    const { page } = dashboard;
    const nav = page.getByRole('navigation', { name: 'Main' });
    const dashboardButton = nav.getByRole('button', { name: 'Dashboard', exact: true });
    const insights = nav.getByRole('button', { name: 'Insights', exact: true });
    await assetDetail.goto('navigation-owner', 'family-reserve');
    await expect(page.getByRole('heading', { name: 'Family reserve' })).toBeVisible();
    await expect(dashboardButton.getByText('Dashboard')).toBeVisible();
    await expect(insights.getByText('Insights')).toBeVisible();
    await expect(dashboardButton).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', { name: 'Back to Dashboard' }).press('Enter');
    await expect(page).toHaveURL('/');
    await page.goto('/heatmap');
    await expect(insights).toHaveAttribute('aria-current', 'page');
    await insights.press('Enter');
    await expect(page).toHaveURL('/insights');
    const settings = nav.getByRole('button', { name: 'Settings' });
    await insights.press('Tab');
    await expect(settings).toBeFocused();
    await settings.press('Enter');
    await expect(settings).toHaveAttribute('aria-current', 'page');
    await page.goBack();
    await expect(insights).toHaveAttribute('aria-current', 'page');
    await page.goBack();
    await expect(page).toHaveURL('/heatmap');
    await expect(insights).toHaveAttribute('aria-current', 'page');
});

for (const width of [320, 390]) {
    test(
        'Snapshot remains reachable without covering data at ' + width + 'px',
        async ({ dashboard, assetDetail }) => {
            const { page } = dashboard;
            await page.setViewportSize({ width, height: 700 });
            await dashboard.goto();
            const header = page.getByRole('banner');
            const snapshot = header.getByRole('button', { name: 'Add Snapshot', exact: true });
            const modal = page.getByTestId('add-snapshot-modal');
            await expect(snapshot).toBeVisible();
            await expect(header.getByText('Dashboard', { exact: true })).toBeHidden();
            await snapshot.press('Enter');
            await expect(modal.getByRole('combobox')).toBeFocused();
            await page.keyboard.type('Family');
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('Enter');
            await expect(modal.getByRole('combobox')).toHaveValue(/Family reserve/);
            await modal.getByRole('combobox').click();
            await modal.getByRole('option', { name: /Family reserve/ }).click();
            await expect(modal.getByRole('combobox')).toHaveValue(/Family reserve/);
            await page.keyboard.press('Escape');
            await expect(snapshot).toBeFocused();
            await header.getByTitle('Hide amounts').click();
            await expect(snapshot).toBeDisabled();
            await header.getByTitle('Show amounts').click();
            await assetDetail.goto('navigation-owner', 'family-reserve');
            await expect(header.getByRole('button', { name: 'Dashboard' })).toHaveAttribute(
                'aria-current',
                'page'
            );
            const history = page.getByRole('region', { name: 'Snapshot History' });
            const last = history.getByRole('button', { name: /Jan 1, 2025/ });
            for (const fraction of [0, 0.5, 1]) {
                await page.evaluate(
                    f =>
                        window.scrollTo(
                            0,
                            (document.documentElement.scrollHeight - innerHeight) * f
                        ),
                    fraction
                );
                await expect(snapshot).toBeInViewport({ ratio: 1 });
                const action = await snapshot.boundingBox();
                const bar = await header.boundingBox();
                expect(action!.y + action!.height).toBeLessThanOrEqual(bar!.y + bar!.height);
                expect(
                    await page.evaluate(() => document.documentElement.scrollWidth)
                ).toBeLessThanOrEqual(width);
            }
            await expect(last).toBeInViewport({ ratio: 1 });
            await last.click();
            await expect(history.getByRole('button', { name: 'Edit snapshot' })).toBeVisible();
            await snapshot.press('Enter');
            await expect(modal).toContainText('Family reserve');
            await expect(modal.getByTestId('snapshot-value')).toBeFocused();
            await page.keyboard.press('Escape');
            await expect(snapshot).toBeFocused();
            await header.getByTitle('Hide amounts').click();
            await expect(snapshot).toBeDisabled();
        }
    );
}
