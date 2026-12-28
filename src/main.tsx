import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { Chart } from 'chart.js';

Chart.defaults.font.family = 'Inter, sans-serif';
Chart.defaults.font.size = 12;

Chart.register({
    id: 'restoreCanvasScale',
    beforeDraw(chart) {
        // A reset of the canvas context can erase its transform while retaining
        // the backing bitmap size. Restore the scale before each redraw.
        const ratio = chart.currentDevicePixelRatio;
        chart.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    },
});

// Simple telemetry to catch errors early
const sendLog = (level: string, message: string, details?: unknown) => {
    try {
        const apiUrl = import.meta.env.VITE_API_URL || '/api';
        fetch(`${apiUrl}/logs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                level,
                message,
                details: details ? String(details) : null,
                url: window.location.href,
                userAgent: navigator.userAgent,
            }),
        }).catch(() => {
            // ignore fetch errors
        });
    } catch {
        // ignore setup errors
    }
};

window.addEventListener('error', event => {
    sendLog('fatal', event.message, event.error?.stack);
});

window.addEventListener('unhandledrejection', event => {
    sendLog('fatal', 'Unhandled Promise Rejection', event.reason);
});

// eslint-disable-next-line no-console
console.log('[App] Starting initialization...');

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App />
    </StrictMode>
);
