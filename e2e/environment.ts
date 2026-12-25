export const apiPort = process.env.E2E_API_PORT || '3001';
export const webPort = process.env.E2E_WEB_PORT || '5173';
export const apiOrigin = `http://localhost:${apiPort}`;
export const webOrigin = `http://localhost:${webPort}`;
