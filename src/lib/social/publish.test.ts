import { describe, it, expect } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type SessionLog, type SetLog } from '@/lib/types';
import { buildPosts, buildStats, sessionPost, setLines } from './publish';
import { daysSinceLast, periodEntries, periodRange, periodsBack, type SocialModel } from './model';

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
  it('l\'icône et la couleur de profil sont publiées, et absentes quand rien n\'est choisi', () => {
    expect(buildStats({ ...data, profileIcon: 'bear', profileColor: 'red' })).toMatchObject({ icon: 'bear', iconColor: 'red' });
    expect(Object.keys(buildStats(data))).not.toContain('icon');
  });

  it('compte les séries faites, sans compter un palier de dropset comme une série à part', () => {
    const session = { ...data.sessions[1], sets: [set(), set(), set({ completed: false }), set({ reps: 8, weight: 60 }), set({ reps: 6, weight: 40, dropSetStage: 1 })] };
    expect(sessionPost(session, { ...data, sessions: [session] }).sets).toBe(3);
  });

  it('jamais de notes, ressenti, RPE ni poids du corps', () => {
    const text = JSON.stringify([buildPosts(data), buildStats(data)]);
    expect(text).not.toMatch(/genou|fragile|feeling|difficulty|rpe|61\.7|61,7/i);
  });

  it('séries regroupées, ratés ignorés, gain et record comparés à la fois d’avant', () => {
    const post = sessionPost(data.sessions[1], data);
    expect(post.blocks![0].items[0]).toMatchObject({ lines: ['2 × 5 reps à 110 kg'], pct: 9.9, record: true });
    expect(post).toMatchObject({ tonnage: 1100, record: 'Squat', compare: { verdict: 'better', rm: 9.9 } });
  });

  it('séance de deload : dite aux amis, sans comparaison avec une séance normale', () => {
    const light = { ...session('3', '2026-12-15', [set({ weight: 90 })]), isDeload: true };
    const post = sessionPost(light, { ...data, sessions: [...data.sessions, light] });
    expect(post).toMatchObject({ deload: true, compare: null });
    expect(post.blocks![0].items[0].pct).toBeUndefined();
    expect(sessionPost(data.sessions[1], data)).not.toHaveProperty('deload');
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
    // Le dimanche soir appartient encore à la semaine ; le lundi à minuit en commence une nouvelle.
    expect(periodRange('week', new Date(2026, 11, 20, 23, 59))).toEqual(['2026-12-14', '2026-12-20']);
    expect(periodRange('week', new Date(2026, 11, 21, 0, 0))).toEqual(['2026-12-21', '2026-12-27']);
    expect(periodRange('last', jeudi)).toEqual(['2026-12-07', '2026-12-13']);
    expect(periodRange('month', jeudi)).toEqual(['2026-12-01', '2026-12-31']);
    expect(periodRange('lastMonth', jeudi)).toEqual(['2026-11-01', '2026-11-30']);
    expect(periodRange('lastMonth', new Date(2027, 0, 5))).toEqual(['2026-12-01', '2026-12-31']);
    // Plusieurs périodes en arrière
    expect(periodRange({ unit: 'week', ago: 3 }, jeudi)).toEqual(periodRange({ unit: 'week', ago: 0 }, new Date(jeudi.getTime() - 21 * 86400000)));
    expect(periodRange({ unit: 'month', ago: 13 }, new Date(2027, 0, 5))).toEqual(['2025-12-01', '2025-12-31']);
    expect(daysSinceLast({ id: 'a', name: 'a', friendCount: 0, relation: 'me', stats: buildStats(data) }, jeudi)).toBe(9);
  });
});

describe('légende', () => {
  const run = { id: 'c', date: '2026-12-09', activityType: 'Course à pied' as const, durationMinutes: 26, distanceKm: 5 };
  const full: AppData = {
    ...data, weeklyGoal: 1, programs: [{ id: 'p', name: 'Full body', startedAt: '2026-11-30' }], activeProgramId: 'p', cardioSessions: [run],
    sessions: [
      session('0', '2026-08-01', [set({ weight: 90 }), set({ exerciseName: 'Développé couché', weight: 60 }), set({ exerciseName: 'Soulevé de terre', weight: 120 })]),
      ...data.sessions,
    ],
  };

  it('la légende part avec la séance, pas la note', () => {
    const one: AppData = { ...full, sessions: [{ ...full.sessions[2], notes: 'secret', friendCaption: ' Enfin ! ' }] };
    expect(buildPosts(one)[0]).toMatchObject({ data: { caption: 'Enfin !' } });
    expect(JSON.stringify(buildPosts(one))).not.toContain('secret');
  });

  it('cardio : même règle, la légende part et jamais la note', () => {
    const one: AppData = { ...full, sessions: [], cardioSessions: [{ ...run, notes: 'secret', friendCaption: ' Au soleil ' }] };
    expect(buildPosts(one)[0]).toMatchObject({ data: { kind: 'c', caption: 'Au soleil' } });
    expect(JSON.stringify(buildPosts(one))).not.toContain('secret');
  });
});

