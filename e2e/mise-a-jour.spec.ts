// L'app installée : ouverture sans réseau, et arrivée d'une nouvelle version sur un réseau lent.
// Un petit serveur propre au test, pour pouvoir couper le réseau et changer de version. Aucune vraie donnée.
import { createServer, type Server, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { AddressInfo, Socket } from 'node:net';
import { test, expect, type Page } from '@playwright/test';

// Les adresses extérieures sont coupées par le navigateur, pas par `route` : `route` surveille aussi le service
// worker et peut bloquer une page pendant qu'une nouvelle version prend la main.
test.use({ serviceWorkers: 'allow', launchOptions: {
  ...(process.env.CHROME_EXE ? { executablePath: process.env.CHROME_EXE } : {}),
  args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'],
} });

const DIST = 'dist';
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// La « version suivante » : la même app, avec un autre numéro et un autre nom de fichier principal.
// Lu au début du test : la version construite n'existe pas encore quand ce fichier est chargé.
let mainFile = '';
let buildId = '';
test.beforeAll(() => {
  const home = readFileSync(join(DIST, 'index.html'), 'utf-8');
  mainFile = home.match(/assets\/(index-[\w-]+)\.js/)![1];
  buildId = home.match(/app-build-id" content="(\d+)"/)![1];
});
const next = (text: string) => text
  .replaceAll(mainFile, `${mainFile}-suivante`)
  .replaceAll(`content="${buildId}"`, 'content="999"')
  .replace(/(url:"app-shell\.html",revision:")[^"]+/, '$1suivante');

class Site {
  version = 1;
  pageDelay = 0;
  cut = false;
  private sockets = new Set<Socket>();
  private server: Server;
  url = '';
  constructor() {
    this.server = createServer((req, res) => {
      const path = new URL(req.url!, 'http://x').pathname;
      const answer = () => this.answer(path, res);
      if (req.url === '/' && this.pageDelay) setTimeout(answer, this.pageDelay); else answer();
    });
    this.server.on('connection', (s) => {
      if (this.cut) { s.destroy(); return; }
      this.sockets.add(s);
      s.on('close', () => this.sockets.delete(s));
    });
  }
  private answer(path: string, res: ServerResponse) {
    const isNew = this.version === 2;
    const wanted = isNew ? path.replace(`${mainFile}-suivante`, mainFile) : path;
    // Comme en ligne : les fichiers de l'ancienne version n'existent plus.
    const gone = isNew && path === `/assets/${mainFile}.js`;
    let file = join(DIST, wanted);
    const missing = gone || !existsSync(file) || statSync(file).isDirectory();
    if (missing && path !== '/') { res.writeHead(404).end(); return; }
    if (missing) file = join(DIST, 'index.html');
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    const raw = readFileSync(file);
    const text = isNew && /javascript|html/.test(type);
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }).end(text ? next(raw.toString('utf-8')) : raw);
  }
  async start() {
    await new Promise<void>((ok) => { this.server.listen(0, '127.0.0.1', ok); });
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/`;
  }
  cutNetwork() { this.cut = true; this.sockets.forEach((s) => s.destroy()); }
  stop() { this.cutNetwork(); this.server.close(); }
}

let site: Site;
test.beforeEach(async () => {
  site = new Site();
  await site.start();
});
test.afterEach(() => site.stop());

const appears = (page: Page) => expect(page.getByRole('button', { name: /créer un compte|commencer/i }).first()).toBeVisible({ timeout: 10_000 });
const version = (page: Page) => page.locator('meta[name="app-build-id"]').getAttribute('content');
const installed = async (page: Page) => {
  await page.goto(site.url);
  await appears(page);
  // Prête quand tout est gardé sur l'appareil et que le service worker a pris la main.
  await expect.poll(() => page.evaluate(async () => !!navigator.serviceWorker.controller
    && (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated')).toBe(true);
  await page.goto(site.url);
  await appears(page);
};

test('l’app déjà visitée s’ouvre sans réseau', async ({ page, context }) => {
  await installed(page);
  site.cutNetwork();
  await context.setOffline(true);
  const again = await context.newPage();
  await again.goto(site.url);
  await appears(again);
});

// Le défaut trouvé à la relecture du 22/12/2026 : écran vide, ou « Recharger » bloqué.
for (const pageDelay of [3300, 4000, 6000]) {
  test(`nouvelle version sur réseau lent (${pageDelay / 1000} s) : jamais d’écran vide, puis la nouvelle version arrive`, async ({ page, context }) => {
    await installed(page);
    await page.close();
    site.version = 2;
    site.pageDelay = pageDelay;
    const again = await context.newPage();
    await again.goto(site.url, { waitUntil: 'commit' });
    await appears(again);
    await again.reload({ waitUntil: 'commit', timeout: 15_000 });
    await appears(again);
    site.pageDelay = 0;
    await again.goto(site.url);
    await appears(again);
    expect(await version(again)).toBe('999');
  });
}
