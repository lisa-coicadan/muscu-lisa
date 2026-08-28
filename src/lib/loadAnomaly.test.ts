import { describe, it, expect } from 'vitest';
import { detectLowLoad } from './loadAnomaly';

const set = (weight: number, reps: number, overrides: Partial<{ completed: boolean; failed: boolean; isWarmup: boolean; equipment: 'barre' | 'machine'; unilateral: boolean }> = {}) => ({
  exerciseId: 'e1',
  exerciseName: 'Développé couché',
  setNumber: 1,
  reps,
  weight,
  completed: true,
  ...overrides,
});

const session = (date: string, weight: number, reps: number, overrides: Parameters<typeof set>[2] = {}) => ({
  date,
  isDeload: false,
  sets: [set(weight, reps, overrides)],
});

const noBodyWeight = () => undefined;
const variantName = 'Développé couché';

describe('detectLowLoad', () => {
  it('ne détecte rien sans historique du tout', () => {
    const result = detectLowLoad({
      candidateE1rm: 50,
      variantName,
      isCurrentSessionDeload: false,
      pastSessions: [],
      bodyWeightAt: noBodyWeight,
    });
    expect(result.isLow).toBe(false);
  });

  it('détecte une baisse nette même avec une seule séance de baseline', () => {
    const result = detectLowLoad({
      candidateE1rm: 80, // baseline 100kg x 5 -> e1RM ~116.7, 80 est ~31% en dessous
      variantName,
      isCurrentSessionDeload: false,
      pastSessions: [session('2026-08-01', 100, 5)],
      bodyWeightAt: noBodyWeight,
    });
    expect(result.isLow).toBe(true);
    expect(result.dropPercent).toBeGreaterThan(0);
  });

  it('ne déclenche pas sous le seuil (petite baisse normale)', () => {
    const result = detectLowLoad({
      candidateE1rm: 115, // à peine sous la baseline ~116.7
      variantName,
      isCurrentSessionDeload: false,
      pastSessions: [session('2026-08-01', 100, 5)],
      bodyWeightAt: noBodyWeight,
    });
    expect(result.isLow).toBe(false);
  });

  it('ignore la séance en cours si elle est en deload', () => {
    const result = detectLowLoad({
      candidateE1rm: 50,
      variantName,
      isCurrentSessionDeload: true,
      pastSessions: [session('2026-08-01', 100, 5)],
      bodyWeightAt: noBodyWeight,
    });
    expect(result.isLow).toBe(false);
  });

  it('ignore une séance de baseline elle-même en deload', () => {
    const result = detectLowLoad({
      candidateE1rm: 50,
      variantName,
      isCurrentSessionDeload: false,
      pastSessions: [{ ...session('2026-08-01', 100, 5), isDeload: true }],
      bodyWeightAt: noBodyWeight,
    });
    expect(result.isLow).toBe(false);
  });

  it('ignore les séances sur une autre variante d\'équipement', () => {
    const result = detectLowLoad({
      candidateE1rm: 50,
      variantName,
      isCurrentSessionDeload: false,
      pastSessions: [session('2026-08-01', 100, 5, { equipment: 'machine' })],
      bodyWeightAt: noBodyWeight,
    });
    // Aucune séance ne correspond à la variante "Développé couché" (barre/sans précision)
    // puisque la seule dispo est taguée "machine" -> pas assez d'historique qualifiant.
    expect(result.isLow).toBe(false);
  });

  it('ignore les sets warmup/failed/non complétés dans le calcul de la baseline', () => {
    const result = detectLowLoad({
      candidateE1rm: 50,
      variantName,
      isCurrentSessionDeload: false,
      pastSessions: [{
        date: '2026-08-01',
        isDeload: false,
        sets: [
          set(200, 5, { isWarmup: true }),
          set(180, 5, { failed: true }),
          set(150, 5, { completed: false }),
          set(90, 5),
        ],
      }],
      bodyWeightAt: noBodyWeight,
    });
    // Seul le set à 90kg x5 compte -> e1RM ~105, 50 est largement en dessous.
    expect(result.isLow).toBe(true);
    expect(result.baselineE1rm).toBeLessThan(120);
  });

  it('utilise le max (pas la moyenne) des séances de baseline', () => {
    const result = detectLowLoad({
      candidateE1rm: 95,
      variantName,
      isCurrentSessionDeload: false,
      pastSessions: [
        session('2026-08-01', 60, 5),
        session('2026-08-08', 100, 5),
      ],
      bodyWeightAt: noBodyWeight,
    });
    // Si la baseline était la moyenne (~85kg -> e1RM ~99), 95 ne serait pas assez bas.
    // Avec le max (100kg -> e1RM ~116.7), 95 est ~18.6% en dessous -> détecté.
    expect(result.isLow).toBe(true);
  });
});
