import { test, expect } from '../fixtures/pages.fixture';
import {
    seedPerson,
    deletePerson,
    getToken,
    seedAsset,
    seedSnapshot,
    deleteAsset,
} from '../helpers/seed';

function slugify(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-');
}

let token: string;
let personId: string;
const OWNER_NAME = 'E2E Owner';
const ASSET_NAME = 'Test ETF';

test.beforeAll(async ({ request }) => {
    token = await getToken(request);
    personId = await seedPerson(request, token, OWNER_NAME);
});

test.afterAll(async ({ request }) => {
    // Cascade-deletes all assets owned by this person
    await deletePerson(request, token, personId);
});

test.describe('02 - Asset lifecycle', () => {
    test('2.1 - create asset via modal', async ({ dashboard }) => {
        await dashboard.goto();
        const modal = await dashboard.openAddAsset();
        const viewport = dashboard.page.viewportSize()!;
        const height = (element: Element) => element.getBoundingClientRect().height;
        for (const width of [1440, 320]) {
            await dashboard.page.setViewportSize({ width, height: 900 });
            const nameHeight = await modal.nameInput.evaluate(height);
            expect(nameHeight).toBe(48);
            expect(await modal.categorySelect.evaluate(height)).toBe(nameHeight);
            expect(await modal.ownerSelect.evaluate(height)).toBe(nameHeight);
        }
        await dashboard.page.setViewportSize(viewport);
        await modal.fill({ name: ASSET_NAME, owner: OWNER_NAME });
        await modal.submit();

        await dashboard.expectAssetCard(ASSET_NAME);
    });

    test('creates an asset with an initial valuation from the dashboard', async ({ dashboard, assetDetail }) => {
        await dashboard.goto();
        const modal = await dashboard.openAddAsset();
        await modal.fill({ name: 'Initial valuation ETF', owner: OWNER_NAME });
        await modal.modal.getByRole('button', { name: /Add initial valuation/ }).click();
        await modal.modal.getByLabel('Current value').fill('1200');
        await modal.modal.getByLabel('Invested Capital').fill('1000');
        await modal.modal.getByLabel('Valuation date').fill('2025-01-15');
        const viewport = dashboard.page.viewportSize()!;
        await dashboard.page.setViewportSize({ width: 390, height: 844 });
        await expect(modal.submitBtn).toBeVisible();
        await dashboard.page.setViewportSize(viewport);
        await modal.submit();
        await dashboard.expectAssetCard('Initial valuation ETF');
        await dashboard.clickAssetCard('Initial valuation ETF');
        await expect(assetDetail.page.getByRole('region', { name: 'Latest position' })).toContainText('Total Worth$1,200');
        await expect(assetDetail.page.getByRole('region', { name: 'Latest position' })).toContainText('Invested Capital$1,000');
        await expect(assetDetail.page.getByTestId('snapshot-row-edit').first()).toBeVisible();
    });

    test('2.2 - navigate to asset detail page', async ({ dashboard, assetDetail }) => {
        await dashboard.goto();
        await dashboard.clickAssetCard(ASSET_NAME);

        const ownerSlug = slugify(OWNER_NAME);
        const assetSlug = slugify(ASSET_NAME);
        await assetDetail.expectUrl(ownerSlug, assetSlug);
        await assetDetail.expectSnapshotTableEmpty();
    });

    test('2.3 - add snapshot', async ({ dashboard, assetDetail }) => {
        await dashboard.goto();
        await dashboard.clickAssetCard(ASSET_NAME);

        const snapshotModal = await assetDetail.openAddSnapshot();
        await snapshotModal.fill({ value: '50000', date: '2025-01-15' });
        await snapshotModal.submit();

        // Row appears in the table
        await expect(assetDetail.page.getByTestId('snapshot-row-edit').first()).toBeVisible();
    });

    test('2.4 - edit snapshot value', async ({ dashboard, assetDetail }) => {
        await dashboard.goto();
        await dashboard.clickAssetCard(ASSET_NAME);

        const editModal = await assetDetail.editFirstSnapshot();
        await editModal.updateValue('55000');

        // Row still present after edit
        await expect(assetDetail.page.getByTestId('snapshot-row-edit').first()).toBeVisible();
    });

    test('2.5 - delete snapshot', async ({ dashboard, assetDetail }) => {
        await dashboard.goto();
        await dashboard.clickAssetCard(ASSET_NAME);

        const editModal = await assetDetail.editFirstSnapshot();
        await editModal.delete();

        await assetDetail.expectSnapshotTableEmpty();
    });

    test('2.6 - delete asset redirects to dashboard', async ({ dashboard, assetDetail }) => {
        await dashboard.goto();
        await dashboard.clickAssetCard(ASSET_NAME);
        await assetDetail.deleteAsset();

        // Back on dashboard, asset card is gone
        await expect(assetDetail.page).toHaveURL('/');
        await dashboard.expectNoAssetCard(ASSET_NAME);
    });
});

test('the latest position remains separate from the selected period and hidden in Privacy', async ({
    dashboard,
    request,
}) => {
    const id = await seedAsset(request, token, { ownerId: personId, name: 'Horizon' });
    try {
        await seedSnapshot(request, token, id, {
            date: '2025-01-31',
            value: 110,
            investmentChange: 100,
        });
        await seedSnapshot(request, token, id, { date: '2025-02-28', value: 122 });
        await seedSnapshot(request, token, id, {
            date: '2025-03-31',
            value: 90,
            investmentChange: -15,
        });
        const { page } = dashboard;
        await dashboard.goto();
        await dashboard.clickAssetCard('Horizon');
        const latest = page.getByRole('region', { name: 'Latest position' });
        await expect(latest).toContainText('Total Worth$90');
        await expect(latest).toContainText('Invested Capital$85');
        await expect(latest).toContainText('Lifetime Gain/Loss+$5');
        const chart = page.getByTestId('total-worth-chart');
        const period = page.getByRole('region', { name: 'Selected period' });
        await period.getByRole('button', { name: 'MAX', exact: true }).click();
        await period.getByRole('button', { name: 'Custom', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Custom date range' });
        await dialog.getByLabel('From', { exact: true }).fill('2025-02-01');
        await dialog.getByLabel('To', { exact: true }).fill('2025-02-28');
        await dialog.getByRole('button', { name: 'Apply range' }).click();
        await expect(chart).toContainText('Gain/Loss+$12');
        const plot = chart.getByRole('img');
        await expect(plot).toHaveAccessibleName(/Lifetime Gain\/Loss: \+\$22/);
        await chart.getByRole('button', { name: 'Performance' }).click();
        await expect(plot).toHaveAccessibleName(/Period Gain\/Loss: \+\$12/);
        await expect(latest).toContainText('Lifetime Gain/Loss+$5');
        await page.setViewportSize({ width: 320, height: 820 });
        await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
        await page.getByTitle('Hide amounts').click();
        await expect(latest).not.toContainText('$');
        await expect(plot).not.toHaveAccessibleName(/\$/);
        await expect(page.getByTestId('asset-edit-btn')).toBeDisabled();
        await expect(page.getByTestId('asset-delete-btn')).toBeDisabled();
    } finally {
        await deleteAsset(request, token, id);
    }
});
