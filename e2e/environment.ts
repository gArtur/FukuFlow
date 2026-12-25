import path from 'node:path';

function readPort(name: string, fallback: string): string {
    const value = process.env[name] || fallback;
    if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) {
        throw new Error(`${name} must be a valid TCP port`);
    }
    return value;
}

export const apiPort = readPort('E2E_API_PORT', '3001');
export const webPort = readPort('E2E_WEB_PORT', '5173');
export const apiOrigin = `http://localhost:${apiPort}`;
export const webOrigin = `http://localhost:${webPort}`;
const runId = `${apiPort}-${webPort}`;
export const authStatePath = path.join(__dirname, '.auth', `state-${runId}.json`);
export const databasePath = path.join(__dirname, '..', 'server', 'db', `e2e-test-${runId}.db`);
export const reportPath = path.join(__dirname, 'playwright-report', runId);
export const resultsPath = path.join(__dirname, 'test-results', runId);
