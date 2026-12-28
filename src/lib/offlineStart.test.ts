import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';

// Joue le vrai fichier du service worker avec un réseau et un cache inventés.
type Handler = (event: unknown) => void;
const page = (body: string, status = 200) => ({ body, status, clone: () => ({ text: async () => body }) });
const handlers = (caches: unknown, fetcher: unknown, active: unknown = {}) => {
  const found: Record<string, Handler> = {};
  const self = { addEventListener: (name: string, h: Handler) => { found[name] = h; }, location: { origin: 'https://exemple.test' }, registration: { active } };
  new Function('self', 'caches', 'fetch', fs.readFileSync('public/offline-start.js', 'utf-8'))(self, caches, fetcher);
  return found;
};
const open = (fetcher: () => Promise<unknown>, saved: unknown = page('gardée'), url = 'https://exemple.test/', mode = 'navigate') => {
  const match = vi.fn(async () => saved);
  let answer: Promise<unknown> | undefined;
  const waitUntil = vi.fn((_work: Promise<unknown>) => {});
  handlers({ match }, fetcher).fetch({ request: { mode, url, method: 'GET' }, respondWith: (r: Promise<unknown>) => { answer = r; }, waitUntil });
  return { answer, match, waitUntil };
};
const body = async (answer: Promise<unknown> | undefined) => ((await answer) as { body: string }).body;
const never = () => new Promise<never>(() => {});

describe('ouverture de l’app sans réseau', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('avec du réseau, sert toujours la page en ligne, jamais celle du téléphone', async () => {
    const { answer, match } = open(async () => page('en ligne'));
    expect(await body(answer)).toBe('en ligne');
    expect(match).not.toHaveBeenCalled();
  });

  it('attend un réseau lent jusqu’à 3 secondes', async () => {
    const { answer } = open(() => new Promise((r) => setTimeout(() => r(page('en ligne')), 2900)));
    await vi.advanceTimersByTimeAsync(2900);
    expect(await body(answer)).toBe('en ligne');
  });

  it('sans réseau, ouvre la page gardée sur le téléphone', async () => {
    const { answer, match } = open(() => Promise.reject(new Error('hors ligne')));
    expect(await body(answer)).toBe('gardée');
    expect(match).toHaveBeenCalledWith('/app-shell.html', { ignoreSearch: true });
  });

  it('réseau muet : ouvre la page gardée après 3 secondes', async () => {
    const { answer } = open(never);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await body(answer)).toBe('gardée');
  });

  it('la version en place y reste 3 secondes après l’ouverture d’une page : remplacée pile à cet instant, la page restait blanche', async () => {
    const { answer, waitUntil } = open(never);
    const free = vi.fn();
    expect(waitUntil).toHaveBeenCalledTimes(1);
    void waitUntil.mock.calls[0][0].then(free);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await body(answer)).toBe('gardée');
    await vi.advanceTimersByTimeAsync(2900);
    expect(free).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(free).toHaveBeenCalled();
  });

  it('la demande trop lente est abandonnée quand la page gardée s’ouvre, jamais sans page gardée', async () => {
    const signals: AbortSignal[] = [];
    const slow = (_r?: unknown, init?: { signal: AbortSignal }) => { signals.push(init!.signal); return new Promise((r) => setTimeout(() => r(page('en ligne')), 6000)); };
    open(slow);
    const none = open(slow, null);
    await vi.advanceTimersByTimeAsync(3000);
    expect(signals.map((s) => s.aborted)).toEqual([true, false]);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await body(none.answer)).toBe('en ligne');
  });

  it('serveur en panne : ouvre la page gardée', async () => {
    expect(await body(open(async () => page('erreur', 503)).answer)).toBe('gardée');
    expect(await body(open(async () => page('erreur', 404)).answer)).toBe('gardée');
  });

  it('page qui se fige en plein chargement : ouvre la page gardée après 3 secondes', async () => {
    const { answer } = open(async () => ({ ...page('coupée'), clone: () => ({ text: never }) }));
    await vi.advanceTimersByTimeAsync(3000);
    expect(await body(answer)).toBe('gardée');
  });

  it('laisse voir une vérification demandée par l’hébergeur, sinon la nouvelle version ne viendrait jamais', async () => {
    for (const status of [401, 403, 429]) expect(await body(open(async () => page('vérification', status)).answer)).toBe('vérification');
  });

  it('un fichier de l’app gardé sur le téléphone est servi sans réseau, un autre vient du réseau', async () => {
    const js = 'https://exemple.test/assets/index-abc.js';
    expect(await body(open(never, page('gardé'), js, 'cors').answer)).toBe('gardé');
    expect(await body(open(async () => page('en ligne'), null, js, 'cors').answer)).toBe('en ligne');
  });

  it('sans page gardée, laisse le résultat du réseau', async () => {
    await expect(open(() => Promise.reject(new Error('hors ligne')), null).answer).rejects.toThrow('hors ligne');
    const { answer } = open(() => new Promise((r) => setTimeout(() => r(page('tardive')), 5000)), null);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await body(answer)).toBe('tardive');
  });

  it('ouvre aussi depuis une notification, et ne touche à aucune autre demande', async () => {
    expect(open(async () => page('en ligne'), null, 'https://exemple.test/?open=amis').answer).toBeDefined();
    expect(open(async () => page('x'), null, 'https://exemple.test/?swcheck=1', 'cors').answer).toBeUndefined();
    expect(open(async () => page('x'), null, 'https://exemple.test/autre').answer).toBeUndefined();
  });
});

