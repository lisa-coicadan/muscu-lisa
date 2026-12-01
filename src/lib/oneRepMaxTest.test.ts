import { describe, it, expect } from 'vitest';
import { generateRampPlan, generateAssistedRampPlan, generateBonusStage, generateFallbackStage, generateHeavierStage, getOuvertureGuidance, getFailureGuidance, FALLBACK_SET_NUMBER, RAMP_STAGES } from './oneRepMaxTest';

describe('generateFallbackStage — tentative allégée après un échec', () => {
  it('propose environ 4 % de moins, au palier de la salle, pour une répétition', () => {
    expect(generateFallbackStage(100)).toMatchObject({ weight: 95, reps: 1, label: 'Tentative allégée' });
    expect(generateFallbackStage(87.5).weight).toBe(85);
    expect(generateFallbackStage(105).weight).toBe(100);
  });

  it('reste toujours strictement sous la charge ratée', () => {
    for (let w = 0.5; w <= 250; w += 0.5) expect(generateFallbackStage(w).weight, `${w} kg`).toBeLessThan(w);
  });

  it('ne repropose jamais une charge déjà réussie : 90 réussi, 95 raté → 92,5', () => {
    expect(generateFallbackStage(95, 90)?.weight).toBe(92.5);
    expect(generateFallbackStage(95, 88)?.weight).toBe(90);
    expect(generateFallbackStage(105, 100)?.weight).toBe(102.5); // aussi au-delà de 100 kg
    expect(generateFallbackStage(100, 80)?.weight).toBe(95); // le calcul à 4 % suffit
  });

  it('ne propose rien quand aucune charge ne tient entre la réussite et l’échec', () => {
    expect(generateFallbackStage(90, 87.5)).toBeNull();
    expect(generateFallbackStage(102.5, 100)).toBeNull();
    expect(generateFallbackStage(80, 80)).toBeNull();
  });

  it('reste strictement entre la meilleure réussite et l’échec, quelles que soient les charges', () => {
    for (let failed = 5; failed <= 200; failed += 2.5) {
      for (let best = 0; best < failed; best += 2.5) {
        const plan = generateFallbackStage(failed, best);
        if (!plan) continue;
        expect(plan.weight, `${best} réussi, ${failed} raté`).toBeGreaterThan(best);
        expect(plan.weight).toBeLessThan(failed);
      }
    }
  });

  it('dit de ranger les barres quand il n’y a rien entre les deux', () => {
    expect(getFailureGuidance(false, true, '90 kg')).toBe("Bravo, 90 kg réussis aujourd'hui ! Arrête-toi là et range les barres. 💪");
    expect(getFailureGuidance(true, false, '92.5 kg')).toMatch(/^Bravo, 92.5 kg/);
  });

  it('ajoute de l’assistance au poids du corps ou en assisté', () => {
    expect(generateFallbackStage(0).weight).toBe(-2.5);
    expect(generateFallbackStage(-10).weight).toBe(-12.5);
  });

  it('ne se confond ni avec un palier ni avec la tentative bonus', () => {
    expect(FALLBACK_SET_NUMBER).toBe(RAMP_STAGES.length + 2);
  });

  it('dit de s’arrêter quand la tentative allégée est ratée à son tour', () => {
    expect(getFailureGuidance(true)).toMatch(/arrête-toi là/);
    expect(getFailureGuidance(true)).not.toMatch(/baisser/);
  });
});

describe('generateRampPlan', () => {
  it('produces one stage per RAMP_STAGES entry, in order', () => {
    const plan = generateRampPlan(100);
    expect(plan.map(p => p.key)).toEqual(RAMP_STAGES.map(s => s.key));
  });

  it('scales weights from the target 1RM using each stage percentage, rounded smart', () => {
    const plan = generateRampPlan(100);
    expect(plan.find(p => p.key === 'ouverture')?.weight).toBe(90);
    expect(plan.find(p => p.key === 'pr')?.weight).toBe(100);
    expect(plan.find(p => p.key === 'mobilisation')?.weight).toBe(35);
  });

  it('carries the reps from the coach protocol unchanged', () => {
    const plan = generateRampPlan(100);
    expect(plan.find(p => p.key === 'pr')?.reps).toBe(1);
    expect(plan.find(p => p.key === 'mobilisation')?.reps).toBe(9);
  });

  it('returns an empty plan for a non-positive target', () => {
    expect(generateRampPlan(0)).toEqual([]);
    expect(generateRampPlan(-10)).toEqual([]);
  });
});

