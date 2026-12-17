import type { AppData, SessionLog, SetLog } from './types';
import { getClusterConfig } from './cluster';
import { foldAccents, movementName } from './exerciseNormalize';
import { buildSetMethodResolver } from './setMethod';
import { addDays } from './statsPage';

// Séries par muscle. Règles et tableau : docs/muscles-volume.md.
export const MUSCLES = ['Pectoraux', 'Dos', 'Épaules', 'Biceps', 'Triceps', 'Avant-bras', 'Abdos',
  'Lombaires', 'Fessiers', 'Quadriceps', 'Ischios', 'Adducteurs', 'Mollets'] as const;
export type Muscle = typeof MUSCLES[number];

// Muscles surtout travaillés indirectement : objectif réduit de moitié.
const HALF_TARGET: Muscle[] = ['Avant-bras', 'Adducteurs', 'Lombaires', 'Mollets'];

type Work = [primary: Muscle[], secondary?: Muscle[]];
const squat: Work = [['Quadriceps', 'Fessiers'], ['Adducteurs']];
const lunge: Work = [['Quadriceps', 'Fessiers']];
const press: Work = [['Pectoraux'], ['Triceps', 'Épaules']];
const pull: Work = [['Dos'], ['Biceps']];
const rearDelt: Work = [['Épaules', 'Dos']];
const overhead: Work = [['Épaules'], ['Triceps']];
const curl: Work = [['Biceps'], ['Avant-bras']];
const abs: Work = [['Abdos']];
const NONE: Work = [[]];

export const MOVEMENT_MUSCLES: Record<string, Work> = {
  Squat: squat, 'Front Squat': squat, 'Goblet Squat': squat, 'Hack Squat': squat, 'Squat pendule': squat,
  'Squat sauté': [['Quadriceps', 'Fessiers'], ['Mollets']],
  'Leg press': [['Quadriceps'], ['Fessiers']], 'Leg press unilatéral': [['Quadriceps'], ['Fessiers']],
  'Extension de jambes': [['Quadriceps']],
  Fentes: lunge, 'Fentes bulgares': lunge, 'Split Squat': lunge, 'Step-up': lunge,
  'Soulevé de terre': [['Fessiers', 'Ischios', 'Lombaires'], ['Quadriceps']],
  'Soulevé de terre sumo': [['Fessiers', 'Quadriceps', 'Adducteurs'], ['Ischios', 'Lombaires', 'Dos']],
  RDL: [['Ischios', 'Fessiers']], 'Soulevé de terre jambes tendues': [['Ischios', 'Fessiers']],
  'Good morning': [['Ischios', 'Lombaires'], ['Fessiers']],
  'Leg curl': [['Ischios']], 'Nordic curl': [['Ischios']],
  'Hip thrust': [['Fessiers'], ['Ischios']], 'Glute bridge': [['Fessiers'], ['Ischios']],
  'Pull-through': [['Fessiers', 'Ischios']], 'Kickback fessiers': [['Fessiers']],
  Abduction: [['Fessiers']], Adduction: [['Adducteurs']],
  'Mollets debout': [['Mollets']], 'Mollets assis': [['Mollets']],
  'Banc lombaire': [['Lombaires'], ['Fessiers', 'Ischios']],
  'Développé couché': press, 'Développé incliné': press, 'Développé décliné': press, 'Chest press': press,
  Pompes: press, 'Pompes inclinées': press, 'Pompes lestées': press,
  'Pec deck': [['Pectoraux']], 'Écartés': [['Pectoraux'], ['Épaules']],
  'Pompes diamant': [['Triceps', 'Pectoraux'], ['Épaules']],
  'Dips lestés': [['Pectoraux', 'Triceps']], 'Dips entre deux bancs': [['Triceps']],
  'Tractions lestées': pull, 'Tirage vertical': pull, 'Tirage nuque': pull, 'Tirage horizontal': pull,
  Rowing: pull, 'Rowing un bras': pull, 'Rowing T-bar': pull,
  'Muscle up': [['Dos', 'Triceps'], ['Pectoraux', 'Biceps']],
  'Pull-over': [['Dos']], Shrugs: [['Dos']],
  'Développé militaire': overhead, 'Développé Arnold': overhead, 'Pike push-up': overhead,
  'Handstand push-up': [['Épaules'], ['Triceps', 'Abdos']],
  'Élévations latérales': [['Épaules']], 'Élévations frontales': [['Épaules']],
  Oiseau: rearDelt, 'Face pull': rearDelt,
  'Curl biceps': curl, 'Curl barre EZ': curl,
  'Curl incliné': [['Biceps']], 'Curl pupitre': [['Biceps']], 'Curl concentration': [['Biceps']],
  'Curl marteau': [['Biceps', 'Avant-bras']],
  'Extension triceps': [['Triceps']], 'Extension triceps au-dessus de la tête': [['Triceps']], 'Barre au front': [['Triceps']],
  Crunch: abs, 'Sit-up': abs, 'Reverse crunch': abs, 'Relevé de jambes': abs, 'Relevé de genoux': abs,
  'Roue abdominale': abs, 'Russian twist': abs, 'Dead bug': abs, 'Hollow hold': abs, Planche: abs, 'Planche latérale': abs,
  'Mountain climber': NONE, 'Arraché': NONE, 'Épaulé-jeté': NONE, Burpees: NONE,
  'Farmer walk': [['Avant-bras', 'Dos'], ['Abdos']],
};

