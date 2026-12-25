import { describe, expect, it } from 'vitest';
import { AppData, DEFAULT_APP_DATA, SessionLog } from './types';
import { sessionWink } from './wink';

const at = (date: string, h: number) => new Date(`${date}T${String(h).padStart(2, '0')}:30:00`).getTime();
const make = (date: string, { h = 12, w = 0, reps = 8, id = `${date}-${h}` } = {}): SessionLog => ({
  id, date, workoutTypeId: 'a', workoutTypeName: 'Push', startTime: at(date, h) - 60_000, endTime: at(date, h),
  sets: w ? [{ exerciseId: 'e', exerciseName: 'Squat', setNumber: 1, reps, weight: w, completed: true } as SessionLog['sets'][number]] : [],
});
const app = (sessions: SessionLog[], extra: Partial<AppData> = {}): AppData => ({ ...DEFAULT_APP_DATA, sessions, ...extra });
/** n séances sans charge, la veille. */
const past = (n: number, date = '2026-12-01') => Array.from({ length: n }, (_, i) => make(date, { id: `p${i}` }));
const now = '2026-12-02';

describe('clin d’œil de fin de séance', () => {
  it('rien pour une séance ordinaire', () => expect(sessionWink(make(now), app(past(3)))).toBeUndefined());

  it('paliers : 10, 20, 50, 75, 100, 150, 200, puis toutes les 100', () => {
    for (const n of [10, 20, 50, 75, 100, 150, 200, 300, 400]) expect(sessionWink(make(now), app(past(n - 1)))).toMatch(new RegExp(`^${n} séances\\.`));
    for (const n of [9, 11, 30, 99, 101, 250]) expect(sessionWink(make(now), app(past(n - 1)))).toBeUndefined();
  });

  it('ne compte pas deux fois la séance déjà enregistrée', () => {
    const s = make(now);
    expect(sessionWink(s, app([...past(9), s]))).toMatch(/^10 séances/);
  });

  it('retour après 14 jours, sauf si du cardio a été fait entre-temps', () => {
    const s = make('2026-12-15');
    expect(sessionWink(s, app(past(3)))).toMatch(/haltères/);
    expect(sessionWink(make('2026-12-14'), app(past(3)))).toBeUndefined();
    expect(sessionWink(s, app(past(3), { cardioSessions: [{ id: 'c', date: '2026-12-10' }] as AppData['cardioSessions'] }))).toBeUndefined();
    expect(sessionWink(s, app([]))).toBeUndefined();
  });

  it('record battu, jamais la première fois ni en mode Simple', () => {
    const before = [make('2026-12-01', { w: 60 })];
    expect(sessionWink(make(now, { w: 70 }), app(before))).toMatch(/jaloux/);
    expect(sessionWink(make(now, { w: 60 }), app(before))).toBeUndefined();
    expect(sessionWink(make(now, { w: 70 }), app([]))).toBeUndefined();
    expect(sessionWink(make(now, { w: 70 }), app(before, { experienceMode: 'simple' }))).toBeUndefined();
  });

  it('5 puis 10 tonnes, seulement la première fois', () => {
    const t = (reps: number, date = now) => make(date, { w: 100, reps });
    expect(sessionWink(t(50), app([]))).toMatch(/éléphant/);
    expect(sessionWink(t(50), app([t(50, '2026-12-01')]))).toBeUndefined();
    expect(sessionWink(t(100), app([t(50, '2026-12-01')], { experienceMode: 'simple' }))).toMatch(/bus/);
    // Déjà 10 tonnes : repasser à 5 ne dit rien.
    expect(sessionWink(t(50), app([t(100, '2026-12-01')]))).toBeUndefined();
  });

  it('tard ou tôt, une fois par semaine, jamais pour une séance ajoutée après coup', () => {
    expect(sessionWink(make(now, { h: 22 }), app([]))).toMatch(/loyer/);
    expect(sessionWink(make(now, { h: 7 }), app([]))).toMatch(/réveil/);
    expect(sessionWink(make(now, { h: 8 }), app([]))).toBeUndefined();
    expect(sessionWink(make(now, { h: 21 }), app([]))).toBeUndefined();
    expect(sessionWink(make(now, { h: 22 }), app([make('2026-12-01', { h: 23 })]))).toBeUndefined();
    // Semaine suivante (lundi 7) : de nouveau.
    expect(sessionWink(make('2026-12-07', { h: 22 }), app([make(now, { h: 23 })]))).toMatch(/loyer/);
    expect(sessionWink({ ...make(now, { h: 22 }), date: '2026-11-20' }, app([]))).toBeUndefined();
  });

  it('une seule phrase : le palier passe avant tout le reste', () => {
    expect(sessionWink(make('2026-12-30', { h: 22, w: 100, reps: 100 }), app(past(9)))).toMatch(/^10 séances/);
  });
});
