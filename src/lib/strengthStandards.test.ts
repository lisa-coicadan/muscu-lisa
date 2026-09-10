import { describe, it, expect } from 'vitest';
import { getFranceRecord, getRecordMessage, getLevel, getLevelMessage, isForceFocusExercise, STANDARD_MOVEMENTS, FORCE_ELIGIBLE_MOVEMENTS } from './strengthStandards';

describe('getFranceRecord', () => {
  it('picks the smallest fitting "under" category', () => {
    const r = getFranceRecord('F', 55, 'Squat');
    expect(r?.categoryLabel).toBe('-57 kg');
    expect(r?.holder).toBe('Melodie Anthouard');
    // The actual number is the whole point of this feature — a transcription typo in the
    // hand-copied table would slip through if only the label/holder were ever checked.
    expect(r?.recordKg).toBe(150);
  });

  it('picks the exact boundary category (inclusive)', () => {
    const r = getFranceRecord('F', 47, 'Squat');
    expect(r?.categoryLabel).toBe('-47 kg');
    expect(r?.recordKg).toBe(115);
  });

  it('falls back to the open "over" category above every bound', () => {
    const r = getFranceRecord('F', 75, 'Tractions lestées');
    expect(r?.categoryLabel).toBe('+70 kg');
    expect(r?.recordKg).toBe(33.5);
  });

  it('returns null on a genuine gap in the source data', () => {
    // No French FA record listed above -83kg for men in the source sheet.
    expect(getFranceRecord('H', 90, 'Squat')).toBeNull();
  });

  it('returns null on the equivalent gap for women (no "over" row for Squat/Développé couché/Soulevé de terre)', () => {
    // Unlike Tractions/Dips lestés, the Force Athlétique movements have no open "+X kg"
    // category for women in the source sheet at all — this is the exact case the source's
    // own comment calls out, and it's the gender actually stored in her own data.
    expect(getFranceRecord('F', 70, 'Squat')).toBeNull();
    expect(getFranceRecord('F', 70, 'Développé couché')).toBeNull();
    expect(getFranceRecord('F', 70, 'Soulevé de terre')).toBeNull();
  });

  it('stays in the "under 70kg" category at exactly 70kg, only crossing into "over" just past it', () => {
    const at = getFranceRecord('F', 70, 'Tractions lestées');
    expect(at?.categoryLabel).toBe('-70 kg');
    const justAbove = getFranceRecord('F', 70.1, 'Tractions lestées');
    expect(justAbove?.categoryLabel).toBe('+70 kg');
  });

  it('reports the correct men\'s record for every Force Athlétique movement (not just Squat)', () => {
    expect(getFranceRecord('H', 70, 'Développé couché')?.recordKg).toBe(205);
    expect(getFranceRecord('H', 70, 'Développé couché')?.holder).toBe('Bastien Poyet');
    expect(getFranceRecord('H', 70, 'Soulevé de terre')?.recordKg).toBe(285);
  });

  it('reports the correct women\'s record for Développé couché and Soulevé de terre (not just Squat)', () => {
    expect(getFranceRecord('F', 55, 'Développé couché')?.recordKg).toBe(107.5);
    expect(getFranceRecord('F', 55, 'Soulevé de terre')?.recordKg).toBe(180);
  });

  it('reports the correct record for Dips lestés, both genders', () => {
    expect(getFranceRecord('F', 55, 'Dips lestés')?.recordKg).toBe(77.5);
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
    expect(getLevel('H', 'Squat', 1.6)).toBe('intermediaire');
    expect(getLevel('H', 'Squat', 2.2)).toBe('avance');
    expect(getLevel('H', 'Squat', 2.6)).toBe('elite');
    expect(getLevel('H', 'Squat', 0.5)).toBeNull();
  });

  it('treats a negative (assisted) ratio as "débutant" for women\'s tractions lestées', () => {
    expect(getLevel('F', 'Tractions lestées', -0.2)).toBe('debutant');
  });

  it('has no such no-floor exemption for men (assisted still falls below débutant)', () => {
    expect(getLevel('H', 'Tractions lestées', -0.2)).toBeNull();
  });

  it('classifies women\'s Squat/Développé couché/Soulevé de terre/Dips lestés — the rest of her own gender\'s table, not just Tractions', () => {
    // Her own bodyweight/gender combination (AppData.gender) is what actually gets
    // compared in the app — a transcription error anywhere in this table would otherwise
    // go completely unnoticed.
    expect(getLevel('F', 'Squat', 1.10)).toBe('intermediaire'); // exactly on the threshold
    expect(getLevel('F', 'Squat', 1.09)).toBe('novice'); // just under it
    expect(getLevel('F', 'Développé couché', 0.95)).toBe('avance');
    expect(getLevel('F', 'Soulevé de terre', 2.15)).toBe('elite');
    expect(getLevel('F', 'Dips lestés', 0)).toBe('debutant'); // 0 is the actual débutant floor here (no NO_FLOOR)
    expect(getLevel('F', 'Dips lestés', -0.1)).toBeNull(); // unlike Tractions, Dips has no no-floor exemption
  });

  it('reaches "débutant" right at the floor for a movement with a real (non-NO_FLOOR) threshold', () => {
    expect(getLevel('H', 'Squat', 1.0)).toBe('debutant');
    expect(getLevel('H', 'Squat', 0.99)).toBeNull();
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

  it('is true for Muscle up (force-eligible but not a France-record-tracked StandardMovement)', () => {
    expect(isForceFocusExercise({ name: 'Muscle up' })).toBe(true);
    expect(STANDARD_MOVEMENTS).not.toContain('Muscle up');
    expect(FORCE_ELIGIBLE_MOVEMENTS).toContain('Muscle up');
  });
});
