import { defineConfig, devices } from '@playwright/test';

// E2E real del Marketing System (e2e/real/marketing). No arranca servidores:
// los levanta e2e/real/marketing/stack.mjs en puertos propios (Postgres 54371, API 3131, Vite 5303),
// así nunca toca el backend :3001 ni el backoffice :5173 de desarrollo.
export default defineConfig({
  testDir: './e2e/real/marketing',
  // Aparte de test-results/marketing-real (capturas y logs), que Playwright no debe vaciar
  outputDir: './test-results/marketing-real-artifacts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 240_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5303',
    trace: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        // E2E_BROWSER_CHANNEL=chrome usa el Google Chrome instalado en vez del Chromium de Playwright
        ...(process.env.E2E_BROWSER_CHANNEL ? { channel: process.env.E2E_BROWSER_CHANNEL } : {}),
      },
    },
  ],
});
