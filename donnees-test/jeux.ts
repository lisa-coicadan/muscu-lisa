// Jeux de données FICTIFS pour l'environnement de test (voir docs/archives/SUIVI-TESTS.md).
// Toutes les dates sont relatives au jour passé en paramètre : régénérer les fichiers le jour
// du test garde les séances « prévues aujourd'hui », le rappel de pesée et le deload actifs.
// Rien ici n'est embarqué dans l'application.
import {
  AppData, BodyWeightLog, CardioSession, Exercise, PlannedSession, Program, SessionCardio, SessionLog, SetLog,
  TrueOneRepMax, WorkoutType, WORKOUT_COLORS,
} from '../src/lib/types';
import { getWeekSets } from '../src/lib/531';
import { getClusterConfig, getMiniSeriesWeight, CLUSTER_PRESETS } from '../src/lib/cluster';
import { getEmomConfig, getEmomWeight } from '../src/lib/emom';
import { getDropSetConfig, getDropSetStage } from '../src/lib/dropset';
import { generateRampPlan } from '../src/lib/oneRepMaxTest';
import { roundWeightSmart } from '../src/lib/weightRounding';
import { buildSessionPlan } from '../src/lib/sessionPlan';

// ------------------------------------------------------------------------------ Outils

function outils(now: Date) {
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const jour = (n: number) => new Date(base + n * 86_400_000).toISOString().split('T')[0];
  const heure = (n: number, h = 17) => base + n * 86_400_000 + h * 3_600_000;
  return { jour, heure };
}

type Extra = Partial<SetLog>;

function serie(ex: Exercise, setNumber: number, reps: number, weight: number, extra: Extra = {}): SetLog {
  return {
    exerciseId: ex.id, exerciseName: ex.name, setNumber, reps, weight, completed: true,
    equipment: ex.equipment, unilateral: ex.unilateral,
    supersetGroupId: ex.supersetGroupId, supersetRole: ex.supersetRole,
    amrap: ex.amrap, ...extra,
  };
}

const repete = (n: number) => Array.from({ length: n }, (_, i) => i);

// Charge d'un exercice « normal » à la i-ème séance (sur n) : monte par paliers jusqu'à la
// charge configurée sur le modèle. Les assistances (négatives) diminuent avec le temps.
function chargeHistorique(finale: number, i: number, n: number): number {
  if (finale === 0) return 0;
  const recul = Math.floor((n - 1 - i) / 2);
  const pas = Math.abs(finale) < 15 ? 1 : 2.5;
  if (finale < 0) return Math.max(-30, finale - recul * pas);
  return Math.max(pas, finale - recul * pas);
}

// ------------------------------------------------------------------ 01 · Jeu complet

