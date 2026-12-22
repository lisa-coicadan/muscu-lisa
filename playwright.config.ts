import { defineConfig } from '@playwright/test';
import { FAUX_COMPTE_URL } from './e2e/fauxCompte';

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
    // Comptes ouverts comme en production, mais sur une adresse qui n'existe pas : jamais une vraie base.
    env: { VITE_SUPABASE_URL: FAUX_COMPTE_URL, VITE_SUPABASE_PUBLISHABLE_KEY: 'cle-fictive' },
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
