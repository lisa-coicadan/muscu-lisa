import { defineConfig } from '@playwright/test';

// Parcours dans un navigateur, sur la version construite. Port à part pour ne pas gêner
// un serveur déjà lancé. CHROME_EXE : un navigateur Chromium déjà installé sur la machine.
const PORT = 4321;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'fr-FR',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    launchOptions: process.env.CHROME_EXE ? { executablePath: process.env.CHROME_EXE } : {},
  },
  webServer: {
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