export function jeuComplet(now: Date = new Date()): AppData {
  const { jour, heure } = outils(now);

  const programmes: Program[] = [
    { id: 'p-force', name: 'Force 5/3/1' },
    { id: 'p-hyp', name: 'Hypertrophie PPL' },
    { id: 'p-ancien', name: 'Ancien programme' },
    { id: 'p-vide', name: 'Programme vide' },
  ];

  const m531 = (trainingMax: number) => ({ type: '531' as const, trainingMax, currentCycle: 5, currentWeek: 3, increment: 2.5 });

  // --- Séance « Squat lourd »
  const squat: Exercise = { id: 'e-squat', name: 'Squat', sets: 3, reps: 5, equipment: 'barre', method: m531(80) };
  const milCluster: Exercise = {
    id: 'e-mil', name: 'Développé militaire', sets: 4, reps: 2, equipment: 'barre',
    method: { type: 'cluster', trainingMax: 35, numSeries: 3, miniSeries: CLUSTER_PRESETS[0].miniSeries, restMiniSeries: 15, restSeries: 120 },
  };
  const fentes: Exercise = {
    id: 'e-fentes', name: 'Fentes haltères', sets: 3, reps: 10, weight: 14, equipment: 'halteres', unilateral: true,
    reminderNote: 'Garder le buste droit, essayer 16 kg la prochaine fois',
  };
  const legPress: Exercise = { id: 'e-legpress', name: 'Leg press', sets: 4, reps: 12, weight: 100, equipment: 'machine' };
  const mollets: Exercise = { id: 'e-mollets', name: 'Mollets debout', sets: 4, reps: 15, weight: 45, equipment: 'machine' };

  // --- Séance « Bench lourd »
  const bench: Exercise = { id: 'e-bench', name: 'Développé couché', sets: 3, reps: 5, equipment: 'barre', method: m531(50) };
  const rowSS: Exercise = { id: 'e-row-ss', name: 'Rowing barre', sets: 4, reps: 10, weight: 45, equipment: 'barre', supersetGroupId: 'ss-bench', supersetRole: 'A' };
  const curlSS: Exercise = { id: 'e-curl-ss', name: 'Curl haltères', sets: 4, reps: 10, weight: 10, equipment: 'halteres', supersetGroupId: 'ss-bench', supersetRole: 'B', dropSet: { stepPercentage: 0.2, stepReps: 2 } };
  const dcHalteres: Exercise = { id: 'e-dch', name: 'Développé couché haltères', sets: 3, reps: 10, weight: 18, equipment: 'halteres' };
  const milMachine: Exercise = { id: 'e-milm', name: 'Développé militaire machine', sets: 3, reps: 12, weight: 25, equipment: 'machine' };
  const pupitre: Exercise = { id: 'e-pupitre', name: 'Curl pupitre', sets: 3, reps: 10, weight: 15, equipment: 'machine' };

  // --- Séance « Deadlift & tractions »
  const sdt: Exercise = { id: 'e-sdt', name: 'Soulevé de terre', sets: 3, reps: 5, equipment: 'barre', method: m531(100) };
  const tracEmom: Exercise = { id: 'e-trac-emom', name: 'Tractions lestées', sets: 10, reps: 2, method: { type: 'emom', trainingMax: 15, durationMinutes: 8, repsPerMinute: 2 } };
  const hipThrust: Exercise = { id: 'e-hip', name: 'Hip thrust', sets: 4, reps: 2, equipment: 'barre', method: { type: 'cluster', trainingMax: 90 } };
  const facePull: Exercise = { id: 'e-face', name: 'Face pull', sets: 3, reps: 15, weight: 17.5, equipment: 'poulie' };
  const rowUni: Exercise = { id: 'e-row-uni', name: 'Rowing haltères', sets: 3, reps: 10, weight: 20, equipment: 'halteres', unilateral: true };

  // --- Séance « Street lifting »
  const dips: Exercise = { id: 'e-dips', name: 'Dips lestés', sets: 3, reps: 6, weight: 8, dropSet: { stepPercentage: 0.15, stepReps: 2 } };
  const traction: Exercise = { id: 'e-trac', name: 'Tractions lestées', sets: 4, reps: 5, weight: 5 };
  const muscleUp: Exercise = { id: 'e-mu', name: 'Muscle up', sets: 3, reps: 3, weight: 0 };
  const pompes: Exercise = { id: 'e-pompes', name: 'Pompes', sets: 3, reps: 15, weight: 0, amrap: true };
  const tracAssist: Exercise = { id: 'e-trac-assist', name: 'Tractions assistées', sets: 2, reps: 8, weight: -15 };

  // --- Séance longue, avec des variantes de noms
  const longs: Exercise[] = [
    { id: 'e-f1', name: 'Hack Squat', sets: 3, reps: 10, weight: 60, equipment: 'machine' },
    { id: 'e-f2', name: 'Squat pendule', sets: 3, reps: 10, weight: 40, equipment: 'machine' },
    { id: 'e-f3', name: 'Squat smith', sets: 3, reps: 8, weight: 50, equipment: 'smith' },
    { id: 'e-f4', name: 'Dev couché', sets: 3, reps: 8, weight: 35, equipment: 'barre' },
    { id: 'e-f5', name: 'Développé incliné haltères', sets: 3, reps: 10, weight: 14, equipment: 'halteres' },
    { id: 'e-f6', name: 'RDL', sets: 3, reps: 8, weight: 60, equipment: 'barre' },
    { id: 'e-f7', name: 'Leg press unilatéral', sets: 3, reps: 12, weight: 50, equipment: 'machine', unilateral: true },
    { id: 'e-f8', name: 'Élévations latérales haltères assise sur banc incliné', sets: 3, reps: 15, weight: 6, equipment: 'halteres' },
    { id: 'e-f9', name: 'Extension triceps poulie', sets: 3, reps: 12, weight: 20, equipment: 'poulie' },
    { id: 'e-f10', name: 'Bulgarian split squat', sets: 3, reps: 8, weight: 12, equipment: 'halteres', unilateral: true },
    { id: 'e-f11', name: 'Curl poulie', sets: 3, reps: 12, weight: 15, equipment: 'poulie' },
    { id: 'e-f12', name: 'Gainage lesté', sets: 3, reps: 1, weight: 10 },
  ];

  const type = (id: string, name: string, couleur: number, programId: string, exercises: Exercise[], hidden?: boolean): WorkoutType =>
    ({ id, name, color: WORKOUT_COLORS[couleur], programId, exercises, ...(hidden ? { hidden } : {}) });

  const tSquat = type('t-squat', 'Squat lourd', 0, 'p-force', [squat, milCluster, fentes, legPress, mollets]);
  const tBench = type('t-bench', 'Bench lourd', 1, 'p-force', [bench, rowSS, curlSS, dcHalteres, milMachine, pupitre]);
  const tDead = type('t-dead', 'Deadlift & tractions', 2, 'p-force', [sdt, tracEmom, hipThrust, facePull, rowUni]);
  const tStreet = type('t-street', 'Street lifting', 6, 'p-force', [dips, traction, muscleUp, pompes, tracAssist]);
  const tFull = type('t-full', 'Corps entier', 7, 'p-force', longs);
  const tMasquee = type('t-masquee', 'Séance masquée', 3, 'p-force', [{ id: 'e-m1', name: 'Rowing machine', sets: 3, reps: 10, weight: 40, equipment: 'machine' }], true);

  const hPush: Exercise[] = [
    { id: 'e-h1', name: 'Développé couché haltères', sets: 4, reps: 10, weight: 16, equipment: 'halteres' },
    { id: 'e-h2', name: 'Élévations latérales haltères', sets: 3, reps: 15, weight: 5, equipment: 'halteres' },
  ];
  const hPull: Exercise[] = [
    { id: 'e-h3', name: 'Rowing poulie', sets: 4, reps: 10, weight: 40, equipment: 'poulie' },
    { id: 'e-h4', name: 'Curl haltères', sets: 3, reps: 12, weight: 8, equipment: 'halteres' },
  ];
  const hLegs: Exercise[] = [
    { id: 'e-h5', name: 'Squat', sets: 4, reps: 8, weight: 55, equipment: 'barre' },
    { id: 'e-h6', name: 'RDL', sets: 3, reps: 10, weight: 50, equipment: 'barre' },
  ];
  const aPush: Exercise[] = [
    { id: 'e-a1', name: 'dc', sets: 4, reps: 8, weight: 30, equipment: 'barre' },
    { id: 'e-a2', name: 'dev militaire', sets: 3, reps: 10, weight: 20, equipment: 'barre' },
  ];

  const tPush = type('t-push', 'Push', 3, 'p-hyp', hPush, true);
  const tPull = type('t-pull', 'Pull', 4, 'p-hyp', hPull, true);
  const tLegs = type('t-legs', 'Legs', 5, 'p-hyp', hLegs, true);
  const tVieux = type('t-vieux-push', 'Push', 7, 'p-ancien', aPush, true);

  const workoutTypes = [tSquat, tBench, tDead, tStreet, tFull, tMasquee, tPush, tPull, tLegs, tVieux];

  // --- Calendrier d'entraînement : [décalage en jours, type]
  const plan: [number, WorkoutType][] = [];
  for (let d = -420; d <= -310; d += 4) plan.push([d, tVieux]);
  const ppl = [tPush, tPull, tLegs];
  let k = 0;
  // Trou volontaire de trois semaines (vacances) entre J-230 et J-209.
  for (let d = -290; d <= -148; d += [2, 3, 2][k % 3]) {
    if (d < -230 || d > -209) plan.push([d, ppl[k % 3]]);
    k++;
  }
  const force = [tSquat, tBench, tDead, tStreet, tFull];
  k = 0;
  for (let d = -140; d <= -15; d += [2, 2, 3][k % 3]) {
    if (d !== -20) plan.push([d, force[k % 5]]);
    k++;
  }
  plan.push([-20, tBench]);
  plan.push([-13, tSquat], [-12, tFull], [-10, tDead], [-8, tSquat], [-8, tStreet], [-5, tSquat], [-3, tBench], [-1, tStreet]);
  plan.push([-60, tMasquee]);
  plan.sort((a, b) => a[0] - b[0]);

  const total = new Map<string, number>();
  plan.forEach(([, t]) => total.set(t.id, (total.get(t.id) ?? 0) + 1));
  const rang = new Map<string, number>();

  const NOTES: Record<number, string> = {
    [-1]: 'Peu d\'énergie, mais les dips passent bien 💪 À alourdir.',
    [-3]: 'Fatiguée, nuit courte.\nÉpaule droite un peu sensible : à surveiller.',
    [-20]: 'Jour de test au développé couché : 55 kg validé, 57,5 kg raté de justesse.',
    [-60]: 'Séance au nom d\'un type aujourd\'hui masqué.',
    [-310]: 'Dernière séance de l\'ancien programme.',
  };

  // Forme des séances récentes : trois séances faibles sur les cinq dernières (deload
  // proposé) et trois douleurs en deux semaines (pop-up au lancement d'une séance).
  const FORMES: Record<number, Pick<SessionLog, 'feeling' | 'feelingReasons'>> = {
    [-13]: { feeling: 4, feelingReasons: ['recuperation'] },
    [-12]: { feeling: 3 },
    [-10]: { feeling: 2, feelingReasons: ['douleur'] },
    [-8]: { feeling: 5, feelingReasons: ['moral', 'conditions'] },
    [-5]: { feeling: 2, feelingReasons: ['douleur', 'moral'] },
    [-3]: { feeling: 1, feelingReasons: ['recuperation', 'douleur'] },
    [-1]: { feeling: 2, feelingReasons: ['recuperation'] },
  };

  const sessions: SessionLog[] = plan.map(([d, t], index) => {
    const i = rang.get(t.id) ?? 0;
    rang.set(t.id, i + 1);
    const n = total.get(t.id)!;
    const deload = d >= -45 && d <= -39;
    const recent = d >= -13;
    const sets: SetLog[] = [];
    const exerciseDifficulty: Record<string, number> = {};

    t.exercises.forEach(ex => {
      const force1 = ['Squat', 'Développé couché', 'Soulevé de terre', 'Tractions lestées', 'Dips lestés', 'Muscle up'].includes(ex.name);
      const method = ex.method;
      if (method?.type === '531') {
        // La prochaine séance doit être la semaine 3 du cycle 5 : on remonte depuis là.
        const position = 18 - (n - i);
        const week = (((position % 4) + 4) % 4) + 1;
        const cycle = Math.max(1, Math.floor(position / 4) + 1);
        const tm = method.trainingMax - (5 - cycle) * 2.5;
        if (d >= -13) {
          [0.4, 0.6, 0.8].forEach((p, w) => sets.push(serie(ex, w + 1, 5 - w, w === 0 ? 20 : roundWeightSmart(tm * p), { isWarmup: true })));
        }
        getWeekSets(tm, week).forEach((s, j) => {
          const reps = parseInt(s.reps, 10) + (s.reps.endsWith('+') ? i % 3 : 0);
          sets.push(serie(ex, j + 1, reps, s.weight, { rpe: deload ? 5 : 7 + j }));
        });
        if (d === -20) {
          const rpe = [3, 4, 5, 6, 7, 8, 9.5];
          generateRampPlan(55).forEach((r, j) => sets.push(serie(ex, j + 1, r.reps, r.weight, { isTestMax: true, rpe: Math.round(rpe[j]) })));
          // Tentative ratée, volontairement plus lourde que la réussie : elle ne doit jamais
          // devenir un record.
          sets.push(serie(ex, 8, 1, 57.5, { isTestMax: true, rpe: 10, failed: true }));
        }
      } else if (method?.type === 'cluster') {
        const tm = roundWeightSmart(method.trainingMax * (0.85 + 0.15 * ((i + 1) / n)));
        const cfg = getClusterConfig(method);
        let num = 1;
        repete(cfg.numSeries).forEach(() => cfg.miniSeries.forEach(ms =>
          sets.push(serie(ex, num++, ms.reps, getMiniSeriesWeight(tm, ms.percentage)))));
      } else if (method?.type === 'emom') {
        const cfg = getEmomConfig(method);
        const tm = roundWeightSmart(method.trainingMax * (0.7 + 0.3 * ((i + 1) / n)));
        repete(cfg.durationMinutes).forEach(m => sets.push(serie(ex, m + 1, cfg.repsPerMinute, getEmomWeight(tm, cfg.percentage))));
      } else {
        const charge = chargeHistorique(ex.weight ?? 0, i, n);
        let num = 1;
        repete(ex.sets).forEach(j => {
          const reps = ex.amrap ? 14 + (i % 6) - j * 2 : ex.reps;
          const extra: Extra = force1 ? { rpe: deload ? 5 : 7 + Math.min(j, 2) } : {};
          const ancre = serie(ex, num++, reps, charge, extra);
          sets.push(ancre);
          if (ex.dropSet && (ex.supersetGroupId ? true : j === ex.sets - 1)) {
            const cfg = getDropSetConfig(ex.dropSet);
            [1, 2].forEach(stage => {
              const palier = getDropSetStage(charge, reps, stage, cfg);
              if (stage === 2 && ex.supersetGroupId) return;
              sets.push(serie(ex, num++, palier.reps, palier.weight, { dropSetStage: stage, supersetGroupId: ex.supersetGroupId, supersetRole: ex.supersetRole }));
            });
          }
        });
      }
      // RPE par exercice : moyenne des séries pour les mouvements Force, sinon saisi à la main.
      const notes = sets.filter(s => s.exerciseId === ex.id && !s.isWarmup && s.rpe !== undefined).map(s => s.rpe!);
      if (notes.length > 0) exerciseDifficulty[ex.id] = Math.round((notes.reduce((a, b) => a + b, 0) / notes.length) * 10) / 10;
      else exerciseDifficulty[ex.id] = deload ? 4 : 8;
      // Seul « Curl pupitre » a un RPE faible la dernière fois (bannière « augmente la charge »).
      if (ex.id === 'e-pupitre' && d === -3) exerciseDifficulty[ex.id] = 5;
    });

    const programId = t.programId!;
    const duree = d === -12 ? 135 : 45 + ((index * 7) % 35);
    return {
      id: `s-${index}`,
      date: jour(d),
      workoutTypeId: t.id,
      workoutTypeName: t.name,
      programId,
      programName: programmes.find(p => p.id === programId)!.name,
      sets,
      startTime: heure(d, d === -8 && t.id === 't-street' ? 19 : 17),
      endTime: heure(d, d === -8 && t.id === 't-street' ? 19 : 17) + duree * 60_000,
      duration: duree,
      ...(recent ? FORMES[d] : { difficulty: deload ? 4 : 5 + (index % 4) }),
      exerciseDifficulty,
      notes: NOTES[d],
      ...(deload ? { isDeload: true } : {}),
    };
  });

  // --- Cardio
  const cardio: CardioSession[] = [];
  const ajoute = (d: number, c: Omit<CardioSession, 'id' | 'date'>) => cardio.push({ id: `c-${cardio.length}`, date: jour(d), ...c });
  for (let d = -400, i = 0; d <= -18; d += 6, i++) {
    if (i % 4 === 3) ajoute(d, { activityType: 'Vélo', durationMinutes: 40 + (i % 5) * 5, distanceKm: 14 + (i % 5) * 1.5, difficulty: 5 });
    else if (i % 4 === 2) ajoute(d, { activityType: 'Natation', durationMinutes: 36 - (i % 3), distanceKm: 0.8 + (i % 4) * 0.1, difficulty: 6 });
    else {
      const km = 4 + (i % 5) * 0.8;
      ajoute(d, { activityType: 'Course à pied', durationMinutes: Math.round(km * (7 - i / 90) * 4) / 4, distanceKm: Math.round(km * 10) / 10, difficulty: 5 + (i % 4) });
    }
  }
  ajoute(-30, { activityType: 'Hyrox', durationMinutes: 82.25, difficulty: 10, notes: 'Première Hyrox : très dur, très fière du chrono ! 🎉' });
  ajoute(-15, { activityType: 'Autre', customActivityLabel: 'Escalade', durationMinutes: 125, difficulty: 6 });
  ajoute(-13, { activityType: 'Vélo', durationMinutes: 50, distanceKm: 18, difficulty: 5 });
  ajoute(-11, { activityType: 'Natation', durationMinutes: 34, distanceKm: 1, difficulty: 6 });
  ajoute(-9, { activityType: 'Course à pied', durationMinutes: 32, distanceKm: 5, difficulty: 6 });
  ajoute(-8, { activityType: 'Vélo', durationMinutes: 20, distanceKm: 6.5, difficulty: 3 });
  ajoute(-8, { activityType: 'Natation', durationMinutes: 25.5, distanceKm: 0.75, difficulty: 5 });
  ajoute(-6, { activityType: 'Vélo', durationMinutes: 45, difficulty: 4, notes: 'Vélo d\'appartement, distance non relevée.' });
  ajoute(-4, { activityType: 'Natation', durationMinutes: 35.5, distanceKm: 1.2, difficulty: 7 });
  ajoute(-2, { activityType: 'Course à pied', durationMinutes: 31.5, distanceKm: 5.2, feeling: 5, feelingReasons: ['conditions'], notes: 'Meilleure allure du mois.' });
  cardio.sort((a, b) => a.date.localeCompare(b.date));

  // --- Pesées : environ une par mois, la dernière il y a 25 jours (rappel visible)
  const poids = [58.8, 59.2, 59, 59.6, 60.1, 60.4, 60, 60.7, 61.2, 61, 61.5, 61.9, 62.1, 62.4];
  const bodyWeightLogs: BodyWeightLog[] = poids.map((weight, i) => ({ date: jour(-415 + i * 30), weight }));

  // --- Vrais 1RM : toujours la charge totale (poids du corps inclus pour tractions/dips/MU)
  const vrai = (id: string, d: number, exerciseName: string, weight: number): TrueOneRepMax => ({ id, date: jour(d), exerciseName, weight });
  const trueOneRepMaxes = [
    vrai('v1', -200, 'Squat', 75), vrai('v2', -35, 'Squat', 87.5),
    vrai('v3', -210, 'Développé couché', 47.5), vrai('v4', -20, 'Développé couché', 55),
    vrai('v5', -190, 'Soulevé de terre', 95), vrai('v6', -25, 'Soulevé de terre', 112.5),
    vrai('v7', -90, 'Tractions lestées', 72.7), vrai('v8', -40, 'Dips lestés', 84.9),
    vrai('v9', -50, 'Muscle up', 52.1),
  ];

  const prevue = (id: string, d: number, workoutTypeId: string, testMaxMode?: boolean): PlannedSession =>
    ({ id, date: jour(d), workoutTypeId, ...(testMaxMode ? { testMaxMode } : {}) });

  return {
    workoutTypes,
    sessions,
    weeklyGoal: 4,
    setupComplete: true,
    restDuration: 45,
    bodyWeightLogs,
    programs: programmes,
    activeProgramId: 'p-force',
    gender: 'F',
    cardioSessions: cardio,
    cardioWeeklyGoal: 2,
    plannedSessions: [
      prevue('pl-passee', -3, 't-dead'),
      prevue('pl-0', 0, 't-squat', true),
      prevue('pl-2', 2, 't-bench'),
      prevue('pl-5', 5, 't-dead'),
      prevue('pl-9', 9, 't-street', true),
    ],
    trueOneRepMaxes,
    forceExercises: ['Squat', 'Développé couché', 'Soulevé de terre', 'Tractions lestées', 'Dips lestés', 'Muscle up', 'Hip thrust', 'Soulevé sumo'],
    forceExerciseSelectionAcknowledged: true,
    rpeScaleV2: true,
    deload: { lastDeloadCompletedAt: jour(-39) },
  };
}