// Noms que le classement des exercices ne connaît pas encore (testés avant lui, sans accents).
const EXTRA: [RegExp, Work][] = [
  [/tirage menton/, [['Épaules', 'Dos']]],
  [/curl (des )?poignets?/, [['Avant-bras']]],
  [/thruster/, [['Quadriceps', 'Fessiers', 'Épaules'], ['Triceps']]],
  [/sissy|\bchaise\b/, [['Quadriceps']]],
  [/l[- ]?sit/, abs],
  [/front lever/, [['Dos', 'Abdos']]],
  [/pallof|wood ?chop/, abs],
  [/kettlebell swing|box jump/, NONE],
];

export function musclesOf(exerciseName: string): Work | null {
  const folded = foldAccents(exerciseName);
  const extra = EXTRA.find(([re]) => re.test(folded));
  if (extra) return extra[1];
  const movement = movementName(exerciseName);
  return movement ? MOVEMENT_MUSCLES[movement] ?? null : null;
}

export type MusclePeriod = 7 | 30 | 90;

export interface MuscleVolume {
  /** Séries par semaine sur la période, arrondies à la demie. */
  sets: Record<Muscle, number>;
  exercises: Record<Muscle, { name: string; sets: number }[]>;
  /** Noms d'exercices non reconnus : jamais ignorés en silence. */
  unknown: string[];
}

// Ratée très tôt : moins de la moitié des répétitions prévues.
const countable = (s: SetLog) => s.completed && !s.isWarmup && !s.dropSetStage
  && !(s.failed && (s.reps <= 0 || (!!s.targetReps && s.reps < s.targetReps / 2)));

export function muscleVolume(data: AppData, today: string, days: MusclePeriod): MuscleVolume {
  const from = addDays(today, -(days - 1));
  const window = data.sessions.filter((s: SessionLog) => s.date >= from && s.date <= today);
  // Moyenne par semaine ; un historique plus court que la période ne compte que ses semaines.
  const first = data.sessions.reduce((a, s) => (!a || s.date < a ? s.date : a), '');
  const covered = first > from ? (Date.parse(today) - Date.parse(first)) / 86_400_000 + 1 : days;
  const weeks = days === 7 ? 1 : Math.max(covered / 7, 1);

  const methodOf = buildSetMethodResolver(data.workoutTypes);
  const byMuscle = new Map<Muscle, Map<string, number>>(MUSCLES.map(m => [m, new Map()]));
  const unknown = new Set<string>();
  window.forEach(session => session.sets.filter(countable).forEach(set => {
    const work = musclesOf(set.exerciseName);
    if (!work) { unknown.add(set.exerciseName); return; }
    // Un bloc Cluster vaut une série ; en EMOM, deux minutes valent une série.
    const method = methodOf(set);
    const value = method?.type === 'cluster' ? 1 / getClusterConfig(method).miniSeries.length
      : method?.type === 'emom' ? 0.5 : 1;
    const add = (m: Muscle, n: number) => {
      const map = byMuscle.get(m)!;
      map.set(set.exerciseName, (map.get(set.exerciseName) ?? 0) + n);
    };
    work[0].forEach(m => add(m, value));
    work[1]?.forEach(m => add(m, value / 2));
  }));

  const half = (n: number) => Math.round(n * 2) / 2;
  const sets = {} as MuscleVolume['sets'];
  const exercises = {} as MuscleVolume['exercises'];
  MUSCLES.forEach(m => {
    const entries = [...byMuscle.get(m)!.entries()];
    sets[m] = half(entries.reduce((a, [, n]) => a + n, 0) / weeks);
    exercises[m] = entries.map(([name, n]) => ({ name, sets: half(n / weeks) })).sort((a, b) => b.sets - a.sets);
  });
  return { sets, exercises, unknown: [...unknown].sort((a, b) => a.localeCompare(b)) };
}

/** Repère indicatif de séries par semaine, selon le nombre de séances prévues. */
export function muscleTarget(muscle: Muscle, weeklyGoal: number): [number, number] {
  const [lo, hi] = weeklyGoal >= 4 ? [10, 15] : weeklyGoal === 3 ? [8, 12] : [6, 10];
  if (!HALF_TARGET.includes(muscle)) return [lo, hi];
  return [Math.round(lo / 2), Math.round(hi / 2)];
}

/** Muscles les plus travaillés, ex æquo compris ; vide si rien n'a été fait. */
export function mostWorked(sets: MuscleVolume['sets']): Muscle[] {
  const max = Math.max(...MUSCLES.map(m => sets[m]));
  return max > 0 ? MUSCLES.filter(m => sets[m] === max) : [];
}
