import { describe, expect, it } from 'vitest';
import { advancedSections } from './settingsSections';

const keys = (simple: boolean) => advancedSections(simple).flatMap(([, rows]) => rows.map(([k]) => k));

describe('advancedSections', () => {
  it('mode Complet : profil, objectifs, mode, RPE, Force (le deload est dans Programme, la sauvegarde est avec le compte)', () => {
    expect(keys(false)).toEqual(['profile', 'goals', 'mode', 'rpe', 'force']);
  });
  it('mode Simple : sans Force', () => {
    expect(keys(true)).toEqual(['profile', 'goals', 'mode', 'rpe']);
  });
  it('« Trier mes anciennes séances » seulement s’il y a quelque chose à trier, aussi en mode Simple', () => {
    const labels = (simple: boolean) => advancedSections(simple, true).flatMap(([, rows]) => rows.map(([k]) => k));
    expect(labels(false)).toEqual(['profile', 'goals', 'mode', 'rpe', 'force', 'machines']);
    expect(labels(true)).toEqual(['profile', 'goals', 'mode', 'rpe', 'machines']);
  });
});