// ------------------------------------------- 02 · Séance en cours + deload en cours

export function jeuSeanceEnCours(now: Date = new Date()): AppData {
  const { jour } = outils(now);
  const data = jeuComplet(now);
  const bench = data.workoutTypes.find(t => t.id === 't-bench')!;
  const [dc, row, curl, dch, mil, pupitre] = bench.exercises;
  const sets: SetLog[] = [];
  const m = dc.method!;
  // Deload actif : le 5/3/1 est joué en semaine 4.
  getWeekSets(m.trainingMax, 4).forEach((s, j) => sets.push(serie(dc, j + 1, parseInt(s.reps, 10), s.weight, { completed: j < 2 })));
  repete(2).forEach(j => {
    sets.push(serie(row, j + 1, 10, 40, { completed: j === 0 }));
    sets.push(serie(curl, j + 1, 10, 9, { completed: j === 0 }));
    sets.push(serie(curl, j + 2, 8, 7, { completed: j === 0, dropSetStage: 1 }));
  });
  [[dch, 2, 16], [mil, 2, 22.5], [pupitre, 2, 14]].forEach(([ex, n, w]) => {
    const exercice = ex as Exercise;
    repete(n as number).forEach(j => sets.push(serie(exercice, j + 1, exercice.reps, w as number, { completed: false })));
  });

  return {
    ...data,
    bodyWeightLogs: [...data.bodyWeightLogs, { date: jour(-2), weight: 62.6 }],
    plannedSessions: data.plannedSessions!.filter(p => p.date !== jour(0)),
    deload: {
      lastDeloadCompletedAt: jour(-39),
      active: {
        type: 'both', intensity: 'medium', acceptedAt: jour(-1), expiresAt: jour(5),
        pendingWorkoutTypeIds: ['t-squat', 't-bench', 't-dead', 't-street', 't-full'],
      },
    },
    draftSession: {
      workoutTypeId: 't-bench',
      sets,
      startTime: now.getTime() - 35 * 60_000,
      selectedWeeks: { 'e-bench': 4 },
      exerciseDifficulty: { 'e-pupitre': 6 },
    },
  };
}

