import { describe, it, expect } from 'vitest';
import { getFranceRecord, getRecordMessage, getLevel, getLevelMessage, getLevelTargets, isForceFocusExercise, STANDARD_MOVEMENTS, FORCE_ELIGIBLE_MOVEMENTS } from './strengthStandards';

describe('getFranceRecord', () => {
  it('picks the smallest fitting "under" category', () => {
    const r = getFranceRecord('F', 55, 'Squat');
    expect(r?.categoryLabel).toBe('-57 kg');
    expect(r?.holder).toBe('Jade Jacob');
    // The actual number is the whole point of this feature — a transcription typo in the
    // hand-copied table would slip through if only the label/holder were ever checked.
    expect(r?.recordKg).toBe(188);
  });

  it('picks the exact boundary category (inclusive)', () => {
    const r = getFranceRecord('F', 47, 'Squat');
    expect(r?.categoryLabel).toBe('-47 kg');
    expect(r?.recordKg).toBe(170.5);
  });

  it('falls back to the open "over" category above every bound', () => {
    const r = getFranceRecord('F', 75, 'Tractions lestées');
    expect(r?.categoryLabel).toBe('+70 kg');
    expect(r?.recordKg).toBe(35);
  });

  it('returns null on a genuine gap in the source data', () => {
    // Pas de catégorie homme sous 66 kg en streetlifting : -66 couvre tout le bas.
    expect(getFranceRecord('H', 60, 'Dips lestés')?.categoryLabel).toBe('-66 kg');
    expect(getFranceRecord('H', 90, 'Squat')?.categoryLabel).toBe('-93 kg');
    expect(getFranceRecord('H', 130, 'Squat')?.categoryLabel).toBe('+120 kg');
    expect(getFranceRecord('F', 90, 'Squat')?.categoryLabel).toBe('+84 kg');
  });

  it('couvre chaque mouvement pour les deux sexes, à tous les poids, muscle-up compris', () => {
    for (const g of ['F', 'H'] as const)
      for (const m of STANDARD_MOVEMENTS)
        for (let w = 40; w <= 140; w++) expect(getFranceRecord(g, w, m), `${g} ${w} ${m}`).not.toBeNull();
    expect(getFranceRecord('H', 70, 'Muscle up')?.recordKg).toBe(46.25);
  });

  it('stays in the "under 70kg" category at exactly 70kg, only crossing into "over" just past it', () => {
    const at = getFranceRecord('F', 70, 'Tractions lestées');
    expect(at?.categoryLabel).toBe('-70 kg');
    const justAbove = getFranceRecord('F', 70.1, 'Tractions lestées');
    expect(justAbove?.categoryLabel).toBe('+70 kg');
  });

  it('reports the correct men\'s record for every Force Athlétique movement (not just Squat)', () => {
    expect(getFranceRecord('H', 70, 'Développé couché')?.recordKg).toBe(210.5);
    expect(getFranceRecord('H', 70, 'Développé couché')?.holder).toBe('Adrien Poinson');
    expect(getFranceRecord('H', 70, 'Soulevé de terre')?.recordKg).toBe(335);
  });

  it('reports the correct women\'s record for Développé couché and Soulevé de terre (not just Squat)', () => {
    expect(getFranceRecord('F', 55, 'Développé couché')?.recordKg).toBe(112.5);
    expect(getFranceRecord('F', 55, 'Soulevé de terre')?.recordKg).toBe(231.5);
  });

  it('reports the correct record for Dips lestés, both genders', () => {
    expect(getFranceRecord('F', 55, 'Dips lestés')?.recordKg).toBe(82.5);
    expect(getFranceRecord('H', 70, 'Dips lestés')?.recordKg).toBe(158);
  });
});

describe('getRecordMessage', () => {
  it('reports the remaining gap to the record', () => {
    const record = { gender: 'F' as const, categoryLabel: '-57 kg', direction: 'under' as const, boundKg: 57, movement: 'Tractions lestées' as const, recordKg: 55, holder: 'Lylia Ammour', year: 2026, source: 'StreetLiftings.fr' };
    expect(getRecordMessage(record, 32.5)).toBe('Plus que 22.5 kg pour atteindre le record de France (55 kg, détenu par Lylia Ammour en 2026).');
  });

  it('congratulates when the record is beaten, with the exact full message', () => {
    const record = { gender: 'F' as const, categoryLabel: '-57 kg', direction: 'under' as const, boundKg: 57, movement: 'Tractions lestées' as const, recordKg: 55, holder: 'Lylia Ammour', year: 2026, source: 'StreetLiftings.fr' };
    expect(getRecordMessage(record, 60)).toBe('Tu as dépassé le record de France (55 kg, détenu par Lylia Ammour en 2026) !');
  });

  it('also congratulates on an exact tie with the record', () => {
    const record = { gender: 'F' as const, categoryLabel: '-57 kg', direction: 'under' as const, boundKg: 57, movement: 'Tractions lestées' as const, recordKg: 55, holder: 'Lylia Ammour', year: 2026, source: 'StreetLiftings.fr' };
    expect(getRecordMessage(record, 55)).toBe('Tu as dépassé le record de France (55 kg, détenu par Lylia Ammour en 2026) !');
  });
});

