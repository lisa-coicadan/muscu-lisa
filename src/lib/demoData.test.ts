import { describe, it, expect } from 'vitest';
import { generateDemoData } from './demoData';

describe('generateDemoData', () => {
  it('produces a complete, internally consistent AppData', () => {
    const data = generateDemoData();

    expect(data.setupComplete).toBe(true);
    expect(data.workoutTypes.length).toBeGreaterThan(0);
    expect(data.sessions.length).toBeGreaterThan(50);
    expect((data.cardioSessions ?? []).length).toBeGreaterThan(0);

    const typeIds = new Set(data.workoutTypes.map(t => t.id));
    const programIds = new Set((data.programs ?? []).map(p => p.id));
    data.workoutTypes.forEach(t => {
      expect(t.programId && programIds.has(t.programId)).toBe(true);
    });
    data.sessions.forEach(s => {
      expect(typeIds.has(s.workoutTypeId)).toBe(true);
      expect(s.sets.length).toBeGreaterThan(0);
      s.sets.forEach(set => {
        expect(set.weight).toBeGreaterThanOrEqual(0);
        expect(set.reps).toBeGreaterThan(0);
      });
    });

    // Toutes les dates de séance doivent tomber dans la fenêtre ~1 an écoulée, jamais dans
    // le futur (seule PlannedSession peut légitimement être future).
    const today = new Date().toISOString().split('T')[0];
    data.sessions.forEach(s => expect(s.date <= today).toBe(true));
    (data.cardioSessions ?? []).forEach(s => expect(s.date <= today).toBe(true));
  });

  it('is deterministic (seeded RNG, no reliance on wall-clock beyond "today")', () => {
    const a = generateDemoData();
    const b = generateDemoData();
    expect(a.sessions.map(s => s.id)).toEqual(b.sessions.map(s => s.id));
    expect(a.sessions.map(s => s.sets.length)).toEqual(b.sessions.map(s => s.sets.length));
    // Comparer aussi les valeurs réellement générées (pas seulement les compteurs) : un bug
    // qui décale l'ordre de consommation du générateur aléatoire (ex. un appel rng() en plus
    // ou en moins quelque part) pourrait produire les mêmes compteurs par coïncidence tout en
    // renvoyant des poids/reps différents.
    const valuesA = a.sessions.flatMap(s => s.sets.map(set => ({ weight: set.weight, reps: set.reps })));
    const valuesB = b.sessions.flatMap(s => s.sets.map(set => ({ weight: set.weight, reps: set.reps })));
    expect(valuesA).toEqual(valuesB);
  });
});