// ------------------------------------------------------------------ 03 · Cas limites

export function jeuCasLimites(now: Date = new Date()): AppData {
  const { jour, heure } = outils(now);
  const longNom = 'Séance au nom volontairement très long pour vérifier la coupure sur petit écran';
  const programmes: Program[] = [{ id: 'p-lim', name: 'Programme au nom lui aussi très long, bras et jambes compris' }];
  const m531 = (trainingMax: number) => ({ type: '531' as const, trainingMax, currentCycle: 12, currentWeek: 4, increment: 5 });

  const squat: Exercise = { id: 'l-squat', name: 'Squat', sets: 3, reps: 5, equipment: 'barre', method: m531(220) };
  const sdt: Exercise = { id: 'l-sdt', name: 'sdt', sets: 3, reps: 5, equipment: 'barre', method: m531(260) };
  const dips: Exercise = { id: 'l-dips', name: 'Dips lestés', sets: 3, reps: 1, weight: 165 };
  const traction: Exercise = { id: 'l-trac', name: 'pull ups', sets: 3, reps: 8, weight: 0 };
  const interminable: Exercise = { id: 'l-long', name: 'Développé militaire machine convergente prise neutre unilatéral alterné', sets: 3, reps: 12, weight: 1.25, equipment: 'machine', unilateral: true };
  const ssA: Exercise = { id: 'l-a', name: 'Curl barre', sets: 3, reps: 12, weight: 32.5, equipment: 'barre', supersetGroupId: 'ss-lim', supersetRole: 'A', dropSet: {} };
  const ssB: Exercise = { id: 'l-b', name: 'Dips machine assistés', sets: 3, reps: 10, weight: -22.5, equipment: 'machine', supersetGroupId: 'ss-lim', supersetRole: 'B', dropSet: { stepPercentage: 0.25, stepReps: 3 } };
  const vide: Exercise = { id: 'l-vide', name: 'Exercice sans charge', sets: 3, reps: 10 };

  const couleurs = ['Rouge', 'Vert', 'Bleu', 'Ambre', 'Citron', 'Violet'];
  const workoutTypes: WorkoutType[] = [
    { id: 'l-t1', name: longNom, color: WORKOUT_COLORS[0], programId: 'p-lim', exercises: [squat, sdt, dips, traction, interminable] },
    { id: 'l-t2', name: 'Superset et drop sets', color: WORKOUT_COLORS[2], programId: 'p-lim', exercises: [ssA, ssB, vide] },
    { id: 'l-t3', name: 'Séance sans exercice', color: WORKOUT_COLORS[1], programId: 'p-lim', exercises: [] },
    ...couleurs.map((name, i) => ({
      id: `l-c${i}`, name, color: WORKOUT_COLORS[(i + 3) % WORKOUT_COLORS.length], programId: 'p-lim',
      exercises: [{ id: `l-ce${i}`, name: `Exercice ${name.toLowerCase()}`, sets: 1, reps: 10, weight: 10 + i }],
    })),
  ];

  const sessions: SessionLog[] = [];
  const ajoute = (d: number, t: { id: string; name: string }, sets: SetLog[], extra: Partial<SessionLog> = {}) => sessions.push({
    id: `ls-${sessions.length}`, date: jour(d), workoutTypeId: t.id, workoutTypeName: t.name, programId: 'p-lim',
    programName: programmes[0].name, sets, startTime: heure(d, 8 + (sessions.length % 10)), duration: 60, difficulty: 7, ...extra,
  });
  const lourde = (kg: number): SetLog[] => [
    ...repete(5).map(j => serie(squat, j + 1, 10, 180 + kg)),
    ...repete(5).map(j => serie(sdt, j + 1, 8, 210 + kg)),
    serie(dips, 1, 1, 140 + kg * 2.5),
    serie(dips, 2, 1, 170, { completed: false }),
    serie(traction, 1, 8, 0),
    serie(interminable, 1, 12, 1.25),
  ];
  // Séance d'un type supprimé depuis : elle ne doit ni disparaître ni faire planter l'app.
  ajoute(-30, { id: 'l-supprime', name: 'Séance d\'un type supprimé' }, [serie(vide, 1, 10, 20)], { programId: undefined, programName: undefined });
  ajoute(-21, workoutTypes[0], lourde(0));
  ajoute(-14, workoutTypes[0], lourde(5));
  ajoute(-7, workoutTypes[0], lourde(10), {
    notes: 'Note très longue : ' + 'échauffement correct, sensations « bizarres » à la barre, 100 % concentrée. '.repeat(8),
  });
  // Quatre séances le même jour.
  workoutTypes.slice(3, 7).forEach((t, i) => ajoute(-4, t, [serie(t.exercises[0], 1, 10, 10 + i)], { difficulty: i === 0 ? 1 : 10 }));
  ajoute(-2, workoutTypes[1], [
    serie(ssA, 1, 12, 32.5), serie(ssA, 2, 10, 27.5, { dropSetStage: 1 }),
    serie(ssB, 1, 10, -22.5), serie(ssB, 2, 7, -27.5, { dropSetStage: 1 }),
    serie(vide, 1, 10, 0),
  ], { difficulty: undefined, duration: undefined });

  return {
    workoutTypes,
    sessions,
    weeklyGoal: 1,
    setupComplete: true,
    restDuration: 10,
    bodyWeightLogs: [{ date: jour(-40), weight: 113 }, { date: jour(-1), weight: 112.5 }],
    programs: programmes,
    activeProgramId: 'p-lim',
    gender: 'H',
    cardioSessions: [
      { id: 'lc-1', date: jour(-4), activityType: 'Course à pied', durationMinutes: 245.75, distanceKm: 42.195, difficulty: 10, notes: 'Marathon' },
      { id: 'lc-2', date: jour(-4), activityType: 'Autre', durationMinutes: 1, difficulty: 1 },
      { id: 'lc-3', date: jour(-4), activityType: 'Natation', durationMinutes: 0.5, distanceKm: 0.025 },
    ],
    cardioWeeklyGoal: 0,
    plannedSessions: [],
    trueOneRepMaxes: [{ id: 'lv1', date: jour(-10), exerciseName: 'Dips lestés', weight: 277.5 }],
    forceExercises: ['Squat', 'Soulevé de terre', 'Dips lestés', 'Tractions lestées'],
    forceExerciseSelectionAcknowledged: true,
    rpeScaleV2: true,
    deload: { lastDeloadCompletedAt: jour(-5) },
  };
}

