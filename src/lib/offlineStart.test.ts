import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';

// Joue le vrai fichier du service worker avec un réseau et un cache inventés.
type Handler = (event: unknown) => void;
const page = (body: string, status = 200) => ({ body, status });
const open = (fetcher: () => Promise<unknown>, saved: unknown = page('gardée'), url = 'https://exemple.test/', mode = 'navigate') => {
  let handler: Handler = () => {};
  const self = { addEventListener: (_: string, h: Handler) => { handler = h; } };
  const match = vi.fn(async () => saved);
  new Function('self', 'caches', 'fetch', fs.readFileSync('public/offline-start.js', 'utf-8'))(self, { match }, fetcher);
  let answer: Promise<unknown> | undefined;
  handler({ request: { mode, url }, respondWith: (r: Promise<unknown>) => { answer = r; } });
  return { answer, match };
};
const never = () => new Promise<never>(() => {});

describe('ouverture de l’app sans réseau', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('avec du réseau, sert toujours la page en ligne, jamais celle du téléphone', async () => {
    const { answer, match } = open(async () => page('en ligne'));
    expect(await answer).toEqual(page('en ligne'));
    expect(match).not.toHaveBeenCalled();
  });

  it('attend un réseau lent jusqu’à 3 secondes', async () => {
    const { answer } = open(() => new Promise((r) => setTimeout(() => r(page('en ligne')), 2900)));
    await vi.advanceTimersByTimeAsync(2900);
    expect(await answer).toEqual(page('en ligne'));
  });

  it('sans réseau, ouvre la page gardée sur le téléphone', async () => {
    const { answer, match } = open(() => Promise.reject(new Error('hors ligne')));
    expect(await answer).toEqual(page('gardée'));
    expect(match).toHaveBeenCalledWith('/app-shell.html', { ignoreSearch: true });
  });

  it('réseau muet : ouvre la page gardée après 3 secondes', async () => {
    const { answer } = open(never);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await answer).toEqual(page('gardée'));
  });

  it('serveur en panne : ouvre la page gardée', async () => {
    expect(await open(async () => page('erreur', 503)).answer).toEqual(page('gardée'));
  });

  it('sans page gardée, laisse le résultat du réseau', async () => {
    await expect(open(() => Promise.reject(new Error('hors ligne')), null).answer).rejects.toThrow('hors ligne');
    const { answer } = open(() => new Promise((r) => setTimeout(() => r(page('tardive')), 5000)), null);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await answer).toEqual(page('tardive'));
  });

  it('ouvre aussi depuis une notification, et ne touche à aucune autre demande', async () => {
    expect(open(async () => page('en ligne'), null, 'https://exemple.test/?open=amis').answer).toBeDefined();
    expect(open(async () => page('x'), null, 'https://exemple.test/?swcheck=1', 'cors').answer).toBeUndefined();
    expect(open(async () => page('x'), null, 'https://exemple.test/autre').answer).toBeUndefined();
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
