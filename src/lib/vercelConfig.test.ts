import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

const config = JSON.parse(fs.readFileSync('vercel.json', 'utf-8'));
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf-8'));

describe('réglages de mise en ligne (vercel.json)', () => {
  // Sans ça, un téléphone peut rester bloqué sur une ancienne version de l'app.
  it('interdit la mise en cache des quatre fichiers qui annoncent une nouvelle version', () => {
    ['/', '/index.html', '/sw.js', '/manifest.webmanifest'].forEach(source => {
      const rule = config.headers.find((h: { source: string }) => h.source === source);
      expect(rule?.headers, source).toEqual([{ key: 'Cache-Control', value: 'no-cache' }]);
    });
  });

  it('renvoie les adresses inconnues vers l\'app, mais pas un fichier manquant', () => {
    const { source, destination } = config.rewrites.at(-1);
    const matches = (path: string) => new RegExp(`^${source}$`).test(path);
    expect(destination).toBe('/index.html');
    expect(matches('/nimporte-quoi')).toBe(true);
    expect(matches('/assets/index-abc.js')).toBe(false);
  });

  it('lien d’invitation : la page n’est jamais gardée en cache, et l’app installée depuis ce lien garde le code', () => {
    expect(config.rewrites[0]).toEqual({ source: '/invitation/:code/app.webmanifest', destination: '/invitation.webmanifest' });
    expect(config.headers.find((h: { source: string }) => h.source === '/invitation/(.*)')?.headers).toEqual([{ key: 'Cache-Control', value: 'no-cache' }]);
  });

  it('installe exactement les versions verrouillées, avec Node 24', () => {
    expect(config.installCommand).toBe('npm ci');
    expect(pkg.engines.node).toBe('24.x');
    ['bun.lock', 'bun.lockb'].forEach(file => expect(fs.existsSync(file), file).toBe(false));
    expect(fs.readFileSync('package-lock.json', 'utf-8')).not.toMatch(/lovable|pkg\.dev/);
  });
});