// ----------------------------------------------------------------- 04 · Ancien format

// Reproduit une sauvegarde d'avant les programmes : RPE sur 5, 5/3/1 global, aucun champ récent.
export function jeuAncienFormat(now: Date = new Date()): Record<string, unknown> {
  const { jour, heure } = outils(now);
  const types = [
    { id: 'o-squat', name: 'Jambes', color: WORKOUT_COLORS[0], exercises: [{ id: 'o-e1', name: 'squat smith', sets: 3, reps: 8, weight: 40 }] },
    { id: 'o-haut', name: 'Haut du corps', color: WORKOUT_COLORS[1], exercises: [{ id: 'o-e2', name: 'dev militaire', sets: 4, reps: 8, weight: 22.5 }, { id: 'o-e3', name: 'Tractions', sets: 3, reps: 5, weight: 0 }] },
  ];
  // Le dernier RPE vaut 10 (doublé à la main avant la mise à jour) : il doit rester 10 sur 10.
  const rpe = [1, 2, 3, 4, 5, 3, 4, 10];
  const sessions = rpe.map((difficulty, i) => {
    const t = types[i % 2];
    const d = -60 + i * 7;
    return {
      id: `os-${i}`, date: jour(d), workoutTypeId: t.id, workoutTypeName: t.name, startTime: heure(d), duration: 50, difficulty,
      sets: t.exercises.flatMap(ex => [1, 2, 3].map(n => ({
        exerciseId: ex.id, exerciseName: ex.name, setNumber: n, reps: ex.reps, weight: ex.weight, completed: true,
      }))),
    };
  });
  return {
    workoutTypes: types,
    sessions,
    weeklyGoal: 3,
    setupComplete: true,
    restDuration: 90,
    bodyWeightLogs: [],
    fiveThreeOne: { trainingMax: 70, currentCycle: 2, currentWeek: 3, startDate: jour(-90) },
    squatSessionId: 'o-squat',
    plannedSessions: [{ id: 'op-1', date: jour(-2), workoutTypeId: 'o-haut' }],
  };
}

