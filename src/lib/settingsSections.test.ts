import { describe, expect, it } from 'vitest';
import { advancedSections } from './settingsSections';

const keys = (simple: boolean) => advancedSections(simple).flatMap(([, rows]) => rows.map(([k]) => k));

describe('advancedSections', () => {
  it('mode Complet : profil, objectifs, mode, RPE, Force, deload, sauvegarde', () => {
    expect(keys(false)).toEqual(['profile', 'goals', 'mode', 'rpe', 'force', 'deload', 'backup']);
  });
  it('mode Simple : sans Force ni deload', () => {
    expect(keys(true)).toEqual(['profile', 'goals', 'mode', 'rpe', 'backup']);
  });
});
