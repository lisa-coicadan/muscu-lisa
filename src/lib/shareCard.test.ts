import { describe, it, expect } from 'vitest';
import { buildShareCard, fitFontSize } from './shareCard';
import { countSeries } from './seriesCount';
import type { SetLog, SessionLog } from './types';

const set = (name: string, weight: number, reps: number, extra: Partial<SetLog> = {}): SetLog => ({
  exerciseId: name, exerciseName: name, setNumber: 1, reps, weight, completed: true, ...extra,
});
const sess = (sets: SetLog[], extra: Partial<SessionLog> = {}): SessionLog =>
  ({ id: 's', date: '2026-12-05', workoutTypeId: 'w', workoutTypeName: 'Pecs', sets, duration: 54, ...extra } as SessionLog);
const e1rm = (s: SetLog) => s.weight * (1 + s.reps / 30);
const group = (sets: SetLog[]): [string, SetLog[]][] => {
  const m: Record<string, SetLog[]> = {};
  sets.forEach(s => (m[s.exerciseName] ||= []).push(s));
  return Object.entries(m);
};
const build = (sets: SetLog[], o: Partial<Parameters<typeof buildShareCard>[0]> = {}) =>
  buildShareCard({ session: sess(sets), dateLabel: 'samedi 5 décembre', groupedExercises: group(sets), earlierSessions: [], totalVolume: 4820.4, volDiff: null, e1rm, setCount: countSeries(sets, () => undefined), simple: false, ...o });

describe('buildShareCard', () => {
  it('compte séries et répétitions sans échauffement ni série échouée', () => {
    const c = build([set('Squat', 100, 5), set('Squat', 100, 5), set('Squat', 40, 10, { isWarmup: true }), set('Squat', 110, 3, { failed: true })]);
    expect(c.sets).toBe(3);
    expect(c.reps).toBe(10);
    expect(c.tonnage).toBe(4820);
    expect(c.minutes).toBe(54);
  });
  it('garde les 3 meilleurs exercices, triés par 1RM estimé', () => {
    const c = build([set('A', 50, 5), set('B', 100, 5), set('C', 80, 5), set('D', 20, 5)]);
    expect(c.highlights.map(h => h.name)).toEqual(['B', 'C', 'A']);
    expect(c.highlights[0].label).toBe('100 kg × 5');
  });
  it('marque un record seulement si le 1RM dépasse tout l\'historique', () => {
    const before = sess([set('B', 90, 5)]);
    expect(build([set('B', 100, 5)], { earlierSessions: [before] }).highlights[0].record).toBe(true);
    expect(build([set('B', 80, 5)], { earlierSessions: [before] }).highlights[0].record).toBe(false);
    expect(build([set('B', 100, 5)]).highlights[0].record).toBe(false); // première fois : pas un record
  });
  it('pas de record en mode Simple', () => {
    const before = sess([set('B', 90, 5)]);
    expect(build([set('B', 100, 5)], { earlierSessions: [before], simple: true }).highlights[0].record).toBe(false);
  });
  it('n\'affiche la progression que si elle est positive', () => {
    expect(build([set('A', 50, 5)], { volDiff: 12.4 }).tonnageGainPct).toBe(12);
    expect(build([set('A', 50, 5)], { volDiff: -69.4 }).tonnageGainPct).toBeNull();
    expect(build([set('A', 50, 5)], { volDiff: 0.3 }).tonnageGainPct).toBeNull();
    expect(build([set('A', 50, 5)], { volDiff: null }).tonnageGainPct).toBeNull();
  });
});

describe('séries au temps', () => {
  it('ne compte pas les secondes comme des répétitions', () => {
    const c = build([set('Squat', 100, 5), set('Gainage', 0, 60, { timed: true })]);
    expect(c.reps).toBe(5);
  });
});

describe('fitFontSize', () => {
  it('réduit la taille jusqu\'à ce que le texte tienne, sans descendre sous le minimum', () => {
    expect(fitFontSize(s => s * 10, 1000, 140, 64)).toBe(100);
    expect(fitFontSize(s => s * 100, 1000, 140, 64)).toBe(64);
    expect(fitFontSize(s => s, 1000, 140, 64)).toBe(140);
  });
});