describe('generateHeavierStage — tentative plus lourde après une réussite', () => {
  it('propose environ 2 % de plus, au palier de la salle, pour une répétition', () => {
    expect(generateHeavierStage(87.5)).toMatchObject({ weight: 90, reps: 1 });
    expect(generateHeavierStage(100).weight).toBe(105);
    expect(generateHeavierStage(60).weight).toBe(62.5);
  });

  it('est toujours strictement au-dessus de la charge réussie', () => {
    for (let w = -30; w <= 250; w += 0.5) expect(generateHeavierStage(w).weight, `${w} kg`).toBeGreaterThan(w);
  });
});

describe('generateBonusStage', () => {
  it('targets 102% of the 1RM for 1 rep, rounded smart like every other stage', () => {
    const bonus = generateBonusStage(100);
    // 100 * 1.02 = 102 -> roundWeightSmart's 100kg+ tier snaps to the nearest 5kg
    expect(bonus.weight).toBe(100);
    expect(bonus.reps).toBe(1);
  });

  it('rounds a small target through the light (<15kg, 0.5kg step) roundWeightSmart tier', () => {
    const bonus = generateBonusStage(14);
    // 14 * 1.02 = 14.28 -> 0.5kg tier: 14.28/0.5 = 28.56 -> rounds to 29 -> 14.5
    expect(bonus.weight).toBe(14.5);
    expect(bonus.reps).toBe(1);
  });
});

describe('getOuvertureGuidance', () => {
  it('suggests going heavier when RPE is easy (<= 8)', () => {
    expect(getOuvertureGuidance(7)).toMatch(/viser plus haut/);
    expect(getOuvertureGuidance(8)).toMatch(/viser plus haut/);
  });

  it('suggests backing off when RPE is very high (>= 9.5)', () => {
    expect(getOuvertureGuidance(9.5)).toMatch(/ajuste ton 100% à la baisse/);
    expect(getOuvertureGuidance(10)).toMatch(/ajuste ton 100% à la baisse/);
  });

  it('stays quiet in the expected RPE range', () => {
    expect(getOuvertureGuidance(8.5)).toBeNull();
    expect(getOuvertureGuidance(9)).toBeNull();
  });

  it('stays quiet right up to the edge of the "too heavy" threshold', () => {
    expect(getOuvertureGuidance(9.4)).toBeNull();
  });
});

describe('getFailureGuidance', () => {
  it('always warns against retrying the same charge this session', () => {
    expect(getFailureGuidance()).toMatch(/ne retente pas/);
  });
});

describe('generateAssistedRampPlan — viser une charge assistée (ou le poids du corps)', () => {
  const charges = (cible: number, poids?: number) => generateAssistedRampPlan(cible, poids).map(p => p.weight);

  it('applique les pourcentages à la charge totale : l’assistance diminue à chaque palier', () => {
    // 60 kg de poids du corps, cible 10 kg d'assistance : 50 kg soulevés au PR.
    expect(charges(-10, 60)).toEqual([-42.5, -35, -30, -25, -20, -15, -10]);
  });

  it('monte jusqu’au poids du corps strict', () => {
    expect(charges(0, 60)).toEqual([-39, -30, -24, -18, -12, -6, 0]);
  });

  it('sans pesée connue, retire 2,5 kg d’assistance par palier', () => {
    expect(charges(-10)).toEqual([-25, -22.5, -20, -17.5, -15, -12.5, -10]);
  });

  it('garde les paliers et les répétitions de la rampe habituelle', () => {
    const plan = generateAssistedRampPlan(-10, 60);
    expect(plan.map(p => [p.key, p.reps])).toEqual(RAMP_STAGES.map(s => [s.key, s.reps]));
  });

  it('ne dépasse jamais la cible, même avec une assistance presque égale au poids du corps', () => {
    const plan = charges(-58, 60);
    expect(plan.at(-1)).toBe(-58);
    plan.forEach((w, i) => {
      expect(w).toBeLessThanOrEqual(-58);
      if (i > 0) expect(w).toBeGreaterThanOrEqual(plan[i - 1]);
    });
  });

  it('ne s’applique pas à une cible lestée', () => {
    expect(generateAssistedRampPlan(10, 60)).toEqual([]);
  });
});
