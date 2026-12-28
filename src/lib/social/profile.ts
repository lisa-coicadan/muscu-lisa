// Le profil que voient mes amis : programme sans les charges, muscles des 30 derniers jours, records, meilleures charges.
import { EQUIPMENT_LABELS, type AppData, type Exercise, type SetLog } from '@/lib/types';
import { getWeekSets } from '@/lib/531';
import { buildExerciseBlocks, flattenBlocks } from '@/lib/superset';
import { getClusterConfig } from '@/lib/cluster';
import { getEmomConfig } from '@/lib/emom';
import { equipmentInDoubt, equipmentKind, likelyEquipment, suggestEquipment } from '@/lib/equipment';
import { detectEquipmentFromName, foldAccents, isBodyweightOptionalExercise, splitEquipmentVariant } from '@/lib/exerciseNormalize';
import { MUSCLES, muscleVolume } from '@/lib/muscles';
import { addDays, comparisonKey, movementLevel, mondayOf } from '@/lib/statsPage';
import { STANDARD_MOVEMENTS, type StandardMovement } from '@/lib/strengthStandards';
import { computeBodyweightAdjustedE1RM, latestBodyWeightLog, resolveBodyWeightAtDate } from '@/lib/tonnage';
import { levelScore, levelNote, loadScore, roughLevel, roughLoad } from './strength';
import type { FriendProgram, Lift, ProgramExercise } from './model';

// Assisté (élastique, machine) : la charge notée aide au lieu de peser, qu'elle ait été saisie en négatif
// (bouton « − ») ou en positif sur un exercice « assisté ».
const HELPED = ['assisté', "à l'élastique", 'à la machine'];
export const isAssisted = (s: SetLog): boolean => {
  const label = splitEquipmentVariant(s.exerciseName).variantLabel ?? '';
  return label === 'assisté' || (s.weight < 0 && isBodyweightOptionalExercise(s.exerciseName))
    || (equipmentKind(s.exerciseName) === 'assist' && (s.equipment === 'elastique' || s.equipment === 'machine' || HELPED.includes(label)));
};

export const activeProgram = (data: AppData) => data.programs?.find((p) => p.id === data.activeProgramId);

export function programWeek(data: AppData, today: string): number {
  const program = activeProgram(data);
  const start = program?.startedAt ?? data.sessions.filter((s) => s.programId === program?.id).map((s) => s.date).sort()[0];
  if (!start) return 1;
  return Math.max(1, Math.round((Date.parse(mondayOf(today)) - Date.parse(mondayOf(start))) / 604800000) + 1);
}

/** « 4 × 6 », « 3 × 30 sec », « 4 × (2+2+2) »… jamais de charge. La méthode est donnée à part. */
function plan(ex: Exercise): string {
  if (ex.method?.type === '531') return getWeekSets(0, ex.method.currentWeek).map((s) => s.reps).join(' / ');
  // Réglée au moment de la séance : les valeurs par défaut ne sont pas son programme.
  if (ex.method?.parametrizeAtSession) return 'réglé en séance';
  if (ex.method?.type === 'cluster') {
    const { numSeries, miniSeries } = getClusterConfig(ex.method);
    return `${numSeries} × (${miniSeries.map((m) => m.reps).join('+')})`;
  }
  if (ex.method?.type === 'emom') {
    const { durationMinutes, repsPerMinute } = getEmomConfig(ex.method);
    return `${durationMinutes} min × ${repsPerMinute} rep${repsPerMinute > 1 ? 's' : ''}`;
  }
  return `${ex.sets} × ${ex.amrap ? 'max' : `${ex.reps}${ex.timed ? ' sec' : ''}`}`;
}

const METHOD_LABELS = { '531': '5/3/1', cluster: 'Cluster', emom: 'EMOM' } as const;