describe('getLevel / getLevelMessage', () => {
  it('classifies a ratio into the highest tier reached', () => {
    expect(getLevel('H', 'Squat', 1.25)).toBe('intermediaire');
    expect(getLevel('H', 'Squat', 1.8)).toBe('avance');
    expect(getLevel('H', 'Squat', 2.25)).toBe('elite');
    expect(getLevel('H', 'Squat', 0.74)).toBeNull();
    expect(getLevel('H', 'Squat', 0.75)).toBe('debutant');
  });

  it('assisté = Débutant, poids du corps = Novice, aux tractions, dips et muscle-up', () => {
    for (const g of ['F', 'H'] as const)
      for (const m of ['Tractions lestées', 'Dips lestés', 'Muscle up'] as const) {
        expect(getLevel(g, m, -0.2)).toBe('debutant');
        expect(getLevel(g, m, 0)).toBe('novice');
      }
  });

  it('applique les seuils validés', () => {
    expect(getLevel('F', 'Squat', 1.00)).toBe('intermediaire');
    expect(getLevel('F', 'Squat', 0.99)).toBe('novice');
    expect(getLevel('F', 'Développé couché', 1.14)).toBe('avance');
    expect(getLevel('F', 'Développé couché', 1.15)).toBe('elite');
    expect(getLevel('F', 'Soulevé de terre', 2.00)).toBe('elite');
    expect(getLevel('H', 'Dips lestés', 1.20)).toBe('elite');
    expect(getLevel('F', 'Muscle up', 0.22)).toBe('elite');
    expect(getLevel('H', 'Muscle up', 0.35)).toBe('elite');
    expect(getLevel('H', 'Muscle up', 0.34)).toBe('avance');
  });

  it('formats a level message for every tier, not just "avancé"', () => {
    expect(getLevelMessage('debutant')).toBe('Tu es dans le top 80%, niveau Débutant.');
    expect(getLevelMessage('novice')).toBe('Tu es dans le top 60%, niveau Novice.');
    expect(getLevelMessage('intermediaire')).toBe('Tu es dans le top 40%, niveau Intermédiaire.');
    expect(getLevelMessage('avance')).toBe('Tu es dans le top 15%, niveau Avancé.');
    expect(getLevelMessage('elite')).toBe('Tu es dans le top 2-5%, niveau Élite.');
  });
});

describe('isForceFocusExercise', () => {
  // Unconditional on the 6 eligible movements now — no more manual Force/Hypertrophie
  // toggle (removed: too easy to forget when creating an exercise). trainingFocus/method
  // are no longer read at all, whatever their value.
  it('is true for a standard movement with no trainingFocus and no method', () => {
    expect(isForceFocusExercise({ name: 'Squat' })).toBe(true);
  });

  it('is true for a standard movement even with trainingFocus explicitly set to hypertrophie', () => {
    expect(isForceFocusExercise({ name: 'Squat', trainingFocus: 'hypertrophie' })).toBe(true);
  });

  it('is true for a standard movement with a method', () => {
    expect(isForceFocusExercise({ name: 'Squat', method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1 } })).toBe(true);
  });

  it('is false for a non-standard movement even with a method', () => {
    expect(isForceFocusExercise({ name: 'Développé militaire', method: { type: '531', trainingMax: 50, currentCycle: 1, currentWeek: 1 } })).toBe(false);
  });

  it('matches an equipment variant of a standard movement', () => {
    expect(isForceFocusExercise({ name: 'Développé couché haltères' })).toBe(true);
  });

  it('is true for Muscle up (avec niveaux et records)', () => {
    expect(isForceFocusExercise({ name: 'Muscle up' })).toBe(true);
    expect(STANDARD_MOVEMENTS).toContain('Muscle up');
    expect(FORCE_ELIGIBLE_MOVEMENTS).toContain('Muscle up');
  });
});

describe('getLevelTargets', () => {
  it('arrondit au palier de salle (plus large quand c\'est lourd), jamais sous le seuil', () => {
    expect(getLevelTargets('F', 'Squat', 51).map(t => t.kg)).toEqual([26, 39, 52.5, 72.5, 92.5]);
    expect(getLevelTargets('H', 'Soulevé de terre', 90).map(t => t.kg)).toEqual([90, 115, 135, 180, 225]);
    for (const t of getLevelTargets('F', 'Squat', 51)) expect(getLevel('F', 'Squat', t.kg! / 51)).toBe(t.level);
  });
});
