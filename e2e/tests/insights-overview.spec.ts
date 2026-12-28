import { apiOrigin } from '../environment';
import { test, expect } from '../fixtures/pages.fixture';
import {
    seedAsset,
    seedSnapshot,
    seedPerson,
    getToken,
    deletePerson,
    deleteAsset,
} from '../helpers/seed';
import type { Asset } from '../../src/types';

const api = `${apiOrigin}/api`;
for (const theme of ['dark', 'light', 'high-contrast']) {
    test(
        'Overview links owners, history, privacy and valuation edits in ' + theme,
        async ({ authedPage: page, request }) => {
            const token = await getToken(request);
            const headers = { Authorization: 'Bearer ' + token };
            const settings = await (await request.get(api + '/settings', { headers })).json();
            async function applyTheme(value: string) {
                expect(
                    (
                        await request.post(api + '/settings', {
                            headers,
                            data: { key: 'theme', value },
                        })
                    ).ok()
                ).toBeTruthy();
            }
            const owners: string[] = [];
            const ids: string[] = [];
            try {
                await applyTheme(theme);
                for (const [name, value] of [
                    ['North', 1150],
                    ['South', 900],
                ] as const) {
                    const ownerId = await seedPerson(request, token, name);
                    owners.push(ownerId);
                    const id = await seedAsset(request, token, { ownerId, name: name + ' fund' });
                    ids.push(id);
                    await seedSnapshot(request, token, id, {
                        date: '2024-12-31',
                        value: 1000,
                        investmentChange: 1000,
                    });
                    await seedSnapshot(request, token, id, { date: '2025-01-31', value });
                    await seedSnapshot(request, token, id, { date: '2025-02-28', value });
                }
                await page.goto('/insights');
                await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
                const period = page.getByLabel('Period', { exact: true });
                const owner = page.getByTestId('filter-person-' + owners[0]);
                const trends = page.getByRole('region', { name: 'Trends' });
                const ranking = page.getByRole('region', { name: 'Performance by Asset' });
                const summary = page.getByRole('region', { name: 'Summary' });
                const view = (name: string) =>
                    trends.getByRole('button', { name, exact: true }).click();
                await page.getByTestId('filter-all').click();
                await period.selectOption('2025-03');
                await expect(ranking).toContainText('South fund');
                await owner.click();
                await expect(ranking).not.toContainText('South fund');
                await expect(summary).toContainText('Return unavailable');
                await page.getByRole('button', { name: 'Compare', exact: true }).click();
                await expect(page.getByLabel('Comparison period')).toHaveValue('previous');
                for (const width of [1440, 1024, 768, 390, 320]) {
                    await page.setViewportSize({ width, height: 900 });
                    const selectedBar = trends.getByRole('button', { name: /March 2025/ });
                    await expect
                        .poll(() =>
                            selectedBar.evaluate(button => {
                                const bar = button.getBoundingClientRect();
                                const plot = button.parentElement!.getBoundingClientRect();
                                return bar.left >= plot.left - 1 && bar.right <= plot.right + 1;
                            })
                        )
                        .toBe(true);
                    const left = await summary.boundingBox();
                    const right = await ranking.boundingBox();
                    const below = await trends.boundingBox();
                    if (!left || !right || !below) throw Error('Missing report panels');
                    if (width >= 1024) {
                        expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
                        expect(right.y).toBeCloseTo(left.y, 0);
                        expect(below.width).toBeGreaterThanOrEqual(left.width + right.width);
                    } else expect(right.y).toBeGreaterThanOrEqual(left.y + left.height);
                    expect(below.y).toBeGreaterThanOrEqual(
                        Math.max(left.y + left.height, right.y + right.height)
                    );
                    expect(
                        await page.evaluate(() => document.documentElement.scrollWidth)
                    ).toBeLessThanOrEqual(width);
                }
                await view('Table');
                await view('2Y');
                const table = trends.getByRole('table');
                await expect(table).toBeVisible();
                for (const width of [1440, 320]) {
                    await page.setViewportSize({ width, height: 720 });
                    const bounds = await table.boundingBox();
                    const panel = await trends.boundingBox();
                    if (!bounds || !panel) throw Error('Missing history table');
                    expect(bounds.y + bounds.height).toBeLessThanOrEqual(
                        panel.y + panel.height + 1
                    );
                    expect(bounds.width).toBeLessThanOrEqual(panel.width + 1);
                    if (width === 1440) {
                        await table.evaluate(el =>
                            window.scrollBy(0, el.getBoundingClientRect().top + 100)
                        );
                        const heading = await table.getByRole('columnheader').first().boundingBox();
                        const banner = await page.getByRole('banner').boundingBox();
                        if (!heading || !banner) throw Error('Missing sticky heading');
                        expect(heading.y).toBeCloseTo(banner.y + banner.height, 0);
                    }
                }
                await trends.getByRole('button', { name: 'More metrics' }).first().click();
                await expect(
                    trends.getByRole('cell', { name: /Investment Changes.*Total change/ })
                ).toBeVisible();
                await trends.getByRole('button', { name: /February 2025/ }).click();
                await expect(period).toHaveValue('2025-02');
                await view('Heatmap');
                await trends.getByRole('button', { name: /January 2025.*15\.00%/ }).click();
                await expect(period).toHaveValue('2025-01');
                await expect(ranking).toContainText('150');
                await view('Chart');
                await page.getByTitle('Hide amounts', { exact: true }).click();
                const jan = trends.getByRole('button', { name: /January 2025/ });
                await expect(jan).toHaveAttribute('aria-pressed', 'true');
                await expect(jan).toHaveAttribute('aria-label', /••••/);
                await expect(summary).not.toContainText('150');
                await expect(summary).toContainText('15.00%');
                await jan.focus();
                await expect(trends.getByRole('tooltip')).toContainText('••••');
                await expect(trends.getByRole('tooltip')).not.toContainText('150');
                await expect(ranking).not.toContainText('150');
                await page.getByTitle('Show amounts', { exact: true }).click();
                await page.getByRole('button', { name: 'Report settings' }).click();
                await page.getByRole('button', { name: 'Save as default' }).click();
                const assets: Asset[] = await (
                    await request.get(api + '/assets', { headers })
                ).json();
                const snapshot = assets
                    .find(a => a.id === ids[0])
                    ?.valueHistory.find(s => s.date.startsWith('2025-01'));
                expect(snapshot?.id).toBeTruthy();
                expect(
                    (
                        await request.put(api + '/snapshots/' + snapshot?.id, {
                            headers,
                            data: {
                                date: '2025-01-31',
                                value: 1250,
                                investmentChange: 0,
                                notes: '',
                            },
                        })
                    ).ok()
                ).toBeTruthy();
                await page.reload();
                await expect(page.getByTestId('filter-all')).toHaveAttribute(
                    'aria-pressed',
                    'true'
                );
                await owner.click();
                await expect(period).toHaveValue('2025-01');
                await expect(jan).toHaveAttribute('aria-label', /250/);
                await expect(summary).toContainText('25.00%');
                await expect(ranking).toContainText('250');
            } finally {
                for (const id of ids) await deleteAsset(request, token, id);
                for (const id of owners) await deletePerson(request, token, id);
                await applyTheme(settings.theme ?? 'dark');
            }
        }
    );
}
