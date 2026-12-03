import { describe, it, expect } from 'vitest';
import {
  MIGRATION_NOTICE_ENABLED, canShowInstallHelp, hasRecentDraft, shouldAdviseHomeScreen, shouldAnnounceMove,
} from './migration';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1';
const move = (over: Partial<Parameters<typeof shouldAnnounceMove>[0]>) =>
  shouldAnnounceMove({ enabled: true, hostname: 'musculisa.lovable.app', search: '', dev: false, ...over });
const advise = (over: Partial<Parameters<typeof shouldAdviseHomeScreen>[0]>) =>
  shouldAdviseHomeScreen({ hostname: 'muscu-lisa.fr', search: '', dev: false, userAgent: IPHONE, standalone: false, ...over });

describe('annonce du changement d\'adresse', () => {
  // À modifier seulement quand elle dit « on valide la migration ».
  it('est éteinte pour l\'instant', () => {
    expect(MIGRATION_NOTICE_ENABLED).toBe(false);
    expect(move({ enabled: MIGRATION_NOTICE_ENABLED })).toBe(false);
  });

  it('allumée, ne s\'affiche que sur l\'ancienne adresse', () => {
    expect(move({})).toBe(true);
    ['muscu-lisa.fr', 'dev.muscu-lisa.fr', 'localhost', 'lovable.app.exemple.com', 'fauxlovable.app']
      .forEach(hostname => expect(move({ hostname })).toBe(false));
  });

  it('se prévisualise sur le serveur de développement seulement', () => {
    const preview = { enabled: false, hostname: '192.168.1.20', search: '?apercu-migration' };
    expect(move({ ...preview, dev: true })).toBe(true);
    expect(move({ ...preview, dev: false })).toBe(false);
    expect(move({ ...preview, hostname: 'musculisa.lovable.app', dev: false })).toBe(false);
  });
});

describe('conseil d\'installation sur la nouvelle adresse', () => {
  it('apparaît dans Safari sur iPhone, pas dans l\'app installée', () => {
    expect(advise({})).toBe(true);
    expect(advise({ hostname: 'www.muscu-lisa.fr' })).toBe(true);
    expect(advise({ standalone: true })).toBe(false);
    expect(advise({ userAgent: 'Mozilla/5.0 (Macintosh) Safari/605.1' })).toBe(false);
    expect(advise({ hostname: 'musculisa.lovable.app' })).toBe(false);
  });

  it('se prévisualise sur le serveur de développement seulement', () => {
    const preview = { hostname: 'localhost', search: '?apercu-installation', userAgent: 'x' };
    expect(advise({ ...preview, dev: true })).toBe(true);
    expect(advise({ ...preview, dev: false })).toBe(false);
  });
});

describe('« Comment installer l\'app » dans Réglages', () => {
  const help = (over: Partial<Parameters<typeof canShowInstallHelp>[0]> = {}) =>
    canShowInstallHelp({ search: '', dev: false, userAgent: IPHONE, standalone: false, ...over });

  it('est proposé sur iPhone tant que l\'app n\'est pas installée, quelle que soit l\'adresse', () => {
    expect(help()).toBe(true);
    expect(help({ standalone: true })).toBe(false);
    expect(help({ userAgent: 'Mozilla/5.0 (Macintosh) Safari/605.1' })).toBe(false);
  });

  it('se prévisualise sur le serveur de développement seulement', () => {
    expect(help({ userAgent: 'x', search: '?apercu-installation', dev: true })).toBe(true);
    expect(help({ userAgent: 'x', search: '?apercu-installation', dev: false })).toBe(false);
  });
});

describe('séance interrompue', () => {
  const now = Date.parse('2026-11-30T18:00:00Z');
  it('compte comme en cours pendant six heures', () => {
    expect(hasRecentDraft({ startTime: now - 60 * 60 * 1000 }, now)).toBe(true);
    expect(hasRecentDraft({ startTime: now - 7 * 60 * 60 * 1000 }, now)).toBe(false);
    expect(hasRecentDraft(undefined, now)).toBe(false);
  });
});