// ------------------------------------------------------------------------ 05 · Début

export function jeuDebut(): AppData {
  return {
    workoutTypes: [
      { id: 'n-a', name: 'Séance A', color: WORKOUT_COLORS[0], programId: 'p-n', exercises: [{ id: 'n-1', name: 'Squat', sets: 3, reps: 5, equipment: 'barre' }, { id: 'n-2', name: 'Pompes', sets: 3, reps: 10 }] },
      { id: 'n-b', name: 'Séance B', color: WORKOUT_COLORS[2], programId: 'p-n', exercises: [{ id: 'n-3', name: 'Développé couché', sets: 3, reps: 5, equipment: 'barre' }] },
    ],
    sessions: [],
    weeklyGoal: 3,
    setupComplete: true,
    restDuration: 90,
    bodyWeightLogs: [],
    programs: [{ id: 'p-n', name: 'Mon premier programme' }],
    activeProgramId: 'p-n',
    cardioSessions: [],
    cardioWeeklyGoal: 2,
    plannedSessions: [],
    trueOneRepMaxes: [],
    forceExercises: [],
    forceExerciseSelectionAcknowledged: true,
    rpeScaleV2: true,
  };
}

// --------------------------------------------------------------------------- Fichiers

const enveloppe = (data: AppData, now: Date) =>
  JSON.stringify({ __app: 'fittrack', __version: 1, exportedAt: now.toISOString(), data }, null, 2);

