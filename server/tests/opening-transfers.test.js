const request = require('supertest');
const { randomUUID } = require('node:crypto');
const { createTestApp, setupAndLogin, authHeader } = require('./helpers');

describe('Opening balances and transfers', () => {
    let app, db, token, source, destination;
    async function createAsset(name) {
        const owner = await request(app).post('/api/persons').set(authHeader(token)).send({ name });
        const asset = await request(app).post('/api/assets').set(authHeader(token)).send({
            name, category: 'cash', ownerId: owner.body.id, purchaseDate: '2024-01-01',
        });
        return asset.body.id;
    }
    async function snapshot(id, data) {
        return request(app).post(`/api/assets/${id}/snapshot`).set(authHeader(token)).send(data);
    }
    async function assets() {
        return (await request(app).get('/api/assets').set(authHeader(token))).body;
    }
    beforeAll(async () => {
        ({ app, db } = await createTestApp());
        token = await setupAndLogin(app);
    });
    afterAll(() => db.close());
    beforeEach(async () => {
        source = await createAsset('Source');
        destination = await createAsset('Destination');
    });
    it('records an opening valuation and its historic capital without creating a dated flow', async () => {
        const response = await snapshot(source, { date: '2024-01-01', value: 150, openingCapital: 100, flowKind: 'opening', investmentChange: 0, notes: 'Existing holding' });
        expect(response.status).toBe(200);
        await snapshot(source, { date: '2024-02-01', value: 170, investmentChange: 0, flowKind: 'external' });
        const asset = (await assets()).find(a => a.id === source);
        expect(asset).toMatchObject({ purchaseAmount: 100, currentValue: 170 });
        expect(asset.valueHistory[0]).toMatchObject({ value: 150, investmentChange: 0, flowKind: 'opening', openingCapital: 100, notes: 'Existing holding' });
        const id = asset.valueHistory[0].id;
        await request(app).put(`/api/snapshots/${id}`).set(authHeader(token)).send({ date: '2024-01-01', value: 150, investmentChange: 0, flowKind: 'opening', openingCapital: 90 });
        expect((await assets()).find(a => a.id === source).purchaseAmount).toBe(90);
        await request(app).delete(`/api/snapshots/${id}`).set(authHeader(token));
        expect((await assets()).find(a => a.id === source).purchaseAmount).toBe(0);
    });
    it('preserves legacy records, records explicit funding and identifies unknown opening capital', async () => {
        const requestId = randomUUID();
        const opening = { date: '2024-01-01', value: 150, openingCapital: null, flowKind: 'opening', requestId };
        expect((await snapshot(source, opening)).status).toBe(200);
        expect((await snapshot(source, opening)).status).toBe(200);
        expect((await snapshot(source, { ...opening, value: 160 })).status).toBe(409);
        const legacy = { date: '2024-01-01', value: 120, investmentChange: 100, notes: 'Prior history' };
        expect((await snapshot(destination, legacy)).status).toBe(200);
        const before = (await assets()).find(a => a.id === destination).valueHistory[0];
        expect(before.flowKind).toBeUndefined();
        expect(before).toMatchObject({ investmentChange: 100, value: 120, notes: 'Prior history' });
        const backup = (await request(app).get('/api/backup').set(authHeader(token))).body;
        // A pre-metadata history row still round-trips with its original id and data.
        const row = backup.history.find(h => h.id === before.id);
        for (const key of ['flowKind', 'openingCapital', 'transferId', 'requestId']) delete row[key];
        expect((await request(app).post('/api/backup/restore').set(authHeader(token)).send(backup)).status).toBe(200);
        expect((await assets()).find(a => a.id === destination).valueHistory[0]).toEqual(before);
        expect((await assets()).find(a => a.id === source).valueHistory).toMatchObject([{ openingCapital: null, flowKind: 'opening', investmentChange: 0 }]);
        const funded = await createAsset('Funded');
        expect((await snapshot(funded, { date: '2024-01-01', value: 120, investmentChange: 100, flowKind: 'external' })).status).toBe(200);
        expect((await assets()).find(a => a.id === funded)).toMatchObject({ purchaseAmount: 100, valueHistory: [{ investmentChange: 100, flowKind: 'external' }] });
    });

    it('rejects import before an explicit opening balance atomically', async () => {
        await snapshot(source, { date: '2024-02-01', value: 150, flowKind: 'opening', openingCapital: 100 });
        const importResponse = await request(app).post(`/api/assets/${source}/snapshot/bulk`).set(authHeader(token)).send({ snapshots: [
            { date: '2024-01-01', value: 100, investmentChange: 100 },
            { date: '2024-03-01', value: 170, investmentChange: 10 },
        ] });
        expect(importResponse.status).toBe(409);
        expect((await assets()).find(a => a.id === source)).toMatchObject({ purchaseAmount: 100, currentValue: 150, valueHistory: [{ openingCapital: 100 }] });
    });

    it('marks an isolated imported transfer as incomplete rather than guessing another leg', async () => {
        const id = randomUUID();
        await snapshot(source, { date: '2024-01-01', value: 100, flowKind: 'opening', openingCapital: 100 });
        const response = await request(app).post(`/api/assets/${source}/snapshot/bulk`).set(authHeader(token)).send({ snapshots: [
            { date: '2024-02-01', value: 75, investmentChange: -25, flowKind: 'transfer', transferId: id },
        ] });
        expect(response.status).toBe(200);
        expect((await assets()).find(a => a.id === source).valueHistory[1]).toMatchObject({ transferId: id, transferComplete: false });
    });
    it('creates, retries, updates, backs up, and deletes both transfer legs together', async () => {
        for (const id of [source, destination]) await snapshot(id, { date: '2024-01-01', value: 100, flowKind: 'opening', openingCapital: 100 });
        const id = randomUUID();
        const data = { sourceAssetId: source, destinationAssetId: destination, sourceDate: '2024-02-01', destinationDate: '2024-02-03', sourceValue: 75, destinationValue: 125, amount: 25, notes: 'Move' };
        const put = data => request(app).put(`/api/transfers/${id}`).set(authHeader(token)).send(data);
        expect((await put({ ...data, destinationDate: '2024-01-31' })).status).toBe(409);
        expect((await put({ ...data, destinationAssetId: source })).status).toBe(400);
        expect((await put({ ...data, amount: 0 })).status).toBe(400);
        expect((await put(data)).status).toBe(200);
        expect((await put(data)).status).toBe(200);
        let all = await assets();
        const from = all.find(a => a.id === source);
        const to = all.find(a => a.id === destination);
        expect(from).toMatchObject({ purchaseAmount: 75, currentValue: 75 });
        expect(to).toMatchObject({ purchaseAmount: 125, currentValue: 125 });
        expect(from.valueHistory).toHaveLength(2);
        expect(to.valueHistory).toHaveLength(2);
        expect(from.valueHistory[1]).toMatchObject({ transferId: id, transferComplete: true, flowKind: 'transfer', investmentChange: -25 });
        expect(to.valueHistory[1]).toMatchObject({ transferId: id, transferComplete: true, flowKind: 'transfer', investmentChange: 25 });
        expect((await request(app).delete(`/api/snapshots/${from.valueHistory[1].id}`).set(authHeader(token))).status).toBe(409);
        expect((await put({ ...data, destinationAssetId: randomUUID() })).status).toBe(404);
        expect((await assets()).find(a => a.id === source).purchaseAmount).toBe(75);
        expect((await put({ ...data, amount: 30, sourceValue: 70, destinationValue: 130 })).status).toBe(200);
        const backup = (await request(app).get('/api/backup').set(authHeader(token))).body;
        expect((await request(app).post('/api/backup/restore').set(authHeader(token)).send(backup)).status).toBe(200);
        all = await assets();
        expect(all.find(a => a.id === source).purchaseAmount).toBe(70);
        expect(all.find(a => a.id === destination).valueHistory[1]).toMatchObject({ transferId: id, investmentChange: 30, transferComplete: true });
        expect((await request(app).delete(`/api/transfers/${id}`).set(authHeader(token))).status).toBe(204);
        expect((await request(app).delete(`/api/transfers/${id}`).set(authHeader(token))).status).toBe(204);
        expect((await assets()).find(a => a.id === source)).toMatchObject({ currentValue: 100, purchaseAmount: 100 });
        expect((await assets()).find(a => a.id === destination)).toMatchObject({ currentValue: 100, purchaseAmount: 100 });
    });
});
