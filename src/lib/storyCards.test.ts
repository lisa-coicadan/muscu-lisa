import { describe, expect, it } from 'vitest';
import { cardioStoryCards, monthsCard, storyCards, yearCell, type StoryCard, type StoryInput } from './storyCards';
import { DEFAULT_APP_DATA, type CardioSession, type SessionLog, type SetLog } from './types';

const set = (exerciseName: string, weight: number, extra: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: exerciseName, exerciseName, setNumber: 1, reps: 5, weight, completed: true, ...extra });
const make = (date: string, sets: SetLog[], extra: Partial<SessionLog> = {}): SessionLog =>
  ({ id: date, date, workoutTypeId: 'wt', workoutTypeName: 'Haut du corps', startTime: Date.parse(`${date}T10:00:00`), duration: 62, sets, notes: 'note privée', ...extra });
const cards = (session: SessionLog, sessions: SessionLog[] = [], extra: Partial<StoryInput> = {}) =>
  storyCards({ session, sessions, workoutTypes: [], simple: false, today: session.date, neon: true, ...extra });
const pick = <K extends StoryCard['kind']>(list: StoryCard[], kind: K) => list.find(c => c.kind === kind) as Extract<StoryCard, { kind: K }> | undefined;

const before = make('2026-12-21', [set('Développé couché', 75), set('Squat', 100)]);
const now = make('2026-12-28', [set('Développé couché', 80), set('Développé couché', 80), set('Squat', 105), set('Squat', 40, { isWarmup: true })]);

describe('storyCards : les modèles proposés', () => {
  it('dans l’ordre choisi, l’image néon en dernier', () => {
    expect(cards(now, [before]).map(c => c.kind)).toEqual(['muscles', 'seance', 'chiffres', 'record', 'semaine', 'annee', 'neon']);
  });
  it('en production, l’image néon n’est pas proposée, les six autres si', () => {
    expect(cards(now, [before], { neon: false }).map(c => c.kind)).toEqual(['muscles', 'seance', 'chiffres', 'record', 'semaine', 'annee']);
  });
  it('sans record, pas de modèle Record, et les séries à la place des records', () => {
    const list = cards(before);
    expect(pick(list, 'record')).toBeUndefined();
    expect(pick(list, 'chiffres')!.stats.map(s => s.label)).toEqual(['Durée', 'Tonnage', 'Séries']);
  });
  it('tous les records de la séance, un par exercice', () => {
    const list = cards(now, [before]);
    expect(pick(list, 'record')).toMatchObject({ name: 'Records', records: [
      { name: 'Squat', label: '105 kg × 5' }, { name: 'Développé couché', label: '80 kg × 5' },
    ] });
    expect(pick(list, 'chiffres')!.stats[2]).toEqual({ label: 'Records', value: '2 🏆' });
  });
  it('plus de trois records : tous y sont, comme les trophées de l’image néon', () => {
    const names = ['Squat', 'Développé couché', 'Tirage vertical', 'Curl marteau'];
    const list = cards(make('2026-12-28', names.map(n => set(n, 50))), [make('2026-12-21', names.map(n => set(n, 40)))]);
    expect(pick(list, 'record')!.records).toHaveLength(4);
  });
  it('des tractions sans lest : le record compte le poids du corps, comme l’image néon', () => {
    const list = cards(make('2026-12-28', [set('Tractions', 0, { reps: 12 })]), [make('2026-12-21', [set('Tractions', 0, { reps: 8 })])],
      { bodyWeightLogs: [{ date: '2026-12-01', weight: 60 }] as StoryInput['bodyWeightLogs'] });
    expect(pick(list, 'neon')!.data.highlights[0].record).toBe(true);
    expect(pick(list, 'record')!.records).toHaveLength(1);
  });
  it('un seul record : au singulier', () => {
    const list = cards(make('2026-12-28', [set('Développé couché', 80), set('Squat', 90)]), [before]);
    expect(pick(list, 'record')).toMatchObject({ name: 'Record', records: [{ name: 'Développé couché' }] });
  });
  it('jamais de record en mode Simple', () => {
    const list = cards(now, [before], { simple: true });
    expect(pick(list, 'record')).toBeUndefined();
    expect(JSON.stringify(list)).not.toContain('🏆');
  });
  it('sans muscle reconnu, pas de modèle Muscles', () => {
    expect(pick(cards(make('2026-12-28', [set('Zzz inconnu', 10)])), 'muscles')).toBeUndefined();
  });
  it('la note personnelle n’y est jamais', () => {
    expect(JSON.stringify(cards(now, [before]))).not.toContain('note privée');
  });
});

