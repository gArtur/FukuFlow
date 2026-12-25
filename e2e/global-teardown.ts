import * as fs from 'fs';
import { authStatePath, databasePath } from './environment';

export default async function globalTeardown() {
    // Delete auth state file
    const authState = authStatePath;
    if (fs.existsSync(authState)) {
        fs.unlinkSync(authState);
    }

    // Delete E2E test database (relative to server/ directory)
    const dbPath = databasePath;
    try {
        fs.rmSync(dbPath, { force: true });
    } catch {
        // File may already be deleted or still locked by the OS
    }
}
