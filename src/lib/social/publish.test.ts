import { describe, it, expect } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type SessionLog, type SetLog } from '@/lib/types';
import { availablePins, buildPosts, buildStats, sessionPost, setLines } from './publish';
import { daysSinceLast, periodRange } from './model';

const set = (o: Partial<SetLog> = {}): SetLog => ({ exerciseId: 'e', exerciseName: 'Squat', setNumber: 1, reps: 5, weight: 100, completed: true, ...o });
const session = (id: string, date: string, sets: SetLog[]): SessionLog => ({
  id, date, sets, workoutTypeId: 'w', workoutTypeName: 'Jambes', startTime: 0, duration: 50,
  notes: 'genou fragile', difficulty: 9, feeling: 1, exerciseDifficulty: { e: 9 },
});
const data: AppData = {
  ...DEFAULT_APP_DATA, weeklyGoal: 3, bodyWeightLogs: [{ date: '2026-12-01', weight: 61.7 }],
  sessions: [session('1', '2026-12-01', [set()]), session('2', '2026-12-08', [set({ weight: 110 }), set({ weight: 110 }), set({ weight: 200, failed: true })])],
};

describe('ce qui est publié aux amis', () => {
  it('jamais de notes, ressenti, RPE ni poids du corps', () => {
    const text = JSON.stringify([buildPosts(data), buildStats(data)]);
    expect(text).not.toMatch(/genou|fragile|feeling|difficulty|rpe|61\.7|61,7/i);
  });

  it('séries regroupées, ratés ignorés, gain et record comparés à la fois d’avant', () => {
    const post = sessionPost(data.sessions[1], data);
    expect(post.blocks![0].items[0]).toMatchObject({ lines: ['2 × 5 reps à 110 kg'], pct: 9.9, record: true });
    expect(post).toMatchObject({ tonnage: 1100, record: 'Squat', compare: { verdict: 'better', rm: 9.9 } });
  });

  it('dropset, temps et superset', () => {
    expect(setLines([set({ reps: 8, weight: 30 }), set({ reps: 6, weight: 22, dropSetStage: 1 })])).toEqual(['8 reps à 30 kg', 'Dropset :', '↳ 6 reps à 22 kg']);
    expect(setLines([set({ reps: 45, weight: 0, timed: true })])).toEqual(['45 sec']);
    const s = session('3', '2026-12-09', [set({ supersetGroupId: 'g' }), set({ exerciseName: 'Triceps', supersetGroupId: 'g' })]);
    expect(sessionPost(s, data).blocks).toHaveLength(1);
  });

  it('semaine du lundi au dimanche, et jours depuis la dernière séance', () => {
    const jeudi = new Date(2026, 11, 17);
    expect(periodRange('week', jeudi)).toEqual(['2026-12-14', '2026-12-20']);
    expect(periodRange('last', jeudi)).toEqual(['2026-12-07', '2026-12-13']);
    expect(periodRange('month', jeudi)).toEqual(['2026-12-01', '2026-12-31']);
    expect(daysSinceLast({ id: 'a', name: 'a', friendCount: 0, relation: 'me', stats: buildStats(data) }, jeudi)).toBe(9);
  });
});

describe('légende, séance privée et les 12 épingles', () => {
  const run = { id: 'c', date: '2026-12-09', activityType: 'Course à pied' as const, durationMinutes: 26, distanceKm: 5 };
  const full: AppData = {
    ...data, weeklyGoal: 1, programs: [{ id: 'p', name: 'Full body', startedAt: '2026-11-30' }], activeProgramId: 'p', cardioSessions: [run],
    sessions: [
      session('0', '2026-08-01', [set({ weight: 90 }), set({ exerciseName: 'Développé couché', weight: 60 }), set({ exerciseName: 'Soulevé de terre', weight: 120 })]),
      ...data.sessions,
    ],
  };

  it('les 12 épingles sont calculées', () => {
    const pins = availablePins(full, '2026-12-10');
    expect(pins).toHaveLength(12);
    expect(Object.fromEntries(pins.map((p) => [p[0], p[1]]))).toMatchObject({
      'Semaines d’objectif d’affilée': '2 semaines', 'Total SBD': '290 kg', 'Progression sur 3 mois': 'Squat · +20 kg',
      'Meilleure allure': '5:12 / km sur 5 km', 'Programme en cours': 'Full body · semaine 2',
    });
  });

  it('la légende part, la séance privée est marquée et n’alimente aucune épingle', () => {
    const hidden: AppData = { ...full, sessions: [{ ...full.sessions[2], friendsHidden: true, friendCaption: ' Enfin ! ' }] };
    expect(buildPosts(hidden)[0]).toMatchObject({ visible: false, data: { caption: 'Enfin !' } });
    expect(availablePins(hidden, '2026-12-10').map((p) => p[0])).not.toContain('Meilleur 1RM estimé');
  });
});