function programExercises(exercises: Exercise[]): ProgramExercise[] {
  const blocks = buildExerciseBlocks(exercises);
  const pair = new Map(blocks.flatMap((b, i) => (b.isSuperset ? b.exerciseIds.map((id) => [id, i] as const) : [])));
  return flattenBlocks(blocks, exercises).map((e) => ({
    name: e.name, plan: plan(e),
    ...(e.method ? { method: METHOD_LABELS[e.method.type] } : {}),
    ...(e.dropSet ? { dropset: true } : {}),
    ...(e.equipment ? { equipment: EQUIPMENT_LABELS[e.equipment] } : {}),
    ...(e.unilateral ? { unilateral: true } : {}),
    ...(pair.has(e.id) ? { superset: pair.get(e.id) } : {}),
  }));
}

export function friendProgram(data: AppData, today: string): FriendProgram | undefined {
  const program = activeProgram(data);
  const sessions = data.workoutTypes.filter((w) => !w.hidden && w.exercises.length && w.programId === program?.id)
    .map((w) => ({ name: w.name, exercises: programExercises(w.exercises) }));
  return program && sessions.length ? { name: program.name, week: programWeek(data, today), sessions } : undefined;
}

/** Séries par muscle sur 30 jours, aujourd'hui compris. Seulement ce qui a travaillé : jamais « pas assez ». */
export function monthMuscles(data: AppData, today: string): Record<string, number> | undefined {
  const from = addDays(today, -29);
  const { sets } = muscleVolume({ ...data, sessions: data.sessions.filter((s) => s.date >= from && s.date <= today) }, today, 'all');
  const worked = MUSCLES.filter((m) => sets[m] > 0);
  return worked.length ? Object.fromEntries(worked.map((m) => [m, sets[m]])) : undefined;
}

export const MAX_LIFTS = 80;
const isStandard = (key: string): key is StandardMovement => (STANDARD_MOVEMENTS as string[]).includes(key);

/**
 * « Qui est le plus fort ? » (choix de Lisa, 28/12/2026) : barre, haltères et poids du corps seulement. Machine, poulie,
 * Smith et élastique changent trop d'une salle à l'autre. Matériel non précisé : écarté, sauf s'il n'y en a qu'un possible.
 */
export function isComparable(key: string): boolean {
  const { base, variantLabel } = splitEquipmentVariant(key);
  if (variantLabel === 'assisté') return false;
  const written = detectEquipmentFromName(key);
  if (written === 'halteres') return true;
  if (written === 'barre') {
    // « Tirage vertical barre » : la barre est accrochée à une poulie.
    const likely = likelyEquipment(base);
    return !likely.length || likely.includes('barre');
  }
  if (written) return false;
  // Mouvements de force sans précision : à la barre (même règle que comparisonKey).
  if (isStandard(key) || isBodyweightOptionalExercise(key)) return true;
  const only = equipmentInDoubt(key) ? undefined : suggestEquipment(key);
  return only === 'barre' || only === 'halteres';
}

// « Curl un bras », « Pistol squat » : le nom le dit, même si la case Unilatéral n'est pas cochée.
const ONE_SIDE = /\b(un|1) (seul )?bras\b|\b(une|1) (seule )?(jambe|main)\b|\b(single|one)[ -](arm|leg)\b|\bpistol\b|\bunijambiste\b/;
// Déjà d'un seul côté par définition : rien à préciser, case cochée ou non.
const ALWAYS_ONE_SIDE = /un bras|concentration|b[uû]cheron/i;
// Rangés avec le squat, le couché ou le soulevé de terre par leur nom, mais faits sur un autre matériel.
const NOT_FREE = /\bguidee?s?\b|\bmultipower\b|\bconvergente?\b|\bbelt squat\b|\btrx\b|\bkettlebells?\b|\btrap[ -]?bar\b|\bhexagonale\b/;

/** Une seule clé par mouvement + matériel + côté, que ce soit coché ou écrit dans le nom. `null` : pas comparable. */
function duelKey(s: SetLog): string | null {
  const name = foldAccents(s.exerciseName);
  if (NOT_FREE.test(name)) return null;
  const full = comparisonKey({ ...s, equipment: s.equipment ?? detectEquipmentFromName(s.exerciseName) });
  let key = full.replace(/( ·)? unilatéral/g, '');
  // « Goblet squat » ne se fait qu'aux haltères : le préciser ne change rien.
  const likely = likelyEquipment(key);
  if (likely.length === 1 && likely[0] === 'halteres') key = key.replace(/ Haltères$/, '');
  if (!isComparable(key)) return null;
  const oneSide = / unilatéral/.test(full) || ONE_SIDE.test(name);
  return oneSide && !ALWAYS_ONE_SIDE.test(key) ? `${key} · unilatéral` : key;
}

