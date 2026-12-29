import { describe, it, expect } from 'vitest';
import { compareVersions, latestVersion, isOutdated, displayVersion, usagePattern, featureLabel, programsLabel, demoHabits } from './adminHabits';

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
  it('donne le jour et l’heure les plus fréquents', () => {
    expect(usagePattern({ opens30d: 10, weekdays: { '2': 5, '4': 3 }, hours: { '18': 6, '7': 2 } })).toBe('surtout le mardi, vers 18 h');
  });
  it('ne conclut rien avec moins de 3 ouvertures', () => {
    expect(usagePattern({ opens30d: 2, weekdays: { '1': 2 }, hours: { '9': 2 } })).toBe('pas encore assez d’ouvertures');
  });
  it('résume les programmes avec le nombre de séances de chacun', () => {
    expect(programsLabel([{ name: '5/3/1', sessions: 9 }, { name: 'Full body', sessions: 2 }])).toBe('2 programmes : 5/3/1 ×9 · Full body ×2');
    expect(programsLabel([{ name: 'PPL', sessions: 4 }])).toBe('1 programme : PPL ×4');
    expect(programsLabel([])).toBe('aucun programme');
  });
  it('l’exemple fictif est toujours marqué comme tel', () => {
    const demo = demoHabits();
    expect(demo.length).toBeGreaterThan(1);
    expect(demo.every((h) => h.pseudo.includes('(exemple)'))).toBe(true);
  });
  it('écrit les fonctions en français', () => {
    expect(featureLabel('tab_view', 'stats')).toBe('Onglet Stats');
    expect(featureLabel('share_image', null)).toBe('Partage d’image');
    expect(featureLabel('copy_image', 'annee')).toBe('Copie d’image (Année)');
    expect(featureLabel('mode_change', 'simple')).toBe('Changement de mode simple');
  });
});
