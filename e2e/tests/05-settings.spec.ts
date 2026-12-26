import { apiOrigin } from '../environment';
import { test, expect } from '../fixtures/pages.fixture';
import {
    seedPerson,
    seedAsset,
    seedSnapshot,
    deleteAsset,
    deletePerson,
    seedCategory,
    deleteCategory,
    getToken,
    getBackupJson,
} from '../helpers/seed';

let token: string;
let settingsPersonId: string;

test.beforeAll(async ({ request }) => {
    token = await getToken(request);
    settingsPersonId = await seedPerson(request, token, 'Settings E2E Person');
});

test.afterAll(async ({ request }) => {
    await deletePerson(request, token, settingsPersonId);
});

test.describe('05 - Settings', () => {
    test('5.1 - currency change: EUR symbol appears on dashboard', async ({
        settings,
        dashboard,
        request,
    }) => {
        const asset = await seedAsset(request, token, {
            ownerId: settingsPersonId,
            name: 'Currency test fund',
        });
        try {
            await seedSnapshot(request, token, asset, { date: '2025-01-31', value: 100 });
            await settings.goto();
            await settings.setCurrency('EUR');
            await dashboard.goto();
            await dashboard.expectTotalContains('€');
        } finally {
            await settings.goto();
            await settings.setCurrency('USD');
            await deleteAsset(request, token, asset);
        }
    });

    test('5.2 - add custom category appears in add-asset dropdown', async ({
        settings,
        dashboard,
        request,
    }) => {
        await settings.goto();
        await settings.addCategory('Real Estate E2E');
        await settings.expectCategoryInList('Real Estate E2E');

        // Open add-asset modal and verify option is available
        await dashboard.goto();
        const modal = await dashboard.openAddAsset();
        await modal.expectCategoryOption('Real Estate E2E');

        // Close modal and cleanup
        await dashboard.page.keyboard.press('Escape');

        // Delete the category via API (no assets using it)
        const categoriesRes = await request.get(`${apiOrigin}/api/categories`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        const categories = (await categoriesRes.json()) as { id: string; label: string }[];
        const cat = categories.find(c => c.label === 'Real Estate E2E');
        if (cat) await deleteCategory(request, token, cat.id);
    });

    test('5.3 - delete category disappears from list', async ({ settings, request }) => {
        const catId = await seedCategory(request, token, 'Throwaway Cat E2E');

        await settings.goto();
        await settings.expectCategoryInList('Throwaway Cat E2E');

        await settings.deleteCategory('Throwaway Cat E2E');
        await settings.expectCategoryNotInList('Throwaway Cat E2E');
    });

    test('5.4 - backup download returns a JSON file', async ({ settings }) => {
        await settings.goto();
        const download = await settings.downloadBackup();
        expect(download.suggestedFilename()).toMatch(/\.json$/);
    });

    test('5.5 - restore backup leaves app functional', async ({ settings, dashboard, request }) => {
        // Get backup JSON via API
        const backupData = await getBackupJson(request, token);
        const marker = await seedPerson(request, token, 'Added after backup');
        await settings.goto();
        await settings.expectPersonInList('Added after backup');
        await settings.clickRestoreData();
        await settings.page.getByTestId('restore-file-input').setInputFiles({
            name: 'portfolio.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(backupData)),
        });
        await expect(
            settings.page.getByText('Restore successful!', { exact: false })
        ).toBeVisible();
        const restored = await getBackupJson(request, token);
        expect(restored).toMatchObject({
            persons: expect.arrayContaining([expect.objectContaining({ id: settingsPersonId })]),
        });
        expect(restored).not.toMatchObject({
            persons: expect.arrayContaining([expect.objectContaining({ id: marker })]),
        });

        // Dashboard should still offer portfolio setup after restoring an empty portfolio.
        await dashboard.goto();
        await expect(dashboard.page.getByTestId('get-started-hero')).toBeVisible();
    });
});

test('asset display switches persist across reloads', async ({ settings }) => {
    await settings.goto();
    const { page } = settings;
    for (const name of ['Show asset heatmap', 'Use Dashboard range for asset returns']) {
        const control = page.getByRole('switch', { name });
        const initial = await control.isChecked({ timeout: 2000 });
        for (const checked of [!initial, initial]) {
            await control.press('Space');
            await expect(control).toBeChecked({ checked });
            await page.reload({ waitUntil: 'networkidle' });
            await expect(control).toBeChecked({ checked });
        }
    }
});

test('mobile settings expose affected assets and keyboard reordering', async ({
    settings,
    request,
}) => {
    const { page } = settings;
    const asset = await seedAsset(request, token, {
        ownerId: settingsPersonId,
        category: 'etf',
        name: 'Settings fund',
    });
    const other = await seedPerson(request, token, 'Last owner');
    try {
        await page.setViewportSize({ width: 320, height: 820 });
        await settings.goto();
        for (const name of ['General', 'People', 'Categories', 'Backup', 'Security']) {
            await expect(
                page
                    .getByRole('navigation', { name: 'Settings sections' })
                    .getByRole('button', { name })
            ).toBeInViewport({ ratio: 1 });
        }
        const owners = page.getByTestId('person-item');
        const owner = owners.filter({ hasText: 'Settings E2E Person' });
        await expect(owner).toContainText('1 asset');
        await expect(owners.filter({ hasText: 'Last owner' })).toContainText('0 assets');
        await expect(page.getByTestId('category-item').filter({ hasText: 'ETFs' })).toContainText(
            '1 asset'
        );
        await owner.getByRole('button', { name: 'Move down' }).press('Enter');
        await expect(owners.last()).toContainText('Settings E2E Person');
        await page.reload({ waitUntil: 'networkidle' });
        await expect(owners.last()).toContainText('Settings E2E Person');
        await owner.getByRole('button', { name: 'Edit' }).press('Enter');
        const name = page.getByRole('textbox', { name: 'Person name' });
        await expect(name).toBeFocused();
        const height = (element: Element) => element.getBoundingClientRect().height;
        expect(await name.evaluate(height)).toBe(48);
        expect(await page.getByTestId('setting-filter').evaluate(height)).toBe(48);
        await page.keyboard.press('Escape');
        await expect(owner.getByRole('button', { name: 'Edit' })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
            320
        );
    } finally {
        await deletePerson(request, token, other);
        await deleteAsset(request, token, asset);
    }
});

test('Backup stays selected and warns before choosing a restore file', async ({ settings }) => {
    const { page } = settings;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const width of [1440, 320]) {
        await page.setViewportSize({ width, height: 720 });
        await settings.goto();
        const backup = page
            .getByRole('navigation', { name: 'Settings sections' })
            .getByRole('button', { name: 'Backup' });
        await backup.click();
        await expect(page.getByRole('button', { name: 'Restore backup' })).toBeInViewport();
        await expect(backup).toHaveAttribute('aria-current', 'location');
        await expect(backup).toBeInViewport();
        await expect(page.getByText(/Choosing a file permanently replaces/)).toBeVisible();
    }
    await settings.clickRestoreData();
    await expect(page.getByText('PERMANENTLY REPLACE ALL CURRENT DATA')).toBeVisible();
});
