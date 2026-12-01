import {
  AppData, WorkoutType, Exercise, Program, SessionLog, SetLog, CardioSession,
  BodyWeightLog, TrueOneRepMax, WORKOUT_COLORS, PlannedSession, Feeling } from './types';
import { getWeekSets, computeNextFiveThreeOneWeekState, FiveThreeOneWeekState } from './531';
import { getClusterConfig, getMiniSeriesWeight } from './cluster';
import { getEmomConfig, getEmomWeight } from './emom';
import { getDropSetStage, getDropSetConfig } from './dropset';
import { roundWeightSmart } from './weightRounding';

// Generates ~1 year of realistic, diversified fake training history (force, hypertrophie,
// 5/3/1, Cluster, EMOM, drop set, superset, cardio) so a recruiter can explore every tab
// (Calendrier/Séance/Stats) without ever touching Lisa's real localStorage data — this
// object is only ever held in React state (see Index.tsx's demo mode), never persisted.
// A fixed seed keeps the dataset identical across visits (consistent screenshots/demo).

function mulberry32(seed: number) {
  let s = seed;
  return function random() {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fmt(d: Date): string {
  return d.toISOString().split('T')[0];
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function pick<T>(rng: () => number, arr: T[]): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

export function generateDemoData(): AppData {
  const rng = mulberry32(20260904);
  const today = new Date();
  today.setHours(18, 0, 0, 0);
  const startDate = addDays(today, -364);
  const WEEKS = 52;
  const HALF = 26; // weeks 0-25: programme Force ; 26-51: programme PPL

  // ---------------------------------------------------------------- Programmes & séances
  const programForce: Program = { id: 'demo-p-force', name: 'Force & Powerlifting' };
  const programPPL: Program = { id: 'demo-p-ppl', name: 'Push Pull Legs' };

  const exSquat: Exercise = {
    id: 'demo-e-squat', name: 'Squat', sets: 3, reps: 5, equipment: 'barre',
    method: { type: '531', trainingMax: 65, currentCycle: 1, currentWeek: 1, increment: 2.5 },
  };
  const exDevMilCluster: Exercise = {
    id: 'demo-e-devmil-cluster', name: 'Développé militaire', sets: 4, reps: 2, equipment: 'barre',
    method: { type: 'cluster', trainingMax: 25, miniSeries: [{ reps: 2, percentage: 0.85 }, { reps: 2, percentage: 0.875 }, { reps: 1, percentage: 0.9 }, { reps: 1, percentage: 0.925 }] },
  };
  const exFentesForce: Exercise = { id: 'demo-e-fentes-force', name: 'Fentes haltères', sets: 3, reps: 10, weight: 16, equipment: 'halteres', unilateral: true };

  const exBench531: Exercise = {
    id: 'demo-e-bench-531', name: 'Développé couché', sets: 3, reps: 5, equipment: 'barre',
    method: { type: '531', trainingMax: 40, currentCycle: 1, currentWeek: 1, increment: 2.5 },
  };
  const exRowSupersetA: Exercise = { id: 'demo-e-row-superset-a', name: 'Rowing barre', sets: 4, reps: 10, weight: 45, equipment: 'barre', supersetGroupId: 'demo-ss-bench', supersetRole: 'A' };
  const exCurlSupersetB: Exercise = { id: 'demo-e-curl-superset-b', name: 'Curl haltères', sets: 4, reps: 10, weight: 12, equipment: 'halteres', supersetGroupId: 'demo-ss-bench', supersetRole: 'B' };

  const exDeadlift531: Exercise = {
    id: 'demo-e-deadlift-531', name: 'Soulevé de terre', sets: 3, reps: 5, equipment: 'barre',
    method: { type: '531', trainingMax: 75, currentCycle: 1, currentWeek: 1, increment: 2.5 },
  };
  const exTractionsEmom: Exercise = {
    id: 'demo-e-tractions-emom', name: 'Tractions lestées', sets: 10, reps: 2,
    method: { type: 'emom', trainingMax: 10, durationMinutes: 10, repsPerMinute: 2 },
  };
  const exFacePullDeadlift: Exercise = { id: 'demo-e-facepull-deadlift', name: 'Face pull', sets: 3, reps: 15, weight: 15, equipment: 'poulie' };

  const typeSquat: WorkoutType = { id: 'demo-t-squat', name: 'Squat Day', color: WORKOUT_COLORS[0], exercises: [exSquat, exDevMilCluster, exFentesForce], programId: programForce.id };
  const typeBench: WorkoutType = { id: 'demo-t-bench', name: 'Bench Day', color: WORKOUT_COLORS[1], exercises: [exBench531, exRowSupersetA, exCurlSupersetB], programId: programForce.id };
  const typeDeadlift: WorkoutType = { id: 'demo-t-deadlift', name: 'Deadlift Day', color: WORKOUT_COLORS[2], exercises: [exDeadlift531, exTractionsEmom, exFacePullDeadlift], programId: programForce.id };

  const exDcHalteresPush: Exercise = { id: 'demo-e-dc-halteres-push', name: 'Développé couché haltères', sets: 4, reps: 10, weight: 16, equipment: 'halteres' };
  const exDevMilMachinePush: Exercise = { id: 'demo-e-devmil-machine-push', name: 'Développé militaire machine', sets: 3, reps: 12, weight: 20, equipment: 'machine' };
  const exElevLatPush: Exercise = { id: 'demo-e-elevlat-push', name: 'Élévations latérales', sets: 3, reps: 15, weight: 6, equipment: 'halteres' };
  const exDipsPush: Exercise = { id: 'demo-e-dips-push', name: 'Dips lestés', sets: 3, reps: 8, weight: 8, dropSet: { stepPercentage: 0.15, stepReps: 2 } };

  const exTractionsPull: Exercise = { id: 'demo-e-tractions-pull', name: 'Tractions lestées', sets: 3, reps: 6, weight: 5, amrap: true };
  const exRowPouliePull: Exercise = { id: 'demo-e-row-poulie-pull', name: 'Rowing poulie', sets: 4, reps: 10, weight: 40, equipment: 'poulie' };
  const exRowHalteresSupersetA: Exercise = { id: 'demo-e-row-halteres-superset-a', name: 'Rowing haltères', sets: 3, reps: 10, weight: 14, equipment: 'halteres', unilateral: true, supersetGroupId: 'demo-ss-pull', supersetRole: 'A' };
  const exCurlPupitreSupersetB: Exercise = { id: 'demo-e-curl-pupitre-superset-b', name: 'Curl pupitre', sets: 3, reps: 10, weight: 12, equipment: 'machine', supersetGroupId: 'demo-ss-pull', supersetRole: 'B' };
  const exFacePullPull: Exercise = { id: 'demo-e-facepull-pull', name: 'Face pull', sets: 3, reps: 15, weight: 15, equipment: 'poulie' };

  const exSquatSmithLegs: Exercise = { id: 'demo-e-squat-smith-legs', name: 'Squat smith', sets: 4, reps: 8, weight: 40, equipment: 'smith' };
  const exLegPressLegs: Exercise = { id: 'demo-e-legpress-legs', name: 'Presse à cuisses', sets: 4, reps: 12, weight: 60, equipment: 'machine' };
  const exFentesLegs: Exercise = { id: 'demo-e-fentes-legs', name: 'Fentes haltères', sets: 3, reps: 10, weight: 10, equipment: 'halteres', unilateral: true };
  const exMolletsLegs: Exercise = { id: 'demo-e-mollets-legs', name: 'Mollets debout', sets: 4, reps: 15, weight: 30, equipment: 'machine' };

  const typePush: WorkoutType = { id: 'demo-t-push', name: 'Push', color: WORKOUT_COLORS[3], exercises: [exDcHalteresPush, exDevMilMachinePush, exElevLatPush, exDipsPush], programId: programPPL.id };
  const typePull: WorkoutType = { id: 'demo-t-pull', name: 'Pull', color: WORKOUT_COLORS[4], exercises: [exTractionsPull, exRowPouliePull, exRowHalteresSupersetA, exCurlPupitreSupersetB, exFacePullPull], programId: programPPL.id };
  const typeLegs: WorkoutType = { id: 'demo-t-legs', name: 'Legs', color: WORKOUT_COLORS[5], exercises: [exSquatSmithLegs, exLegPressLegs, exFentesLegs, exMolletsLegs], programId: programPPL.id };

  const workoutTypes = [typeSquat, typeBench, typeDeadlift, typePush, typePull, typeLegs];

  // ---------------------------------------------------------------- Progressions cibles
  const NORMAL_PROGRESS: Record<string, { start: number; end: number }> = {
    'demo-e-fentes-force': { start: 10, end: 16 },
    'demo-e-row-superset-a': { start: 35, end: 45 },
    'demo-e-curl-superset-b': { start: 8, end: 12 },
    'demo-e-facepull-deadlift': { start: 15, end: 22 },
    'demo-e-dc-halteres-push': { start: 16, end: 22 },
    'demo-e-devmil-machine-push': { start: 20, end: 28 },
    'demo-e-elevlat-push': { start: 6, end: 9 },
    'demo-e-dips-push': { start: 8, end: 16 },
    'demo-e-tractions-pull': { start: 5, end: 12 },
    'demo-e-row-poulie-pull': { start: 40, end: 55 },
    'demo-e-row-halteres-superset-a': { start: 14, end: 20 },
    'demo-e-curl-pupitre-superset-b': { start: 12, end: 18 },
    'demo-e-facepull-pull': { start: 15, end: 22 },
    'demo-e-squat-smith-legs': { start: 40, end: 55 },
    'demo-e-legpress-legs': { start: 60, end: 90 },
    'demo-e-fentes-legs': { start: 10, end: 16 },
    'demo-e-mollets-legs': { start: 30, end: 45 },
  };
  const CLUSTER_EMOM_END_TM: Record<string, number> = {
    'demo-e-devmil-cluster': 33,
    'demo-e-tractions-emom': 18,
  };

  // ---------------------------------------------------------------- Planning des jours
  // Volontairement irrégulier — vraie vie plutôt qu'un métronome parfait : nombre de
  // séances/semaine variable (semaines creuses, semaines chargées), jours aléatoires
  // (parfois deux jours d'affilée, parfois un grand trou), plus quelques coupures de
  // plusieurs semaines (vacances, coup de mou, blessure légère).
  interface TrainingEvent { date: Date; type: WorkoutType }
  const events: TrainingEvent[] = [];
  interface CardioEvent { date: Date }
  const cardioEvents: CardioEvent[] = [];
  const LONG_BREAK_WEEKS = new Set([10, 11, 33, 34, 35]);

  function weekSessionCount(): number {
    const r = rng();
    if (r < 0.08) return 0;
    if (r < 0.22) return 1;
    if (r < 0.45) return 2;
    if (r < 0.75) return 3;
    if (r < 0.92) return 4;
    return 5;
  }
  function weekCardioCount(): number {
    const r = rng();
    if (r < 0.30) return 0;
    if (r < 0.65) return 1;
    if (r < 0.90) return 2;
    return 3;
  }
  function randomDistinctOffsets(n: number): number[] {
    const pool = [0, 1, 2, 3, 4, 5, 6];
    const picked: number[] = [];
    for (let i = 0; i < n && pool.length > 0; i++) {
      const idx = Math.floor(rng() * pool.length);
      picked.push(pool.splice(idx, 1)[0]);
    }
    return picked.sort((a, b) => a - b);
  }

  for (let w = 0; w < WEEKS; w++) {
    if (LONG_BREAK_WEEKS.has(w)) continue;
    const weekStart = addDays(startDate, w * 7);
    const inForceEra = w < HALF;
    const types = inForceEra ? [typeSquat, typeBench, typeDeadlift] : [typePush, typePull, typeLegs];
    const n = weekSessionCount();
    const offsets = randomDistinctOffsets(n);
    const typeStart = Math.floor(rng() * types.length);
    offsets.forEach((off, i) => {
      events.push({ date: addDays(weekStart, off), type: types[(typeStart + i) % types.length] });
    });
    const cardioOffsets = randomDistinctOffsets(weekCardioCount());
    cardioOffsets.forEach(off => cardioEvents.push({ date: addDays(weekStart, off) }));
  }
  events.sort((a, b) => a.date.getTime() - b.date.getTime());
  cardioEvents.sort((a, b) => a.date.getTime() - b.date.getTime());

  // Occurrence index per workout type, dans l'ordre chronologique — sert à interpoler la
  // progression de charge de chaque exercice "normal" sur sa propre séquence de séances.
  const occurrenceCountByType = new Map<string, number>();
  workoutTypes.forEach(t => occurrenceCountByType.set(t.id, events.filter(e => e.type.id === t.id).length));
  const occurrenceIndexByType = new Map<string, number>();

  // ---------------------------------------------------------------- État 5/3/1 par exercice
  const fiveThreeOneState = new Map<string, FiveThreeOneWeekState & { tm: number }>();
  [exSquat, exBench531, exDeadlift531].forEach(e => {
    const m = e.method!;
    if (m.type === '531') fiveThreeOneState.set(e.id, { currentWeek: 1, currentCycle: 1, tm: m.trainingMax });
  });

  // ---------------------------------------------------------------- Génération des sets
  function buildSetLog(exerciseId: string, exerciseName: string, setNumber: number, reps: number, weight: number, opts?: Partial<SetLog>): SetLog {
    return { exerciseId, exerciseName, setNumber, reps, weight, completed: true, ...opts };
  }

  const NOTES_POOL = [
    'Bonne séance, tout est passé facilement.',
    'Fatiguée aujourd\'hui, nuit courte.',
    'Nouvelle sensation de force sur les derniers reps !',
    'Séance rapide, peu de monde à la salle.',
    'Un peu de douleur à l\'épaule, à surveiller.',
    'Motivation au top, très bonne séance.',
    'Séance difficile, je pense enchaîner un deload.',
  ];

  let sessionIndex = 0;
  const sessions: SessionLog[] = events.map(({ date, type }) => {
    const occIndex = occurrenceIndexByType.get(type.id) ?? 0;
    occurrenceIndexByType.set(type.id, occIndex + 1);
    const totalOcc = occurrenceCountByType.get(type.id) ?? 1;
    const progressT = totalOcc > 1 ? occIndex / (totalOcc - 1) : 1;

    const sets: SetLog[] = [];
    let isDeloadSession = false;
    const exerciseDifficulty: Record<string, number> = {};

    type.exercises.forEach(ex => {
      if (ex.method?.type === '531') {
        const state = fiveThreeOneState.get(ex.id)!;
        isDeloadSession = isDeloadSession || state.currentWeek === 4;
        const scheme = getWeekSets(state.tm, state.currentWeek);
        const warmupWeight = roundWeightSmart(state.tm * 0.4);
        sets.push(buildSetLog(ex.id, ex.name, 0, 5, warmupWeight, { isWarmup: true, equipment: ex.equipment }));
        scheme.forEach((s, i) => {
          const base = parseInt(s.reps, 10) || 5;
          const bonus = s.reps.endsWith('+') ? Math.floor(rng() * 3) : 0;
          sets.push(buildSetLog(ex.id, ex.name, i + 1, base + bonus, s.weight, { equipment: ex.equipment }));
        });
        exerciseDifficulty[ex.id] = state.currentWeek === 4 ? 4 + Math.floor(rng() * 2) : 6 + Math.floor(rng() * 4);
        const advance = computeNextFiveThreeOneWeekState(state);
        fiveThreeOneState.set(ex.id, { ...advance, tm: advance.cycleAdvanced ? roundWeightSmart(state.tm + (ex.method!.increment ?? 2.5)) : state.tm });
        return;
      }
      if (ex.method?.type === 'cluster') {
        const endTm = CLUSTER_EMOM_END_TM[ex.id] ?? ex.method.trainingMax;
        const tm = roundWeightSmart(lerp(ex.method.trainingMax, endTm, progressT));
        const cfg = getClusterConfig(ex.method);
        let n = 1;
        for (let series = 0; series < cfg.numSeries; series++) {
          cfg.miniSeries.forEach(ms => {
            sets.push(buildSetLog(ex.id, ex.name, n++, ms.reps, getMiniSeriesWeight(tm, ms.percentage), { equipment: ex.equipment }));
          });
        }
        exerciseDifficulty[ex.id] = 6 + Math.floor(rng() * 3);
        return;
      }
      if (ex.method?.type === 'emom') {
        const endTm = CLUSTER_EMOM_END_TM[ex.id] ?? ex.method.trainingMax;
        const tm = roundWeightSmart(lerp(ex.method.trainingMax, endTm, progressT));
        const cfg = getEmomConfig(ex.method);
        const weight = getEmomWeight(tm, cfg.percentage);
        for (let minute = 1; minute <= cfg.durationMinutes; minute++) {
          sets.push(buildSetLog(ex.id, ex.name, minute, cfg.repsPerMinute, weight));
        }
        exerciseDifficulty[ex.id] = 6 + Math.floor(rng() * 3);
        return;
      }
      // Exercice "normal" (avec ou sans drop set / superset / amrap)
      const range = NORMAL_PROGRESS[ex.id];
      const baseWeight = range ? roundWeightSmart(lerp(range.start, range.end, progressT) + (rng() - 0.5) * (range.start < 20 ? 1 : 2.5)) : (ex.weight ?? 20);
      for (let i = 1; i <= ex.sets; i++) {
        const reps = ex.amrap && i === ex.sets ? ex.reps + Math.floor(rng() * 4) : ex.reps + (rng() < 0.2 ? (rng() < 0.5 ? -1 : 1) : 0);
        sets.push(buildSetLog(ex.id, ex.name, i, reps, baseWeight, {
          equipment: ex.equipment, unilateral: ex.unilateral, amrap: ex.amrap,
          supersetGroupId: ex.supersetGroupId, supersetRole: ex.supersetRole,
        }));
        if (ex.dropSet && i === ex.sets) {
          const dsCfg = getDropSetConfig(ex.dropSet);
          for (let stage = 1; stage <= 2; stage++) {
            const cascade = getDropSetStage(baseWeight, reps, stage, dsCfg);
            sets.push(buildSetLog(ex.id, ex.name, ex.sets + stage, cascade.reps, cascade.weight, { dropSetStage: stage, equipment: ex.equipment }));
          }
        }
      }
      exerciseDifficulty[ex.id] = 6 + Math.floor(rng() * 3);
    });

    // Démonstration du repère "charge basse" (point anormal en couleur sur le graphe
    // combiné 1RM+RPE) — une séance précise où le squat était nettement en dessous de la
    // charge attendue, avec la raison renseignée comme en conditions réelles.
    if (type.id === 'demo-t-squat' && occIndex === Math.floor(totalOcc * 0.6)) {
      const topSquatSet = [...sets].reverse().find(s => s.exerciseId === exSquat.id && !s.isWarmup);
      if (topSquatSet) {
        topSquatSet.weight = roundWeightSmart(topSquatSet.weight * 0.8);
        topSquatSet.lowLoadFlag = { reason: 'fatigue', note: 'Nuit courte, jambes lourdes' };
      }
    }

    const startTime = date.getTime();
    const duration = 45 + Math.floor(rng() * 30);
    // Un seul tirage, pour que le reste de la démo garde les mêmes valeurs.
    const roll = rng();
    const mood: Pick<SessionLog, 'feeling' | 'feelingReasons'> = isDeloadSession ? { feeling: 4, feelingReasons: ['recuperation'] }
      : roll < 0.07 ? { feeling: 2, feelingReasons: ['recuperation'] }
      : roll < 0.12 ? { feeling: 2, feelingReasons: ['moral'] }
      : roll < 0.55 ? { feeling: 3 }
      : roll < 0.85 ? { feeling: 4 }
      : { feeling: 5, feelingReasons: ['moral'] };
    const notes = rng() < 0.18 ? pick(rng, NOTES_POOL) : undefined;
    const program = type.programId === programForce.id ? programForce : programPPL;

    const session: SessionLog = {
      id: `demo-s-${sessionIndex++}`,
      date: fmt(date),
      workoutTypeId: type.id,
      workoutTypeName: type.name,
      programId: program.id,
      programName: program.name,
      sets,
      startTime,
      endTime: startTime + duration * 60000,
      duration,
      ...mood,
      exerciseDifficulty,
      notes,
      isDeload: isDeloadSession,
    };
    return session;
  });

  // Applique l'état final (TM/semaine/cycle 5/3/1, TM Cluster/EMOM) comme configuration
  // courante des exercices — c'est ce que WorkoutTab utilisera pour construire la
  // prochaine séance si le recruteur en démarre une.
  fiveThreeOneState.forEach((state, exId) => {
    const ex = workoutTypes.flatMap(t => t.exercises).find(e => e.id === exId);
    if (ex?.method?.type === '531') {
      ex.method.trainingMax = state.tm;
      ex.method.currentWeek = state.currentWeek;
      ex.method.currentCycle = state.currentCycle;
    }
  });
  [exDevMilCluster, exTractionsEmom].forEach(ex => {
    const endTm = CLUSTER_EMOM_END_TM[ex.id];
    if (ex.method && endTm) ex.method.trainingMax = endTm;
  });
  Object.entries(NORMAL_PROGRESS).forEach(([exId, range]) => {
    const ex = workoutTypes.flatMap(t => t.exercises).find(e => e.id === exId);
    if (ex) ex.weight = range.end;
  });

  // ---------------------------------------------------------------- Cardio
  const cardioSessions: CardioSession[] = cardioEvents.map(({ date }, i) => {
    const isHyrox = i === Math.floor(cardioEvents.length * 0.55);
    if (isHyrox) {
      return {
        id: `demo-c-${i}`, date: fmt(date), activityType: 'Hyrox', durationMinutes: 78,
        feeling: 5, feelingReasons: ['moral'], notes: 'Première Hyrox, hyper dur mais hyper fière du chrono !',
      } satisfies CardioSession;
    }
    const roll = rng();
    if (roll < 0.72) {
      const distanceKm = Math.round((4 + rng() * 5) * 10) / 10;
      const paceMinPerKm = 5.4 + rng() * 1.1;
      return {
        id: `demo-c-${i}`, date: fmt(date), activityType: 'Course à pied',
        durationMinutes: Math.round(distanceKm * paceMinPerKm), distanceKm,
        feeling: (3 + Math.floor(rng() * 3)) as Feeling,
      } satisfies CardioSession;
    }
    if (roll < 0.87) {
      return {
        id: `demo-c-${i}`, date: fmt(date), activityType: 'Vélo',
        durationMinutes: 30 + Math.floor(rng() * 30), distanceKm: Math.round((12 + rng() * 13) * 10) / 10,
        feeling: (3 + Math.floor(rng() * 3)) as Feeling,
      } satisfies CardioSession;
    }
    return {
      id: `demo-c-${i}`, date: fmt(date), activityType: 'Natation',
      durationMinutes: 30 + Math.floor(rng() * 15),
      feeling: (2 + Math.floor(rng() * 3)) as Feeling,
    } satisfies CardioSession;
  });

  // ---------------------------------------------------------------- Poids de corps
  const bodyWeightLogs: BodyWeightLog[] = [];
  for (let m = 0; m <= 12; m++) {
    const d = addDays(startDate, m * 30);
    if (d.getTime() > today.getTime()) break;
    const weight = Math.round((61 + lerp(0, 1.5, m / 12) + (rng() - 0.5)) * 10) / 10;
    bodyWeightLogs.push({ date: fmt(d), weight });
  }

  // ---------------------------------------------------------------- 1RM testés (Records Force)
  const trueOneRepMaxes: TrueOneRepMax[] = [
    { id: 'demo-1rm-squat-1', date: fmt(addDays(startDate, 40)), exerciseName: 'Squat', weight: 72 },
    { id: 'demo-1rm-squat-2', date: fmt(addDays(today, -30)), exerciseName: 'Squat', weight: 92 },
    { id: 'demo-1rm-bench-1', date: fmt(addDays(startDate, 50)), exerciseName: 'Développé couché', weight: 45 },
    { id: 'demo-1rm-bench-2', date: fmt(addDays(today, -25)), exerciseName: 'Développé couché', weight: 57 },
    { id: 'demo-1rm-deadlift-1', date: fmt(addDays(startDate, 45)), exerciseName: 'Soulevé de terre', weight: 82 },
    { id: 'demo-1rm-deadlift-2', date: fmt(addDays(today, -20)), exerciseName: 'Soulevé de terre', weight: 105 },
    { id: 'demo-1rm-tractions-1', date: fmt(addDays(startDate, 200)), exerciseName: 'Tractions lestées', weight: 8 },
    { id: 'demo-1rm-tractions-2', date: fmt(addDays(today, -14)), exerciseName: 'Tractions lestées', weight: 18 },
    { id: 'demo-1rm-dips-1', date: fmt(addDays(startDate, 210)), exerciseName: 'Dips lestés', weight: 15 },
    { id: 'demo-1rm-dips-2', date: fmt(addDays(today, -10)), exerciseName: 'Dips lestés', weight: 28 },
  ];

  // ---------------------------------------------------------------- Séance planifiée à venir
  const plannedSessions: PlannedSession[] = [
    { id: 'demo-planned-1', date: fmt(addDays(today, 2)), workoutTypeId: typePush.id },
  ];

  return {
    workoutTypes,
    sessions,
    weeklyGoal: 4,
    setupComplete: true,
    restDuration: 90,
    bodyWeightLogs,
    programs: [programForce, programPPL],
    activeProgramId: programPPL.id,
    gender: 'F',
    cardioSessions,
    cardioWeeklyGoal: 2,
    plannedSessions,
    trueOneRepMaxes,
    forceExercises: ['Squat', 'Développé couché', 'Soulevé de terre', 'Tractions lestées', 'Dips lestés'],
    forceExerciseSelectionAcknowledged: true,
    rpeScaleV2: true,
    // Un deload récent (~2 semaines) évite que le recruteur tombe, dès l'ouverture de
    // l'onglet Séance, sur la bannière "semaine de récupération recommandée" comptée
    // depuis la toute première séance (~1 an) — pas faux, juste pas le meilleur accueil.
    deload: { lastDeloadCompletedAt: fmt(addDays(today, -18)) },
  };
}
