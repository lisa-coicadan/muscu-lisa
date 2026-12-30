import type { AppData, SessionLog, SetLog } from './types';
import { getClusterConfig } from './cluster';
import { getEmomConfig } from './emom';
import { getWeekSets } from './531';
import { foldAccents, movementName, normalizeExerciseName } from './exerciseNormalize';
import { buildSetMethodResolver } from './setMethod';
import { addDays } from './statsPage';

// Séries par muscle. Règles et tableau : docs/muscles-volume.md.
export const MUSCLES = ['Pectoraux', 'Dos', 'Épaules', 'Biceps', 'Triceps', 'Avant-bras', 'Abdos',
  'Lombaires', 'Fessiers', 'Quadriceps', 'Ischios', 'Adducteurs', 'Mollets'] as const;
export type Muscle = typeof MUSCLES[number];

type Work = [primary: Muscle[], secondary?: Muscle[]];
const squat: Work = [['Quadriceps', 'Fessiers'], ['Ischios', 'Adducteurs']];
const lunge: Work = [['Quadriceps', 'Fessiers']];
const press: Work = [['Pectoraux'], ['Triceps', 'Épaules']];
const pull: Work = [['Dos'], ['Biceps']];
const hipThrust: Work = [['Fessiers'], ['Ischios']];
const hinge: Work = [['Ischios', 'Fessiers'], ['Lombaires']];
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
  'Soulevé de terre': [['Fessiers', 'Ischios'], ['Lombaires', 'Quadriceps']],
  'Soulevé de terre sumo': [['Fessiers', 'Quadriceps', 'Adducteurs'], ['Ischios', 'Lombaires', 'Dos']],
  RDL: hinge, 'Soulevé de terre jambes tendues': hinge,
  'Good morning': [['Ischios', 'Lombaires'], ['Fessiers']],
  'Leg curl': [['Ischios']], 'Nordic curl': [['Ischios']],
  'Hip thrust': hipThrust, 'Glute bridge': hipThrust,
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
  Oiseau: [['Épaules']], 'Face pull': rearDelt,
  'Curl biceps': curl, 'Curl barre EZ': curl,
  'Curl incliné': [['Biceps']], 'Curl pupitre': [['Biceps']], 'Curl concentration': [['Biceps']],
  'Curl marteau': [['Biceps', 'Avant-bras']],
  'Extension triceps': [['Triceps']], 'Extension triceps au-dessus de la tête': [['Triceps']], 'Barre au front': [['Triceps']],
  Crunch: abs, 'Sit-up': abs, 'Reverse crunch': abs, 'Relevé de jambes': abs, 'Relevé de genoux': abs,
  'Roue abdominale': abs, 'Russian twist': abs, 'Dead bug': abs, 'Hollow hold': abs, Planche: abs, 'Planche latérale': abs,
  'Mountain climber': NONE, 'Arraché': NONE, 'Épaulé-jeté': NONE, Burpees: NONE,
  'Farmer walk': [['Avant-bras'], ['Dos', 'Abdos']],
};

// Noms que le classement des exercices ne connaît pas encore (testés avant lui, sans accents).
const EXTRA: [RegExp, Work][] = [
  [/tirage menton/, [['Épaules', 'Dos']]],
  [/curl (des )?poignets?/, [['Avant-bras']]],
  [/thruster/, [['Quadriceps', 'Fessiers', 'Épaules'], ['Triceps']]],
  [/sissy|belt squat/, squat],
  [/\bchaise\b/, [['Quadriceps']]],
  // « à la presse » ou « à la machine » : sans ces règles, les mollets partiraient en Leg press.
  [/^(?=.*\bmollets?\b)(?=.*\b(presse|press|machine)\b)/, [['Mollets']]],
  [/(developpe|press\w*).*\bconvergente?\b|presse (a )?pectora|^machine inclinee$/, press],
  [/^(?!.*\b(curl|triceps|elevations?|oiseau)\b).*\bvis[- ]a[- ]vis\b/, press],
  [/tirage bras tendus?|straight arm|machine (a )?dorsaux/, pull],
  [/extensions? de hanches?(?! arriere)/, hipThrust],
  [/rotation (du )?(buste|tronc)/, abs],
  [/\bbucheron\b/, pull],
  [/l[- ]?sit/, abs],
  [/front lever/, [['Dos', 'Abdos']]],
  [/pallof|wood ?chop/, abs],
  [/kettlebell swing|box jump/, NONE],
];

