import { describe, expect, it } from 'vitest';
import {
  cardioDetail, cardioGoalDates, cardioPhrase, finishCardio, finisherEntries, fromTemplate, includedCardio, isInTemplate, keepInTemplate,
  lastSameMachine, savedCardio, secondsLeft, vsLast,
} from './sessionCardio';
import { cardioStats, weekCounts } from './statsPage';
import { DEFAULT_APP_DATA, type AppData, type SessionCardio, type SessionLog } from './types';

const c = (o: Partial<SessionCardio> = {}): SessionCardio => ({ id: 'x', machine: 'Escaliers', durationMinutes: 10, ...o });
const s = (date: string, cardio?: SessionCardio[]): SessionLog => ({ id: date, date, workoutTypeId: 'w', workoutTypeName: 'Jambes', sets: [], startTime: 0, duration: 62, cardio });

describe('phrases', () => {
  it('nomme la machine, ou le total quand il y en a plusieurs', () => {
    expect(cardioPhrase([c()])).toBe('10 min d’escaliers');
    expect(cardioPhrase([c({ machine: 'Autre', customLabel: 'Corde à sauter', durationMinutes: 5 })])).toBe('5 min (Corde à sauter)');
    expect(cardioPhrase([c(), c({ machine: 'Tapis', durationMinutes: 12 })])).toBe('22 min de cardio');
    expect(cardioPhrase(undefined)).toBeNull();
  });
  it('n’écrit « dont » que si la séance dure au moins autant que son cardio', () => {
    expect(includedCardio([c()], 62)).toBe('dont 10 min d’escaliers');
    expect(includedCardio([c()], 4)).toBe('10 min d’escaliers');
  });
  it('niveau, kilomètres, ou mètres au rameur', () => {
    expect(cardioDetail(c({ level: 7 }))).toBe('Niveau 7');
    expect(cardioDetail(c({ machine: 'Tapis', distanceKm: 1.8 }))).toBe('1,8 km');
    expect(cardioDetail(c({ machine: 'Rameur', distanceKm: 2 }))).toMatch(/^2\s000 m$/);
    expect(cardioDetail(c())).toBeNull();
  });
});

describe('comparaison avec la dernière fois', () => {
  it('ne compare que la même machine', () => {
    const before = [s('2026-12-08', [c({ machine: 'Tapis', durationMinutes: 30 })]), s('2026-12-01', [c({ durationMinutes: 8 })])];
    expect(vsLast(c(), lastSameMachine(before, c()))).toBe('+2 min vs dernière');
    expect(vsLast(c({ durationMinutes: 5 }), c({ durationMinutes: 8 }))).toBe('−3 min vs dernière');
    expect(vsLast(c(), c())).toBe('comme la dernière fois');
    expect(vsLast(c(), lastSameMachine(before, c({ machine: 'Vélo' })))).toBeNull();
  });
});

describe('chrono', () => {
  it('suit l’heure réelle et garde le temps passé si on arrête avant la fin', () => {
    const run = c({ startedAt: 1000 });
    expect(secondsLeft(run, 61_000)).toBe(540);
    expect(secondsLeft(run, 9e9)).toBe(0);
    expect(finishCardio(run, 7 * 60_000 + 1000)).toMatchObject({ durationMinutes: 7, done: true });
    expect(finishCardio(run, 9e9)).toMatchObject({ durationMinutes: 10, done: true });
    // Mené au bout, une durée avec des secondes n'est pas arrondie (19 min 30 ne passe pas à 20).
    expect(finishCardio(c({ startedAt: 1000, durationMinutes: 19.5 }), 9e9).durationMinutes).toBe(19.5);
    expect(finishCardio(c(), 0)).toMatchObject({ durationMinutes: 10, done: true });
  });
  it('n’enregistre que ce qui est fait ou lancé, sans l’état du chrono', () => {
    expect(savedCardio([c({ done: true }), c({ id: 'y', startedAt: 1000 }), c({ id: 'z' })], 6 * 60_000 + 1000))
      .toEqual([c(), c({ id: 'y', durationMinutes: 6 })]);
    expect(savedCardio([c()], 0)).toBeUndefined();
  });
});

describe('proposer à chaque séance', () => {
  it('garde une seule fois la machine, et l’enlève', () => {
    const one = keepInTemplate(undefined, c({ done: true, startedAt: 3 }), true)!;
    expect(one).toEqual([{ id: 'Escaliers', machine: 'Escaliers', durationMinutes: 10 }]);
    const two = keepInTemplate(one, c({ durationMinutes: 12 }), true)!;
    expect(two).toHaveLength(1);
    expect(two[0].durationMinutes).toBe(12);
    expect(isInTemplate(two, c())).toBe(true);
    expect(keepInTemplate(two, c(), false)).toBeUndefined();
  });
  it('ne repropose jamais la distance, même venue d\'un ancien modèle', () => {
    const tapis = c({ machine: 'Tapis', distanceKm: 1.8 });
    expect(keepInTemplate(undefined, tapis, true)![0]).not.toHaveProperty('distanceKm');
    expect(fromTemplate([tapis], 5)).toEqual([{ id: 'cardio-5-0', machine: 'Tapis', durationMinutes: 10 }]);
  });
});

describe('objectifs et statistiques', () => {
  const data: AppData = {
    ...DEFAULT_APP_DATA,
    sessions: [s('2026-12-14', [c()]), s('2026-12-15', [c({ durationMinutes: 20 })]), s('2026-12-16', [c({ durationMinutes: 12 }), c({ machine: 'Tapis', durationMinutes: 10, distanceKm: 1 })])],
    cardioSessions: [{ id: 'r', date: '2026-12-17', activityType: 'Course à pied', durationMinutes: 30, distanceKm: 5 }],
  };
  it('compte dans l’objectif cardio à partir de 20 min, une seule fois par séance', () => {
    expect(cardioGoalDates(data).sort()).toEqual(['2026-12-15', '2026-12-16', '2026-12-17']);
    expect(weekCounts(data, '2026-12-20')).toEqual({ strength: 3, cardio: 3 });
  });
  it('ajoute toutes les minutes aux totaux, sans toucher à l’allure de course', () => {
    const alone = cardioStats(data.cardioSessions!, null, 'all', '2026-12-20');
    const both = cardioStats([...data.cardioSessions!, ...finisherEntries(data.sessions)], null, 'all', '2026-12-20');
    expect(both.minutes).toBe(30 + 10 + 20 + 22);
    expect(both.distanceKm).toBe(6);
    expect(both.pace).toBe(alone.pace);
    expect(both.paced).toHaveLength(1);
  });
});