// ------------------------------------------------------- 08 · Page Statistiques

// Le jeu complet, plus ce que seule la page Statistiques regarde : le prévu gardé au démarrage
// (fait, remplacé, sauté, incomplet) sur les séances des 4 dernières semaines, les plus anciennes
// restant sans, et de l'activité le jour même pour la vue « 1 sem. ».
export function jeuStatistiques(now: Date = new Date()): AppData {
  const { jour, heure } = outils(now);
  const data = jeuComplet(now);

  const modele = data.sessions.filter(s => s.workoutTypeId === 't-squat' && !s.isDeload).slice(-1)[0];
  const aujourdhui: SessionLog = {
    ...modele,
    id: 's-aujourdhui',
    date: jour(0),
    startTime: heure(0, 8),
    endTime: heure(0, 9),
    duration: 60,
    notes: undefined,
    // Un peu plus lourd que la dernière fois : un point vert et un nouveau record.
    sets: modele.sets.map(s => (s.isWarmup ? s : { ...s, weight: s.weight + 2.5 })),
  };

  let rang = 0;
  const sessions = [...data.sessions, aujourdhui].map(s => {
    if (s.date < jour(-27) || s.isDeload || s.sets.some(x => x.isTestMax)) return s;
    const plan = buildSessionPlan(s.sets);
    const cas = rang++ % 4; // 0 tout fait, 1 sauté, 2 remplacé, 3 incomplet
    const dernier = plan[plan.length - 1].exerciseId;
    const sets = s.sets.map(set => {
      if (set.exerciseId !== dernier) return set;
      if (cas === 1) return { ...set, completed: false };
      if (cas === 2) return { ...set, exerciseName: 'Exercice de remplacement' };
      return set;
    });
    if (cas === 3) {
      const i = sets.map(x => x.completed && !x.isWarmup && !x.dropSetStage).lastIndexOf(true);
      sets[i] = { ...sets[i], completed: false };
    }
    return { ...s, plan, sets };
  });

  return {
    ...data,
    sessions,
    experienceMode: 'complete',
    cardioSessions: [
      ...data.cardioSessions!,
      { id: 'c-aujourdhui', date: jour(0), activityType: 'Course à pied', durationMinutes: 30, distanceKm: 5.1, difficulty: 5 },
    ],
  };
}