// Pour un nom inconnu : les muscles écrits dedans, en mots entiers. L'ordre compte : « bas du dos »
// est pris avant « dos ».
const ALIASES: [Muscle, string][] = [
  ['Lombaires', 'bas du dos|erecteurs du rachis|lombaires?'],
  ['Ischios', 'ischios? jambiers?|ischios?|hamstrings?'],
  ['Avant-bras', 'avant bras|grip|poigne'],
  ['Pectoraux', 'pectoraux|pecs?|chest|poitrine'],
  ['Triceps', 'triceps'],
  ['Épaules', 'epaules?|deltoides?|delts'],
  ['Dos', 'dos|dorsaux|dorsal|grand dorsal|lats|trapezes?|rhomboides?'],
  ['Biceps', 'biceps'],
  ['Abdos', 'abdos|abdomen|abdominaux|abdominal|core|obliques'],
  ['Quadriceps', 'quadriceps|quads?'],
  ['Fessiers', 'fessiers?|fesses?|gluteal|glutes?|gluteus'],
  ['Adducteurs', 'adducteurs?|adductors?'],
  ['Mollets', 'mollets?|calf|calves'],
];

function fromWords(folded: string): Work | null {
  let text = ` ${folded.replace(/[^a-z0-9]+/g, ' ')} `;
  const found = ALIASES.filter(([, words]) => {
    const re = new RegExp(` (${words})(?= )`, 'g');
    if (!re.test(text)) return false;
    text = text.replace(re, ' ');
    return true;
  }).map(([m]) => m);
  return found.length ? [found] : null;
}

export const choiceKey = (name: string) => foldAccents(name).trim().replace(/\s+/g, ' ');

/** Muscles d'un exercice : ton choix, sinon le mouvement reconnu, sinon les mots du nom. */
export function musclesOf(exerciseName: string, choices: AppData['muscleChoices'] = {}): Work | null {
  const chosen = choices[choiceKey(exerciseName)];
  if (chosen) return [chosen.p as Muscle[], chosen.s as Muscle[]];
  const folded = foldAccents(exerciseName);
  const extra = EXTRA.find(([re]) => re.test(folded));
  if (extra) return extra[1];
  const movement = movementName(exerciseName);
  return (movement && MOVEMENT_MUSCLES[movement]) || fromWords(folded);
}