/**
 * Ma plus lourde charge par exercice (`lifts`, lue par mes amis), et ma place à gabarit égal (`scores`).
 * `scores` se calcule avec mon poids : il part dans une table que moi seule peux lire, le serveur ne dit que qui est devant.
 */
export function strengthOf(data: AppData): { lifts: Lift[]; scores: Record<string, number> } {
  const weight = latestBodyWeightLog(data.bodyWeightLogs)?.weight;
  const best = new Map<string, { lift: Lift; e1rm: number; times: number; name: string }>();
  for (const session of data.sessions) {
    const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, session.date);
    for (const s of session.sets) {
      if (!s.completed || s.failed || s.isWarmup || s.timed || s.otherMachine || !(s.reps > 0) || isAssisted(s)) continue;
      const key = duelKey(s);
      if (!key) continue;
      if (!(s.weight > 0 || (s.weight === 0 && isBodyweightOptionalExercise(s.exerciseName)))) continue;
      const e1rm = computeBodyweightAdjustedE1RM(s, bw);
      const was = best.get(key);
      if (!was) { best.set(key, { lift: { key, w: s.weight, r: s.reps }, e1rm, times: 1, name: s.exerciseName }); continue; }
      was.times++;
      was.e1rm = Math.max(was.e1rm, e1rm);
      if (s.weight > was.lift.w || (s.weight === was.lift.w && s.reps > was.lift.r)) was.lift = { key, w: s.weight, r: s.reps };
    }
  }
  const scores: Record<string, number> = {};
  const kept = [...best].sort(([a, x], [b, y]) => Number(isStandard(b)) - Number(isStandard(a)) || y.times - x.times).slice(0, MAX_LIFTS);
  const lifts = kept.map(([key, { lift, e1rm, name }]) => {
    if (!weight || !data.gender) return lift;
    if (isStandard(key)) {
      const score = levelScore(data.gender, key, e1rm / weight);
      scores[key] = roughLevel(score);
      const note = levelNote(score);
      const level = movementLevel(data, key);
      return level ? { ...lift, level, note } : { ...lift, note };
    }
    // Pompes, dips entre deux bancs… : le poids du corps fait déjà partie de la charge, on ne compare que le lest.
    const score = isBodyweightOptionalExercise(name) ? null : loadScore(data.gender, weight, name, e1rm, data.muscleChoices);
    if (score !== null) scores[key] = roughLoad(score);
    return lift;
  });
  return { lifts, scores };
}

export type Side = 'me' | 'them' | 'same';
export interface DuelRow { key: string; mine: Lift; theirs: Lift; load: Side; /** À gabarit égal ; absent quand on ne sait pas. */ fair?: Side; /** Avance du plus fort, en %. */ gap?: number }
const side = (n: number): Side => (n > 0 ? 'me' : n < 0 ? 'them' : 'same');

/** Exercices en commun, ceux de force d'abord. `fair` : réponse du serveur (positif : moi, négatif : l'autre, 0 : égalité). */
export function duel(mine: Lift[] = [], theirs: Lift[] = [], fair: Record<string, number> = {}): DuelRow[] {
  const order = (k: string) => { const i = (STANDARD_MOVEMENTS as string[]).indexOf(k); return i < 0 ? 99 : i; };
  // Filtré ici aussi : un ami dont l'app n'est pas à jour envoie encore ses machines.
  return mine.filter((a) => isComparable(a.key)).flatMap((a) => {
    const b = theirs.find((x) => x.key === a.key);
    return b ? [{ key: a.key, mine: a, theirs: b, load: side(a.w - b.w || a.r - b.r), ...(a.key in fair ? { fair: side(fair[a.key]), gap: Math.abs(fair[a.key]) } : {}) }] : [];
  }).sort((a, b) => order(a.key) - order(b.key));
}