describe('arrivée d’une nouvelle version', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  const fakeCaches = (start: Record<string, Record<string, string>>) => {
    const store = new Map(Object.entries(start).map(([name, files]) => [name, new Map(Object.entries(files))]));
    const cache = (files: Map<string, string>) => ({
      keys: async () => [...files.keys()].map((url) => ({ url })),
      match: async (r: { url: string }) => files.get(r.url),
      put: async (r: { url: string }, v: string) => { files.set(r.url, v); },
    });
    return {
      store,
      keys: async () => [...store.keys()],
      delete: async (name: string) => store.delete(name),
      open: async (name: string) => { if (!store.has(name)) store.set(name, new Map()); return cache(store.get(name)!); },
    };
  };
  const install = (caches: unknown, active: unknown = {}) => {
    let work: Promise<unknown> | undefined;
    handlers(caches, never, active).install({ waitUntil: (w: Promise<unknown>) => { work = w; } });
    return work;
  };
  const url = (path: string) => `https://exemple.test${path}`;

  it('garde les fichiers de la version précédente, et seulement ceux-là', async () => {
    const caches = fakeCaches({
      'workbox-precache-v2': { [url('/assets/v2.js')]: 'v2', [url('/app-shell.html')]: 'page' },
      'fichiers-version-precedente': { [url('/assets/v1.js')]: 'v1' },
    });
    const work = install(caches);
    await vi.advanceTimersByTimeAsync(5000);
    await work;
    expect([...caches.store.get('fichiers-version-precedente')!]).toEqual([[url('/assets/v2.js'), 'v2']]);
  });

  it('attend plus de 3 secondes avant de prendre la main, même si le téléphone est plein', async () => {
    let done = false;
    void install({ keys: async () => { throw new Error('plein'); } })!.then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(4900);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toBe(true);
  });

  it('première installation : n’attend rien', () => {
    expect(install(fakeCaches({}), null)).toBeUndefined();
  });
});

describe('protection contre le blocage sur une ancienne version', () => {
  const config = fs.readFileSync('vite.config.ts', 'utf-8');
  it('index.html reste hors de la mémoire du téléphone, et le réseau passe en premier', () => {
    expect(config).toContain('globIgnores: ["**/index.html"]');
    expect(config).toContain('navigateFallback: null');
    expect(config).toContain('importScripts: ["offline-start.js", "push-sw.js"]');
  });
  it('les polices ne retiennent pas l’affichage', () => {
    expect(fs.readFileSync('index.html', 'utf-8')).toMatch(/fonts\.googleapis\.com\/css2[^>]*media="print" onload="this\.media='all'"/);
  });
});
