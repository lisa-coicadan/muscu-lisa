import { describe, expect, it } from 'vitest';
import { sessionShareCard, sessionShareColor } from './sessionShareCard';
import { FREE_SESSION } from './freeSession';
import type { SessionLog, SetLog } from './types';

const set = (weight: number, extra: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: 'a', exerciseName: 'Squat', setNumber: 1, reps: 10, weight, completed: true, ...extra });
const make = (date: string, sets: SetLog[], extra: Partial<SessionLog> = {}): SessionLog =>
  ({ id: date, date, workoutTypeId: 'wt', workoutTypeName: 'Jambes', startTime: Date.parse(`${date}T10:00:00`), duration: 45, sets, ...extra });
const card = (session: SessionLog, before: SessionLog[] = [], bodyWeightLogs = []) =>
  sessionShareCard({ session, sessions: [...before, session], workoutTypes: [], bodyWeightLogs, simple: false });

const normal = make('2026-12-01', [set(50)]);
const deload = make('2026-12-08', [set(25)], { isDeload: true });

describe('sessionShareCard : le « +X % vs séance précédente »', () => {
  it('se compare à la dernière séance du même type', () => {
    expect(card(make('2026-12-15', [set(55)]), [normal]).tonnageGainPct).toBe(10);
    expect(card(make('2026-12-15', [set(55)]), [{ ...normal, workoutTypeId: 'autre' }]).tonnageGainPct).toBeNull();
  });
  it('saute un deload : pas de fausse progression la semaine d’après', () => {
    expect(card(make('2026-12-15', [set(50)]), [normal, deload]).tonnageGainPct).toBeNull();
    expect(card(make('2026-12-15', [set(55)]), [normal, deload]).tonnageGainPct).toBe(10);
  });
  it('saute un test de PR', () => {
    const pr = make('2026-12-08', [set(30, { isTestMax: true })]);
    expect(card(make('2026-12-15', [set(50)]), [normal, pr]).tonnageGainPct).toBeNull();
  });
  it('un deload, un test de PR ou une séance libre n’affiche aucune comparaison', () => {
    expect(card(make('2026-12-15', [set(60)], { isDeload: true }), [normal]).tonnageGainPct).toBeNull();
    expect(card(make('2026-12-15', [set(60, { isTestMax: true })]), [normal]).tonnageGainPct).toBeNull();
    expect(card(make('2026-12-15', [set(60)], { workoutTypeId: FREE_SESSION.id }), [normal]).tonnageGainPct).toBeNull();
  });
  it('ne regarde jamais une séance plus récente', () => {
    expect(card(normal, [make('2026-12-15', [set(20)])]).tonnageGainPct).toBeNull();
  });
});

describe('sessionShareCard : les chiffres', () => {
  it('ne compte ni l’échauffement ni une série non faite', () => {
    const c = card(make('2026-12-15', [set(20, { isWarmup: true }), set(50), set(50, { completed: false })]));
    expect(c).toMatchObject({ tonnage: 500, sets: 1, reps: 10, minutes: 45 });
  });
  it('reprend la couleur du type de séance, argent pour une séance libre', () => {
    const types = [{ id: 'wt', name: 'Jambes', color: '10 20% 30%', exercises: [] }];
    expect(sessionShareColor(normal, types)).toBe('10 20% 30%');
    expect(sessionShareColor({ ...normal, workoutTypeId: FREE_SESSION.id }, types)).toBe(FREE_SESSION.color);
  });
});
