import { describe, it, expect } from 'vitest';
import { compareVersions, latestVersion, isOutdated, displayVersion, featureLabel } from './adminHabits';

describe('versions', () => {
  it('compare nombre par nombre, pas en texte', () => {
    expect(compareVersions('1.130', '1.99')).toBeGreaterThan(0);
    expect(compareVersions('2.5', '2.5.0')).toBe(0);
    expect(compareVersions('2.1.4', '2.1.10')).toBeLessThan(0);
  });
  it('trouve la plus récente en ignorant les inconnues', () => {
    expect(latestVersion(['1.99', null, '1.130', undefined, '1.12'])).toBe('1.130');
    expect(latestVersion([null])).toBeNull();
  });
  it('signale un retard, y compris une version inconnue', () => {
    expect(isOutdated('1.99', '1.130')).toBe(true);
    expect(isOutdated('1.130', '1.130')).toBe(false);
    expect(isOutdated(null, '1.130')).toBe(true);
    expect(isOutdated('1.1', null)).toBe(false);
  });
  it('convention 2.N (dev) et 2.P.N (production) : seul N compte, l’ancien 2.N.0 se lit 2.N', () => {
    expect(latestVersion(['2.51.0', '2.3.55', '2.2.52'])).toBe('2.3.55');
    expect(latestVersion(['2.55.0', '2.3.55'])).toBe('2.3.55');
    expect(isOutdated('2.2.52', '2.3.55')).toBe(true);
    expect(isOutdated('2.55.0', '2.3.55')).toBe(false); // même version, notée à l’ancienne
    expect(isOutdated('2.4.60', '2.3.55')).toBe(false);
    expect(isOutdated('2.56', '2.57')).toBe(true);
    expect(displayVersion('2.55.0')).toBe('2.55');
    expect(displayVersion('2.3.55')).toBe('2.3.55');
    expect(displayVersion('2.56')).toBe('2.56');
    expect(displayVersion(null)).toBe('');
  });
});

describe('habitudes', () => {
  it('écrit les fonctions en français', () => {
    expect(featureLabel('tab_view', 'stats')).toBe('Onglet Stats');
    expect(featureLabel('share_image', null)).toBe('Partage d’image');
    expect(featureLabel('copy_image', 'annee')).toBe('Copie d’image (Année)');
    expect(featureLabel('mode_change', 'simple')).toBe('Changement de mode simple');
  });
});
