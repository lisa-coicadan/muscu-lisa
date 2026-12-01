import { describe, it, expect } from 'vitest';
import { clearMissed, getPlannedReps, isAllowedReps, markMissed } from './missedReps';

const base = { reps: 5, setNumber: 1 };

describe('série échouée — répétitions strictement inférieures au prévu', () => {
  it('refuse un nombre égal ou supérieur au prévu, accepte en dessous (0 compris)', () => {
    const set = { ...base, failed: true, targetReps: 5 };
    expect(isAllowedReps(set, 6)).toBe(false);
    expect(isAllowedReps(set, 5)).toBe(false);
    expect(isAllowedReps(set, 4)).toBe(true);
    expect(isAllowedReps(set, 0)).toBe(true);
    expect(isAllowedReps(set, -1)).toBe(false);
  });

  it('ne limite pas une série non échouée', () => {
    expect(isAllowedReps({ ...base, failed: false, targetReps: 5 }, 12)).toBe(true);
    expect(isAllowedReps(base, 12)).toBe(true);
  });

  it('retrouve le prévu d’un palier de test 1RM, bonus compris', () => {
    expect(getPlannedReps({ ...base, isTestMax: true, setNumber: 2 })).toBe(5);
    expect(getPlannedReps({ ...base, isTestMax: true, setNumber: 7 })).toBe(1);
    expect(getPlannedReps({ ...base, isTestMax: true, setNumber: 8 })).toBe(1);
  });

  it('ignore la limite quand le prévu est inconnu (ancien échec 5/3/1)', () => {
    expect(isAllowedReps({ ...base, failed: true }, 20)).toBe(true);
  });

  it('part d’une rep de moins en marquant l’échec, ou garde une saisie déjà inférieure', () => {
    expect(markMissed({ ...base, reps: 5 }, 5)).toEqual({ failed: true, targetReps: 5, reps: 4 });
    expect(markMissed({ ...base, reps: 8 }, 5)).toEqual({ failed: true, targetReps: 5, reps: 4 });
    expect(markMissed({ ...base, reps: 2 }, 5)).toEqual({ failed: true, targetReps: 5, reps: 2 });
    expect(markMissed({ ...base, reps: 1 }, 1)).toEqual({ failed: true, targetReps: 1, reps: 0 });
  });

  it('rend les répétitions prévues quand on retire l’échec', () => {
    expect(clearMissed({ ...base, reps: 2, failed: true, targetReps: 5 })).toEqual({ failed: false, targetReps: undefined, reps: 5 });
    expect(clearMissed({ ...base, reps: 7 })).toEqual({ failed: false });
  });
});
