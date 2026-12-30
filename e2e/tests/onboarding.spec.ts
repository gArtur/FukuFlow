import { test, expect } from '../fixtures/auth.fixture';
import { apiOrigin } from '../environment';
import { getToken, deletePerson, seedPerson, seedAsset, seedSnapshot } from '../helpers/seed';

const ownerNames = ['Onboarding Alex', 'Onboarding Sam'];

test('does not interrupt an established portfolio with stale setup progress', async ({
    authedPage: page,
    request,
}) => {
    const token = await getToken(request);
    const ownerId = await seedPerson(request, token, 'Existing owner');
    try {
        const assetId = await seedAsset(request, token, { name: 'Existing savings', ownerId });
        await seedSnapshot(request, token, assetId, { date: '2024-02-01', value: 1100 });
        await seedSnapshot(request, token, assetId, { date: '2024-03-01', value: 1200 });

        await page.goto('/');
        const ownerFilter = page.getByTestId(`filter-person-${ownerId}`);
        await expect(ownerFilter).toBeVisible();
        for (const dismissed of [false, true]) {
            await page.evaluate(dismissed => {
                localStorage.setItem('onboardingProgress', '{"step":"preferences"}');
                if (dismissed) localStorage.setItem('onboardingDismissed', 'true');
                else localStorage.removeItem('onboardingDismissed');
            }, dismissed);
            await page.reload();
            await expect(ownerFilter).toBeVisible();
            await expect(page.getByTestId('onboarding-wizard')).toHaveCount(0);
            await expect(
                page.getByRole('region', { name: 'Continue portfolio setup' })
            ).toHaveCount(0);
        }
    } finally {
        await deletePerson(request, token, ownerId);
    }
});

test('creates and resumes a multi-person portfolio across desktop and mobile', async ({
    authedPage: page,
    request,
}, testInfo) => {
    const token = await getToken(request);
    const headers = { Authorization: `Bearer ${token}` };
    try {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/');
        await page.evaluate(() => {
            localStorage.removeItem('onboardingDismissed');
            localStorage.setItem('onboardingProgress', '{}');
        });
        await page.reload();
        const wizard = page.getByTestId('onboarding-wizard');
        await expect(wizard).toBeVisible();
        const themeSelect = wizard.getByTestId('onboarding-theme-select');
        const originalTheme = await themeSelect.inputValue();
        for (const theme of ['light', 'high-contrast', originalTheme]) {
            await themeSelect.selectOption(theme);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            await expect(themeSelect).toBeEnabled();
        }
        await wizard.getByTestId('onboarding-preferences-submit').click();
        for (const name of ownerNames) {
            await wizard.getByTestId('onboarding-person-input').fill(name);
            await wizard.getByTestId('onboarding-add-person').click();
            await expect(wizard.getByTestId('onboarding-person-input')).toHaveValue('');
        }
        await wizard.getByTestId('onboarding-person-submit').click();
        await wizard
            .getByTestId('onboarding-asset-owner-select')
            .selectOption({ label: ownerNames[0] });
        await wizard.getByTestId('onboarding-asset-name-input').fill('Onboarding ETF');
        await wizard.getByTestId('onboarding-value-input').fill('1200');
        await wizard.getByTestId('onboarding-invested-input').fill('1000');
        await wizard.getByTestId('onboarding-asset-submit').click();
        await expect(wizard.getByTestId('onboarding-asset-name-input')).toHaveValue('');
        await wizard.getByTestId('onboarding-asset-name-input').fill('Onboarding Savings');
        await wizard.getByTestId('onboarding-value-input').fill('800');
        await wizard.getByTestId('onboarding-asset-submit').click();
        await expect(wizard.getByTestId('onboarding-asset-name-input')).toHaveValue('');
        await page.screenshot({ path: testInfo.outputPath('desktop-assets.png') });
        await wizard
            .getByTestId('onboarding-asset-owner-select')
            .selectOption({ label: ownerNames[1] });
        await wizard.getByTestId('onboarding-asset-name-input').fill('Onboarding Bonds');
        await wizard.getByTestId('onboarding-close').click();
        const reminder = page.getByRole('region', { name: 'Continue portfolio setup' });
        const continueButton = reminder.getByRole('button', { name: 'Continue setup' });
        await expect(continueButton).toBeVisible();
        expect((await continueButton.boundingBox())!.width).toBeLessThan(200);
        await page.setViewportSize({ width: 320, height: 640 });
        await expect(continueButton).toBeVisible();
        expect(await reminder.evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(320);
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.getByRole('button', { name: 'Hide setup reminder' }).click();
        await page.reload();
        await expect(page.getByRole('button', { name: 'Hide setup reminder' })).toHaveCount(0);
        await page.goto('/settings');
        await page.getByRole('button', { name: 'Continue setup' }).click();
        await expect(wizard.getByTestId('onboarding-asset-name-input')).toHaveValue(
            'Onboarding Bonds'
        );
        await page.setViewportSize({ width: 320, height: 640 });
        await expect(wizard.getByTestId('onboarding-review-submit')).toBeInViewport();
        expect(await wizard.evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(320);
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(wizard.getByTestId('onboarding-review-submit')).toBeInViewport();
        await page.screenshot({ path: testInfo.outputPath('mobile-assets.png') });
        await wizard.getByTestId('onboarding-review-submit').click();
        await expect(
            wizard.getByRole('heading', { name: 'Your portfolio is ready' })
        ).toBeVisible();
        await expect(wizard.getByTestId('onboarding-total-worth')).toContainText('2,000');
        await expect(wizard.getByText('Awaiting valuation', { exact: true })).toBeVisible();
        await page.screenshot({ path: testInfo.outputPath('mobile-review.png') });
        await wizard.getByLabel('Edit Onboarding Bonds').click();
        await wizard.getByTestId('onboarding-value-input').fill('300');
        await wizard.getByTestId('onboarding-review-submit').click();
        await expect(wizard.getByTestId('onboarding-total-worth')).toContainText('2,300');
        await wizard.getByTestId('onboarding-finish').click();
        await expect(wizard).toHaveCount(0);
        await expect(page).toHaveURL(/\/$/);
        const assets = await request.get(`${apiOrigin}/api/assets`, { headers });
        const saved = (await assets.json()).filter((asset: { name: string }) =>
            asset.name.startsWith('Onboarding ')
        );
        expect(saved).toHaveLength(3);
        expect(
            saved
                .map((asset: { currentValue: number }) => asset.currentValue)
                .sort((a: number, b: number) => a - b)
        ).toEqual([300, 800, 1200]);
    } finally {
        const response = await request.get(`${apiOrigin}/api/persons`, { headers });
        const persons = await response.json();
        for (const person of persons) {
            if (ownerNames.includes(person.name)) await deletePerson(request, token, person.id);
        }
    }
});
