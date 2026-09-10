import { describe, it, expect } from 'vitest';
import { generateDemoData } from './demoData';
import { shouldShowDeloadRecommendation } from './deload';

describe('generateDemoData', () => {
  it('produces a complete, internally consistent AppData', () => {
    const data = generateDemoData();

    expect(data.setupComplete).toBe(true);
    // Exact, deterministic counts (fixed seed) — a loose lower bound here would let a
    // regression that silently drops half the training weeks (e.g. a broken
    // LONG_BREAK_WEEKS or weekSessionCount change) pass unnoticed.
    expect(data.workoutTypes.length).toBe(6);
    expect(data.sessions.length).toBe(122);
    expect((data.cardioSessions ?? []).length).toBe(56);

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

  it('actually showcases every method/feature it claims to (531, cluster, EMOM, drop set, superset, AMRAP, Hyrox, low-load flag)', () => {
    // The generator's own header comment promises a dataset spanning every method — this
    // isn't structurally guaranteed (session count per week is randomized), so pin it down
    // explicitly: a future seed/RNG tweak that silently drops one of these out of the demo
    // would otherwise only be noticed by a recruiter seeing an incomplete-looking app.
    const data = generateDemoData();

    expect(data.workoutTypes.some(t => t.exercises.some(e => e.method?.type === '531'))).toBe(true);
    expect(data.workoutTypes.some(t => t.exercises.some(e => e.method?.type === 'cluster'))).toBe(true);
    expect(data.workoutTypes.some(t => t.exercises.some(e => e.method?.type === 'emom'))).toBe(true);
    expect(data.sessions.some(s => s.sets.some(set => set.dropSetStage))).toBe(true);
    expect(data.sessions.some(s => s.sets.some(set => set.supersetGroupId))).toBe(true);
    expect(data.sessions.some(s => s.sets.some(set => set.amrap))).toBe(true);
    expect((data.cardioSessions ?? []).some(c => c.activityType === 'Hyrox')).toBe(true);
    expect(data.sessions.some(s => s.sets.some(set => set.lowLoadFlag))).toBe(true);
  });

  it('does not greet the recruiter with the "recovery week recommended" banner on first load', () => {
    // The generator deliberately backdates lastDeloadCompletedAt to ~18 days ago specifically
    // to avoid this — this test locks in that the two actually agree, since the two live in
    // separate files and nothing else ties them together.
    const data = generateDemoData();
    expect(shouldShowDeloadRecommendation(data).show).toBe(false);
  });

  it('keeps every superset pair configured with the same set count, and every 5/3/1 exercise left in a playable state', () => {
    const data = generateDemoData();
    data.workoutTypes.forEach(t => {
      t.exercises.forEach(ex => {
        if (!ex.supersetGroupId) return;
        const partner = t.exercises.find(e => e.id !== ex.id && e.supersetGroupId === ex.supersetGroupId);
        expect(partner).toBeDefined();
        expect(partner!.sets).toBe(ex.sets);
      });
      t.exercises.forEach(ex => {
        if (ex.method?.type !== '531') return;
        expect(ex.method.currentWeek).toBeGreaterThanOrEqual(1);
        expect(ex.method.currentWeek).toBeLessThanOrEqual(4);
        expect(ex.method.currentCycle).toBeGreaterThanOrEqual(1);
        expect(ex.method.trainingMax).toBeGreaterThan(0);
      });
    });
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
