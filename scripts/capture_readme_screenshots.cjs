const { chromium } = require('@playwright/test');
const { randomUUID, randomBytes } = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const database = path.join(root, 'server', 'db', `readme-${randomUUID()}.db`);
const output = path.join(root, 'assets', 'readme');
Object.assign(process.env, { NODE_ENV: 'production', DATABASE_PATH: database, JWT_SECRET: randomBytes(32).toString('hex'), CORS_ORIGIN: 'http://127.0.0.1' });
const { db, initializeDb } = require('../server/db');
const { createApp } = require('../server/app');
const { once } = require('node:events');
const assets = [
    ['Alex', 'Global Equity ETF', 'etf', 47000, 800, .085, .042],
    ['Alex', 'Technology Stocks', 'stocks', 24000, 300, .12, .072],
    ['Jamie', 'Treasury Bonds', 'bonds', 42000, 350, .039, .01],
    ['Jamie', 'High-yield Savings', 'cash', 24000, 250, .038, .001],
    ['Morgan', 'Rental Property', 'real_estate', 74000, 0, .045, .012],
    ['Morgan', 'Gold Reserve', 'other', 16000, 100, .065, .035],
];
let origin, token;
async function post(route, data) {
    const response = await fetch(`${origin}/api/${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(data) });
    if (!response.ok) throw new Error(`${route}: ${response.status} ${await response.text()}`);
    return response.json();
}
function iso(date) { return date.toISOString().slice(0, 10); }
async function run() {
    initializeDb();
    const server = createApp(db).listen(0, '127.0.0.1');
    let browser;
    try {
        await once(server, 'listening');
        origin = `http://127.0.0.1:${server.address().port}`;
        token = (await post('auth/setup', { password: 'DemoPortfolio1!' })).token;
        await post('settings', { key: 'currency', value: 'USD' });
        await post('settings', { key: 'theme', value: 'dark' });
        fs.mkdirSync(output, { recursive: true });
        browser = await chromium.launch();
        const onboarding = await browser.newPage({ viewport: { width: 1440, height: 980 } });
        await onboarding.addInitScript(auth => localStorage.setItem('auth_token', auth), token);
        await onboarding.goto(origin);
        await onboarding.waitForLoadState('networkidle');
        const wizard = onboarding.getByTestId('onboarding-wizard');
        await wizard.getByTestId('onboarding-preferences-submit').click();
        for (const name of ['Alex', 'Jamie', 'Morgan']) {
            await wizard.getByTestId('onboarding-person-input').fill(name);
            await wizard.getByTestId('onboarding-add-person').click();
            await wizard.getByTestId('onboarding-person-input').waitFor();
            await onboarding.waitForFunction(() => document.querySelector('[data-testid="onboarding-person-input"]').value === '');
        }
        await wizard.getByTestId('onboarding-person-submit').click();
        const setupAssets = [
            ['Alex', 'Global Equity ETF', 'etf', '47000', '40000'],
            ['Jamie', 'High-yield Savings', 'cash', '24000', '24000'],
            ['Morgan', 'Rental Property', 'real_estate', '74000', '65000'],
            ['Morgan', 'Gold Reserve', 'other', '', ''],
        ];
        for (const [owner, name, category, value, capital] of setupAssets) {
            await wizard.getByTestId('onboarding-asset-owner-select').selectOption({ label: owner });
            await wizard.getByTestId('onboarding-asset-name-input').fill(name);
            await wizard.locator('#onboarding-category').selectOption(category);
            await wizard.getByTestId('onboarding-value-input').fill(value);
            await wizard.getByTestId('onboarding-invested-input').fill(capital);
            if (name === 'Rental Property') await save(onboarding, 'onboarding-assets.png');
            await wizard.getByTestId('onboarding-asset-submit').click();
            await onboarding.waitForFunction(() => document.querySelector('[data-testid="onboarding-asset-name-input"]').value === '');
        }
        await wizard.getByTestId('onboarding-review-submit').click();
        await wizard.getByRole('heading', { name: 'Your portfolio is ready' }).waitFor();
        await save(onboarding, 'onboarding.png');
        await wizard.getByTestId('onboarding-finish').click();
        await wizard.waitFor({ state: 'hidden' });
        await onboarding.close();
        // Clear only the assets created in this isolated demo database before seeding history.
        for (const { id } of db.all('SELECT id FROM assets')) {
            const response = await fetch(origin + '/api/assets/' + id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
            if (!response.ok) throw new Error('Demo asset cleanup failed: ' + response.status);
        }
        const people = Object.fromEntries(db.all('SELECT id, name FROM persons').map(person => [person.name, person.id]));
        const assetIds = {};
        const latestValues = {};
        const now = new Date();
        const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 47, 0));
        for (const [index, [owner, name, category, initial, deposit, drift, risk]] of assets.entries()) {
            const { id } = await post('assets', { name, category, ownerId: people[owner], purchaseDate: iso(start), purchaseAmount: initial, currentValue: initial });
            assetIds[name] = id;
            let value = initial;
            const snapshots = [{ date: iso(start), value: initial, investmentChange: 0, flowKind: 'opening', openingCapital: initial }];
            for (let month = 1; month <= 47; month++) {
                const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + month + 1, 0));
                const market = Math.sin(month * 1.17) * .55 + Math.cos(month * .38) * .45;
                const individual = Math.sin(month * 2.71 + index * 1.9) * .55;
                const flow = month % 4 === 0 ? deposit * 2 : deposit;
                value = Math.round(value * (1 + drift / 12 + risk * (market + individual + .18 + (month === 47 ? .35 : 0))) + flow);
                snapshots.push({ date: iso(date), value, investmentChange: flow, flowKind: 'external' });
            }
            // Include the in-progress month so the Dashboard ends at the current date.
            latestValues[name] = Math.round(value * (1 + drift / 30 + risk * Math.sin(index * 2.1) / 4));
            snapshots.push({ date: iso(now), value: latestValues[name], investmentChange: 0, flowKind: 'external' });
            // Supply a recorded close at the exact annual opening boundary for this demo.
            const openingClose = new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), now.getUTCDate() - 1));
            const boundary = iso(openingClose);
            if (!snapshots.some(snapshot => snapshot.date === boundary)) {
                const prior = snapshots.filter(snapshot => snapshot.date < boundary).at(-1);
                snapshots.push({ date: boundary, value: prior.value, investmentChange: 0, flowKind: 'external' });
                snapshots.sort((a, b) => a.date.localeCompare(b.date));
            }
            await post(`assets/${id}/snapshot/bulk`, { snapshots });
        }
        async function pageFor(route, width = 1440, height = 1160) {
            const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 500 });
            await page.addInitScript(auth => localStorage.setItem('auth_token', auth), token);
            await page.goto(`${origin}/${route}`);
            await page.waitForLoadState('networkidle');
            await page.evaluate(() => document.fonts.ready);
            await page.getByRole('button', { name: 'FukuFlow home' }).waitFor();
            await page.waitForTimeout(1400);
            return page;
        }
        async function save(page, filename, fullPage = false) {
            await page.mouse.move(4, 4);
            await page.waitForTimeout(1800);
            await page.screenshot({ path: path.join(output, filename), fullPage, animations: 'disabled' });
            console.log('Captured', filename);
        }
        let page = await pageFor('');
        await page.getByRole('button', { name: '5Y', exact: true }).click();
        await page.getByRole('button', { name: '1Y', exact: true }).click();
        await save(page, 'dashboard.png');
        await page.getByTitle('Hide amounts').click();
        await save(page, 'privacy.png');
        await page.close();
        page = await pageFor('');
        await page.getByRole('button', { name: 'Add Snapshot', exact: true }).click();
        await page.getByRole('button', { name: 'Record transfer' }).click();
        await page.getByLabel('Source asset', { exact: true }).selectOption(assetIds['High-yield Savings']);
        await page.getByLabel('Destination asset', { exact: true }).selectOption(assetIds['Treasury Bonds']);
        await page.getByLabel('Transfer amount').fill('2500');
        await page.getByText('Calculated estimate', { exact: true }).first().waitFor();
        await save(page, 'transfer.png');
        await page.close();
        page = await pageFor('');
        await page.getByRole('button', { name: 'Add Snapshot', exact: true }).click();
        await page.getByRole('combobox', { name: 'Select Asset' }).fill('Global Equity ETF');
        await page.getByRole('option', { name: /Global Equity ETF/ }).click();
        await page.getByTestId('snapshot-value').fill(String(latestValues['Global Equity ETF'] + 1800));
        await page.locator('#snapshot-investment').fill('1000');
        await save(page, 'snapshot.png');
        await page.close();
        page = await pageFor('');
        await page.getByRole('button', { name: 'Add Asset', exact: true }).click();
        await page.getByTestId('asset-name-input').fill('International Equity ETF');
        await page.getByTestId('asset-category-select').selectOption('etf');
        await page.getByTestId('asset-owner-select').selectOption(people.Alex);
        await page.getByText('Add initial valuation (optional)', { exact: true }).click();
        await page.getByTestId('asset-initial-value-input').fill('12500');
        await page.getByTestId('asset-initial-invested-input').fill('10000');
        await save(page, 'add-asset.png');
        await page.close();
        page = await pageFor('', 1440, 1300);
        await page.getByRole('button', { name: '6M', exact: true }).click();
        await page.getByRole('button', { name: 'Metric details' }).click();
        await save(page, 'metric-details.png');
        await page.close();
        page = await pageFor('insights', 1440, 1150);
        await page.getByRole('region', { name: 'Performance by Asset' }).waitFor();
        const showAll = page.getByRole('button', { name: 'Show all 6 assets' });
        if (await showAll.isVisible()) await showAll.click();
        await save(page, 'insights.png');
        await page.getByLabel('Asset', { exact: true }).selectOption(assetIds['Global Equity ETF']);
        await save(page, 'insights-asset.png');
        await page.getByLabel('Asset', { exact: true }).selectOption('all');
        await page.getByRole('button', { name: 'Waterfall', exact: true }).click();
        await save(page, 'waterfall.png');
        await page.getByRole('button', { name: 'Summary', exact: true }).click();
        await page.getByRole('button', { name: 'Compare', exact: true }).click();
        const comparison = page.getByRole('region', { name: 'Compare periods' });
        await comparison.waitFor();
        await comparison.screenshot({ path: path.join(output, 'compare.png'), animations: 'disabled' });
        console.log('Captured compare.png');
        await page.close();
        page = await pageFor('heatmap', 1440, 870);
        await page.getByText('Portfolio Heatmap', { exact: true }).waitFor();
        await save(page, 'heatmap.png');
        await page.close();
        page = await pageFor('', 390, 844);
        await save(page, 'mobile.png', false);
        await page.close();
        await post('settings', { key: 'theme', value: 'light' });
        page = await pageFor('');
        await save(page, 'dashboard-light.png');
        await page.close();
        await post('settings', { key: 'theme', value: 'high-contrast' });
        page = await pageFor('');
        await save(page, 'dashboard-high-contrast.png');
        await page.close();
        const social = await browser.newPage({ viewport: { width: 1280, height: 640 } });
        const imageData = file => 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
        await social.setContent(`<!doctype html><html lang="en"><head><style>
            * { box-sizing: border-box; }
            body { margin: 0; width: 1280px; height: 640px; overflow: hidden; background: radial-gradient(ellipse at 86% 30%, #23332e 0%, #111619 46%, #0b0d11 85%); color: #f4f4f4; font-family: Arial, sans-serif; }
            .left { position: absolute; left: 62px; top: 76px; width: 365px; }
            .logo { height: 70px; width: 70px; border-radius: 17px; vertical-align: middle; }
            .brand { display: inline-block; font-size: 30px; font-weight: 700; vertical-align: middle; margin-left: 12px; color: #edc24b; }
            h1 { font-size: 52px; line-height: 1.04; letter-spacing: -2px; margin: 38px 0 23px; }
            .sub { color: #b2b9bc; font-size: 19px; line-height: 1.5; width: 330px; }
            .labels { font-size: 15px; color: #e3c36c; margin-top: 30px; font-weight: bold; }
            .screen { position: absolute; top: 61px; left: 456px; width: 765px; height: 520px; overflow: hidden; background: #0b0b0d; border: 1px solid #525c57; border-radius: 18px; box-shadow: 0 24px 48px #000b; }
            .screen img { width: 100%; display: block; }
            .line { position: absolute; left: 0; bottom: 0; height: 5px; width: 100%; background: #c9a230; }
            </style></head><body><div class="left"><img class="logo" alt="FukuFlow logo" src="${imageData(path.join(root, 'public', 'logo.png'))}"><span class="brand">FukuFlow</span><h1>Your wealth.<br>Your data.<br>Your control.</h1><p class="sub">Self-hosted portfolio tracking and investment insights for your household.</p><div class="labels">Open source · Docker · Windows</div></div><div class="screen"><img src="${imageData(path.join(output, 'dashboard.png'))}" alt="FukuFlow Dashboard"></div><div class="line"></div></body></html>`);
        await social.screenshot({ path: path.join(output, 'social-preview.png') });
        await social.close();
        console.log('Captured social-preview.png');
    } finally {
        await browser?.close();
        await new Promise(resolve => server.close(resolve));
        db.close();
        fs.rmSync(database, { force: true });
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
