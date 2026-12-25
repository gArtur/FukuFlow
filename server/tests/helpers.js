const { openDatabase, initSchema } = require('../database');
const request = require('supertest');
const { createApp } = require('../app');

async function createTestApp() {
    const db = openDatabase(':memory:');
    initSchema(db);
    const app = createApp(db);
    return { app, db };
}

async function setupAndLogin(app, password = 'TestPass123!') {
    await request(app).post('/api/auth/setup').send({ password });
    const res = await request(app).post('/api/auth/login').send({ password });
    return res.body.token;
}

function authHeader(token) {
    return { Authorization: `Bearer ${token}` };
}

module.exports = { createTestApp, setupAndLogin, authHeader };
