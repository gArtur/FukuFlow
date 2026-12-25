import { test as base, type Page } from '@playwright/test';
import { authStatePath } from '../environment';

const AUTH_STATE = authStatePath;

interface AuthFixtures {
    authedPage: Page;
}

export const test = base.extend<AuthFixtures>({
    authedPage: async ({ browser }, use) => {
        const context = await browser.newContext({ storageState: AUTH_STATE });
        const page = await context.newPage();
        await use(page);
        await context.close();
    },
});

export { expect } from '@playwright/test';
