import { defineConfig, devices } from '@playwright/test';
import path from 'path';
import { apiOrigin, apiPort, webOrigin, webPort } from './e2e/environment';

const AUTH_STATE = path.join(__dirname, 'e2e', '.auth', 'state.json');

export default defineConfig({
    testDir: './e2e/tests',
    fullyParallel: false,
    workers: 1,
    retries: process.env.CI ? 1 : 0,
    reporter: [['html', { outputFolder: 'e2e/playwright-report', open: 'never' }], ['list']],
    outputDir: 'e2e/test-results',

    use: {
        baseURL: webOrigin,
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
        video: 'off',
    },

    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },
    ],

    webServer: [
        {
            command: 'node server/index.js',
            url: `${apiOrigin}/api/health`,
            reuseExistingServer: false,
            timeout: 30_000,
            env: {
                NODE_ENV: 'test',
                PORT: apiPort,
                HOST: '127.0.0.1',
                CORS_ORIGIN: webOrigin,
                DATABASE_PATH: './db/e2e-test.db',
                JWT_SECRET: 'e2e-test-secret-32-chars-minimum!!',
            },
        },
        {
            command: `npm run dev -- --port ${webPort} --strictPort`,
            url: webOrigin,
            reuseExistingServer: false,
            timeout: 60_000,
            env: { VITE_API_URL: `${apiOrigin}/api` },
        },
    ],

    globalSetup: './e2e/global-setup.ts',
    globalTeardown: './e2e/global-teardown.ts',
});

export { AUTH_STATE };