describe('ce qui n’a pas été fait, côté amis', () => {
  it('envoie des nombres, jamais le nom ni les répétitions de l’exercice sauté', () => {
    const one = { ...session('z', '2026-12-09', [set({})]), plan: [
      { exerciseId: set({}).exerciseId, name: 'Squat', reps: [5, 5] }, { exerciseId: 'x', name: 'Mollets secrets', reps: [15] },
    ] };
    const post = buildPosts({ ...data, sessions: [one] })[0].data;
    expect(post.skipped).toBe(1);
    expect(post.blocks?.[0].items[0].missed).toBe(1);
    expect(JSON.stringify(post)).not.toContain('Mollets secrets');
  });

  it('périodes disponibles : jusqu’à la plus ancienne séance de moi et de mes amis', () => {
    const now = new Date(2026, 11, 17); // jeudi
    const model = (d: string): SocialModel => ({ me: 'a', posts: [], notes: [], people: [
      { id: 'a', name: 'Moi', friendCount: 0, relation: 'me', stats: { muscuGoal: 3, cardioGoal: 0, sessions: 1, tonnage: 0, distanceKm: 0, pins: [], done: [{ d, k: 'm' }] } },
      { id: 'b', name: 'Sam', friendCount: 0, relation: 'friend', stats: { muscuGoal: 3, cardioGoal: 0, sessions: 0, tonnage: 0, distanceKm: 0, pins: [], done: [] } },
    ] });
    expect(periodsBack(model('2026-12-15'), 'week', now)).toBe(0);
    expect(periodsBack(model('2026-12-08'), 'week', now)).toBe(1);
    expect(periodsBack(model('2026-11-02'), 'week', now)).toBe(6);
    expect(periodsBack(model('2026-12-02'), 'month', now)).toBe(0);
    expect(periodsBack(model('2026-09-20'), 'month', now)).toBe(3);
  });
});

describe('classement : personne avant son arrivée', () => {
  const stats = (joined: string | undefined, days: string[]) => ({ ...buildStats(data), muscuGoal: 3, cardioGoal: 0, joined, done: days.map((d) => ({ d, k: 'm' as const })) });
  const model = (a: ReturnType<typeof stats>) => ({
    me: 'me', posts: [], notes: [],
    people: [
      { id: 'me', name: 'Moi', friendCount: 1, relation: 'me' as const, stats: stats('2026-01-01', ['2026-12-01']) },
      { id: 'a', name: 'Arrivé tard', friendCount: 1, relation: 'friend' as const, stats: a },
    ],
  });
  const now = new Date(2026, 11, 17);
  it('absent des semaines d’avant son compte, présent dès la semaine de sa première séance', () => {
    const m = model(stats('2026-12-15', ['2026-12-16']));
    expect(periodEntries(m, 'last', now).map((e) => e.id)).toEqual(['me']);
    expect(periodEntries(m, 'week', now).map((e) => e.id)).toEqual(['me', 'a']);
  });
  it('la date la plus ancienne compte : une séance plus vieille que le compte le fait apparaître', () => {
    const m = model(stats('2026-12-15', ['2026-12-08']));
    expect(periodEntries(m, 'last', now).map((e) => e.id)).toEqual(['me', 'a']);
  });
  it('arrivée inconnue : la personne reste', () => {
    expect(periodEntries(model(stats(undefined, [])), 'last', now).map((e) => e.id)).toEqual(['me', 'a']);
  });
});

describe('muscles travaillés, partagés avec la séance', () => {
  it('la séance publiée porte les muscles de CETTE séance seulement', () => {
    const post = sessionPost(data.sessions[1], data);
    expect(post.muscles?.Quadriceps).toBeGreaterThan(0);
    expect(post.female).toBe(false);
    expect(post.muscles?.Pectoraux).toBeUndefined();
  });
  it('rien d’ajouté quand aucun muscle n’est reconnu', () => {
    const odd = session('9', '2026-12-09', [set({ exerciseName: 'Truc inconnu xyz' })]);
    expect(sessionPost(odd, { ...data, sessions: [odd] }).muscles).toBeUndefined();
  });
});

describe('séances prévues partagées', () => {
  const planned: AppData = { ...data, plannedSessions: [
    { id: 'p1', date: '2026-12-10', workoutTypeId: 'w', notes: 'secret' },
    { id: 'p2', date: '2026-12-11', workoutTypeId: '', cardio: { activityType: 'Course à pied', distanceKm: 12 } },
    { id: 'p3', date: '2026-12-01', workoutTypeId: 'w' },
  ] as unknown as AppData['plannedSessions'] };

  it('seulement le jour, et muscu ou cardio : jamais le nom ni une note', () => {
    const shared = buildStats(planned, undefined, '2026-12-09').planned!;
    expect(shared.map((p) => p.d)).toEqual(['2026-12-10', '2026-12-11']);
    expect(shared.map((p) => p.k)).toEqual(['m', 'c']);
    expect(JSON.stringify(shared)).not.toMatch(/secret|Jambes|"w"|12[^-]*km|distance/);
  });
  it('réglage « masquer » : rien ne part', () => {
    expect(JSON.stringify(buildStats({ ...planned, hidePlanned: true }, undefined, '2026-12-09'))).not.toMatch(/planned|2026-12-10/);
  });
});
