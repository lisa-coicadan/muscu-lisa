import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import { appIdentity, applyIdentityToHtml, channelFromVercel, currentChannel, robotsTxt } from './appChannel';
import { buildBackupFile } from './backupFile';
import { DEFAULT_APP_DATA } from './types';

const html = fs.readFileSync('index.html', 'utf-8');

afterEach(() => vi.unstubAllEnvs());

describe('version de tout le monde et version d\'essai', () => {
  it('n\'est en version d\'essai que sur une mise en ligne Vercel hors production', () => {
    expect(channelFromVercel('preview')).toBe('dev');
    ['production', 'development', undefined].forEach(env => expect(channelFromVercel(env)).toBe('prod'));
  });

  it('donne un nom et des icônes distincts, tous présents dans public/', () => {
    expect(appIdentity('prod').name).toBe('Muscu Lisa');
    expect(appIdentity('dev').name).toBe('Muscu DEV');
    (['prod', 'dev'] as const).forEach(channel => {
      const { icon192, icon512, appleTouchIcon } = appIdentity(channel);
      [icon192, icon512, appleTouchIcon].forEach(file => expect(fs.existsSync(`public${file}`), file).toBe(true));
    });
    expect(fs.readFileSync('public/dev/pwa-192x192.png').equals(fs.readFileSync('public/pwa-192x192.png'))).toBe(false);
  });

  it('écrit le bon nom et la bonne icône dans la page', () => {
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="Muscu Lisa" />');
    expect(applyIdentityToHtml(html, 'prod')).toBe(html);
    const dev = applyIdentityToHtml(html, 'dev');
    expect(dev).toContain('content="Muscu DEV"');
    expect(dev).toContain('href="/dev/apple-touch-icon.png"');
    expect(dev).toContain('<title>Muscu DEV</title>');
  });

  it('demande aux moteurs de recherche d\'ignorer la version d\'essai, pas celle de tout le monde', () => {
    expect(applyIdentityToHtml(html, 'dev')).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(applyIdentityToHtml(html, 'prod')).not.toMatch(/noindex/i);
    expect(robotsTxt('dev')).toBe('User-agent: *\nDisallow: /\n');
    expect(robotsTxt('prod')).toBeNull();
    expect(fs.readFileSync('public/robots.txt', 'utf-8')).not.toMatch(/Disallow:\s*\/\s*$/m);
  });

  it('pointe l\'aperçu de lien vers la nouvelle adresse', () => {
    expect(html).toContain('https://muscu-lisa.fr/og-image.png');
    expect(html).not.toContain('lovable');
  });

  it('marque l\'export de la version d\'essai, pour ne pas confondre les fichiers', () => {
    const now = new Date('2026-11-30T10:00:00Z');
    expect(buildBackupFile(DEFAULT_APP_DATA, now).name).toBe('fittrack-backup-2026-11-30.json');
    vi.stubEnv('VITE_APP_CHANNEL', 'dev');
    expect(currentChannel()).toBe('dev');
    expect(buildBackupFile(DEFAULT_APP_DATA, now).name).toBe('fittrack-backup-DEV-2026-11-30.json');
  });
});