describe('storyCards : le contenu', () => {
  it('la séance : séries par exercice sans l’échauffement, puis le cardio', () => {
    const s = { ...now, cardio: [{ id: 'k', machine: 'Escaliers' as const, durationMinutes: 25 }] };
    expect(pick(cards(s), 'seance')!.lines).toEqual([
      { name: 'Développé couché', count: '2×' }, { name: 'Squat', count: '1×' }, { name: 'Escaliers, 25 min', count: '' },
    ]);
  });
  it('la semaine : les 7 jours finissant à la séance, celle-ci comprise', () => {
    const early = make('2026-12-22', [set('Squat', 50)]);
    const week = pick(cards(now, [before, early]), 'semaine')!;
    expect(week.days.map(d => d.letter).join('')).toBe('MMJVSDL');
    expect(week.days.map(d => d.done)).toEqual([true, false, false, false, false, false, true]);
    expect(week).toMatchObject({ total: 2, current: true });
  });
  it('une séance ancienne ne dit pas « ces 7 derniers jours »', () => {
    expect(pick(cards(before, [before, now], { today: '2026-12-28' }), 'semaine')).toMatchObject({ current: false, total: 1 });
  });
  it('l’année : chaque jour une fois, chaque séance comptée, le cardio aussi', () => {
    const twice = { ...now, id: 'soir' };
    const cardioSessions = [{ id: 'c', date: '2026-12-25', activityType: 'Course à pied' as const, durationMinutes: 30 }];
    const year = pick(cards(now, [before, twice, make('2025-12-31', [set('Squat', 50)])], { cardioSessions }), 'annee')!;
    expect(year).toMatchObject({ year: 2026, days: ['2026-12-21', '2026-12-25', '2026-12-28'], total: 4 });
  });
  it('un long cardio de fin de séance compte pareil dans la semaine et dans l’année', () => {
    const both = { ...now, cardio: [{ id: 'k', machine: 'Escaliers' as const, durationMinutes: 40 }] };
    expect(pick(cards(both), 'semaine')!.total).toBe(2);
    expect(pick(cards(both), 'annee')).toMatchObject({ total: 2, days: ['2026-12-28'], marks: { '2026-12-28': { strength: 1, cardio: 1 } } });
  });
  it('la séance déjà enregistrée n’est pas comptée deux fois', () => {
    expect(pick(cards(now, [before, now]), 'annee')!.total).toBe(2);
  });
});

describe('monthsCard', () => {
  it('compte la muscu et le cardio à part', () => {
    expect(monthsCard(2026, { '2026-05-04': { strength: 1, cardio: 1 }, '2026-05-06': { strength: 2, cardio: 0 }, '2026-12-31': { strength: 0, cardio: 0, planned: 'strength' } }))
      .toMatchObject({ kind: 'mois', name: '12 mois', year: 2026, strength: 3, cardio: 1, total: 4 });
  });
});

describe('yearCell', () => {
  it('range les jours du lundi au dimanche', () => {
    expect(yearCell('2026-01-01')).toEqual({ col: 0, row: 3 }); // jeudi
    expect(yearCell('2026-01-05')).toEqual({ col: 1, row: 0 }); // lundi
    expect(yearCell('2026-12-31')).toEqual({ col: 52, row: 3 });
    expect(yearCell('2028-12-31').col).toBeLessThanOrEqual(53);
  });
});

describe('cardioStoryCards : une séance de cardio', () => {
  const run = { id: 'c', date: '2026-12-28', activityType: 'Course à pied', durationMinutes: 30, distanceKm: 6, notes: 'note privée' } as CardioSession;
  const list = (c: CardioSession) => cardioStoryCards(c, { ...DEFAULT_APP_DATA, sessions: [before], cardioSessions: [c] }, '2026-12-28', false);

  it('la séance, ses chiffres, la semaine et l’année, sans la note', () => {
    expect(list(run).map(c => c.kind)).toEqual(['cardio', 'chiffres', 'semaine', 'annee']);
    expect(pick(list(run), 'chiffres')!.stats.map(s => s.label)).toEqual(['Distance', 'Durée', 'Allure']);
    expect(pick(list(run), 'chiffres')!.stats[2].value).toContain('5');
    expect(JSON.stringify(list(run))).not.toContain('note privée');
  });
  it('compte la muscu et le cardio de la semaine', () => {
    expect(pick(list({ ...run, date: '2026-12-27' }), 'semaine')).toMatchObject({ total: 2, current: false });
  });
  it('sans distance : seulement la durée ; « Autre » garde son nom', () => {
    const other = list({ ...run, activityType: 'Autre', customActivityLabel: 'Danse', distanceKm: undefined } as CardioSession);
    expect(pick(other, 'cardio')).toMatchObject({ title: 'Danse' });
    expect(pick(other, 'cardio')!.stats.map(s => s.label)).toEqual(['Durée']);
  });
});