// ------------------------------------------------------- 09 · Cardio en fin de séance

// Le jeu Statistiques, où une partie des séances de muscu finit par du cardio. Chaque cas à
// regarder a sa séance ; plus on remonte, plus le motif est régulier (courbes et barres).
export function jeuCardioFinDeSeance(now: Date = new Date()): AppData {
  const { jour } = outils(now);
  const data = jeuStatistiques(now);
  type Bloc = Omit<SessionCardio, 'id'>;
  const escaliers = (durationMinutes: number, level?: number): Bloc => ({ machine: 'Escaliers', durationMinutes, ...(level ? { level } : {}) });
  // [jour, type] → cardio. Le cardio est compris dans la durée, sauf pour la séance notée après coup (-10).
  const recents: Record<string, Bloc[]> = {
    '0 t-squat': [escaliers(10, 7)],                                            // +2 min vs dernière ; sous 20 min : hors objectif
    '-1 t-street': [{ machine: 'Tapis', durationMinutes: 25, distanceKm: 3.4 }], // compte dans l'objectif cardio
    '-3 t-bench': [{ machine: 'Rameur', durationMinutes: 8, distanceKm: 2 }],    // distance en mètres
    '-5 t-squat': [escaliers(8, 6)],
    '-8 t-street': [{ machine: 'Tapis', durationMinutes: 12, distanceKm: 1.5 }, escaliers(10)], // deux machines : 22 min
    '-8 t-squat': [escaliers(8)],                                               // sans niveau
    '-10 t-dead': [{ machine: 'Elliptique', durationMinutes: 20, level: 9 }],   // pile 20 min ; durée de séance trop courte
    '-12 t-full': [{ machine: 'Autre', customLabel: 'Corde à sauter', durationMinutes: 5 }], // première fois, nom libre
    // -13 t-squat : aucun cardio
  };
  const motif: (Bloc[] | null)[] = [
    [escaliers(6, 5)], null, [{ machine: 'Vélo', durationMinutes: 15 }], [{ machine: 'Tapis', durationMinutes: 20, distanceKm: 2.6 }], null, [{ machine: 'Rameur', durationMinutes: 6, distanceKm: 1.4 }],
  ];
  const decalage = (date: string) => Math.round((Date.parse(date) - Date.parse(jour(0))) / 86_400_000);
  const sessions = data.sessions.map((s, i) => {
    const d = decalage(s.date);
    const blocs = d >= -13 ? recents[`${d} ${s.workoutTypeId}`] : d >= -120 ? motif[i % motif.length] : null;
    if (!blocs) return s;
    const cardio = blocs.map((b, j) => ({ id: `fin-${j}`, ...b }));
    if (d === -10) return { ...s, cardio, duration: 15, endTime: s.startTime + 15 * 60_000 };
    const minutes = blocs.reduce((n, b) => n + b.durationMinutes, 0);
    return { ...s, cardio, duration: s.duration! + minutes, endTime: s.endTime! + minutes * 60_000 };
  });
  return {
    ...data,
    sessions,
    // « Squat lourd » propose déjà 10 min d'escaliers au démarrage.
    workoutTypes: data.workoutTypes.map(t => (t.id === 't-squat' ? { ...t, cardio: [{ id: 'Escaliers', ...escaliers(10, 7) }] } : t)),
  };
}

export function fichiersDeTest(now: Date = new Date()): Record<string, string> {
  return {
    '01-complet.json': enveloppe(jeuComplet(now), now),
    '02-seance-en-cours-et-deload.json': enveloppe(jeuSeanceEnCours(now), now),
    '03-cas-limites.json': enveloppe(jeuCasLimites(now), now),
    // Format brut, sans enveloppe, comme les toutes premières sauvegardes.
    '04-ancien-format.json': JSON.stringify(jeuAncienFormat(now), null, 2),
    '05-debut-sans-historique.json': enveloppe(jeuDebut(), now),
    '06-fichier-abime.json': '{ “workoutTypes”: [], “sessions”: [] }\n',
    '07-mauvais-fichier.json': '{ "recette": "crêpes", "oeufs": 3 }\n',
    '08-statistiques.json': enveloppe(jeuStatistiques(now), now),
    '09-cardio-fin-de-seance.json': enveloppe(jeuCardioFinDeSeance(now), now),
  };
}