/** Tous les noms déjà enregistrés que rien ne permet de classer, toutes périodes confondues. */
export function unknownExercises(data: AppData): string[] {
  const names = new Map<string, string>();
  data.sessions.forEach(s => s.sets.filter(countable).forEach(set => {
    if (!musclesOf(set.exerciseName, data.muscleChoices)) names.set(choiceKey(set.exerciseName), set.exerciseName);
  }));
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

// Mêmes périodes que le filtre du haut de la page : 1 sem, 1 mois, 3 mois, Tout.
export type MusclePeriod = 7 | 30 | 90 | 'all';

export interface MuscleVolume {
  /** Séries par semaine sur la période, arrondies à la demie. */
  sets: Record<Muscle, number>;
  exercises: Record<Muscle, { name: string; sets: number }[]>;
  /** Noms d'exercices non reconnus : jamais ignorés en silence. */
  unknown: string[];
  /** Nombre de semaines d'entraînement qui servent à la moyenne. */
  weeks: number;
}

// Ratée très tôt : moins de la moitié des répétitions prévues.
const countable = (s: SetLog) => s.completed && !s.isWarmup && !s.dropSetStage
  && !(s.failed && (s.reps <= 0 || (!!s.targetReps && s.reps < s.targetReps / 2)));

export function muscleVolume(data: AppData, today: string, days: MusclePeriod): MuscleVolume {
  // Des semaines entières (tranches de 7 jours en remontant depuis aujourd'hui) : 4 ou 13.
  const from = days === 'all' ? '' : addDays(today, -((days === 7 ? 7 : days === 30 ? 28 : 91) - 1));
  const window = data.sessions.filter((s: SessionLog) => s.date >= from && s.date <= today);
  // Seules les semaines où l'on s'est entraîné comptent : une pause, ou un compte tout neuf,
  // ne fait pas baisser la moyenne.
  const trained = new Set(window.filter(s => s.sets.some(countable))
    .map(s => Math.floor((Date.parse(today) - Date.parse(s.date)) / (7 * 86_400_000))));
  const weeks = Math.max(trained.size, 1);

  const methodOf = buildSetMethodResolver(data.workoutTypes);
  const byMuscle = new Map<Muscle, Map<string, number>>(MUSCLES.map(m => [m, new Map()]));
  const unknown = new Set<string>();
  window.forEach(session => session.sets.filter(countable).forEach(set => {
    const work = musclesOf(set.exerciseName, data.muscleChoices);
    if (!work) { unknown.add(set.exerciseName); return; }
    // Cluster : les mini-séries d'une série en valent une ensemble. EMOM : une minute de moins de
    // 4 répétitions vaut une demi-série (2 minutes = 1 série).
    const method = methodOf(set);
    const value = method?.type === 'cluster' ? 1 / getClusterConfig(method).miniSeries.length
      : method?.type === 'emom' && set.reps < 4 ? 0.5 : 1;
    const add = (m: Muscle, n: number) => {
      // « squat » et « Squat » sont le même exercice, comme ailleurs dans les stats.
      const map = byMuscle.get(m)!;
      const name = normalizeExerciseName(set.exerciseName);
      map.set(name, (map.get(name) ?? 0) + n);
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
  return { sets, exercises, unknown: [...unknown].sort((a, b) => a.localeCompare(b)), weeks };
}

/** Séries de cette séance seule par muscle (seulement ceux qui ont travaillé), pour le petit corps du récap. */
export function sessionMuscles(session: SessionLog, data: AppData): Partial<Record<Muscle, number>> {
  const { sets } = muscleVolume({ ...data, sessions: [session] }, session.date, 'all');
  return Object.fromEntries(MUSCLES.filter(m => sets[m] > 0).map(m => [m, sets[m]]));
}

// But choisi pour un muscle. Fourchettes et études : docs/muscles-volume.md, §4. Les mêmes pour tous les
// muscles ; les bornes hautes finissent à la demi-série pour ne laisser aucun trou (4,5 = Maintenir, 10,5 = Progresser).
export const MUSCLE_GOALS = {
  maintain: { label: 'Maintenir', range: [3, 4.5], advice: 'environ 4' },
  grow: { label: 'Progresser', range: [5, 10.5], advice: '5–10' },
  priority: { label: 'Priorité', range: [11, 18.5], advice: '11–18' },
} as const;
export type MuscleGoal = keyof typeof MUSCLE_GOALS;

/** But du muscle ; jamais choisi, ou valeur inconnue : Maintenir (choix de Lisa, 30/12/2026). */
export function muscleGoal(muscle: Muscle, goals: AppData['muscleGoals'] = {}): MuscleGoal {
  const goal = goals[muscle];
  return (Object.keys(MUSCLE_GOALS) as MuscleGoal[]).find(g => g === goal) ?? 'maintain';
}

/** À partir de là, chaque série en plus rapporte moins : une information, pas une erreur. */
export const LOW_RETURN_SETS = 19;

/** Séries par semaine que donne le programme en cours si toutes les séances prévues sont faites :
 *  ses séances tournent, donc chacune revient (objectif ÷ nombre de séances) fois par semaine.
 *  null si le programme n'a aucun exercice. */
export function plannedVolume(data: AppData): MuscleVolume['sets'] | null {
  const types = data.workoutTypes.filter(t => !t.hidden && t.exercises.length
    && (!data.activeProgramId || t.programId === data.activeProgramId));
  if (!types.length) return null;
  const sets = Object.fromEntries(MUSCLES.map(m => [m, 0])) as MuscleVolume['sets'];
  types.forEach(t => t.exercises.forEach(ex => {
    const work = musclesOf(ex.name, data.muscleChoices);
    if (!work) return;
    const method = ex.method;
    let n = ex.sets;
    if (method?.type === '531') n = getWeekSets(method.trainingMax, 1).length;
    else if (method?.type === 'cluster') n = getClusterConfig(method).numSeries;
    else if (method?.type === 'emom') {
      const { durationMinutes, repsPerMinute } = getEmomConfig(method);
      n = durationMinutes * (repsPerMinute < 4 ? 0.5 : 1);
    }
    work[0].forEach(m => { sets[m] += n; });
    work[1]?.forEach(m => { sets[m] += n / 2; });
  }));
  MUSCLES.forEach(m => { sets[m] = Math.round(sets[m] * data.weeklyGoal / types.length * 2) / 2; });
  return sets;
}

/** Les 7 derniers jours ; sans rien dedans, les 7 jours qui finissent à la dernière séance. */
export function lastActiveWeek(data: AppData, today: string): MuscleVolume & { until: string } {
  const now = muscleVolume(data, today, 7);
  if (mostWorked(now.sets).length) return { ...now, until: today };
  const last = data.sessions.filter(s => s.date <= today && s.sets.some(countable))
    .reduce((a, s) => (s.date > a ? s.date : a), '');
  return last ? { ...muscleVolume(data, last, 7), until: last } : { ...now, until: today };
}

/** Muscles les plus travaillés, ex æquo compris ; vide si rien n'a été fait. */
export function mostWorked(sets: MuscleVolume['sets']): Muscle[] {
  const max = Math.max(...MUSCLES.map(m => sets[m]));
  return max > 0 ? MUSCLES.filter(m => sets[m] === max) : [];
}
