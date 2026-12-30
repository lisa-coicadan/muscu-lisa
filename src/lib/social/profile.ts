// Le profil que voient mes amis : programme sans les charges, muscles des 30 derniers jours, records, meilleures charges.
import { calculate1RM, EQUIPMENT_LABELS, type AppData, type Exercise, type SetLog } from '@/lib/types';
import { getWeekSets } from '@/lib/531';
import { buildExerciseBlocks, flattenBlocks } from '@/lib/superset';
import { getClusterConfig } from '@/lib/cluster';
import { getEmomConfig } from '@/lib/emom';
import { equipmentInDoubt, equipmentKind, likelyEquipment, suggestEquipment } from '@/lib/equipment';
import { bodyweightTonnageFraction, detectEquipmentFromName, foldAccents, isBodyweightOptionalExercise, splitEquipmentVariant } from '@/lib/exerciseNormalize';
import { MUSCLES, muscleVolume } from '@/lib/muscles';
import { addDays, comparisonKey, mondayOf } from '@/lib/statsPage';
import { STANDARD_MOVEMENTS, type StandardMovement } from '@/lib/strengthStandards';
import { resolveBodyWeightAtDate } from '@/lib/tonnage';
import { fairScore, roughLoad } from './strength';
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
 * « Qui est le plus fort ? » (choix de Lisa, 28/12/2026) : barre, Smith (barre vide comptée 10 kg), haltères et poids du corps.
 * Machine, poulie et élastique changent trop d'une salle à l'autre. Matériel non précisé : écarté, sauf s'il n'y en a qu'un possible.
 */
export function isComparable(key: string): boolean {
  const { base, variantLabel } = splitEquipmentVariant(key);
  if (variantLabel === 'assisté') return false;
  const written = detectEquipmentFromName(key);
  if (written === 'smith') return !key.includes('Autre Smith');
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
// « Barre guidée » : une Smith.
const GUIDED = /\bguidee?s?\b|\bmultipower\b/;
const NOT_FREE = /\bconvergente?\b|\bbelt squat\b|\baustraliennes?\b|\btrx\b|\bkettlebells?\b|\btrap[ -]?bar\b|\bhexagonale\b/;

/** Une seule clé par mouvement + matériel + côté, que ce soit coché ou écrit dans le nom. `null` : pas comparable. */
function duelKey(s: SetLog): string | null {
  const name = foldAccents(s.exerciseName);
  if (NOT_FREE.test(name)) return null;
  // Tractions, dips, pompes : une seule ligne, avec lest, sans rien ou avec aide. Seule la charge change.
  const full = isBodyweightOptionalExercise(s.exerciseName) ? `${splitEquipmentVariant(s.exerciseName).base}${s.unilateral ? ' · unilatéral' : ''}`
    : comparisonKey({ ...s, equipment: GUIDED.test(name) ? 'smith' : s.equipment ?? detectEquipmentFromName(s.exerciseName) });
  let key = full.replace(/( ·)? unilatéral/g, '');
  // « Goblet squat » ne se fait qu'aux haltères : le préciser ne change rien.
  const likely = likelyEquipment(key);
  if (likely.length === 1 && likely[0] === 'halteres') key = key.replace(/ Haltères$/, '');
  if (!isComparable(key)) return null;
  const oneSide = / unilatéral/.test(full) || ONE_SIDE.test(name);
  return oneSide && !ALWAYS_ONE_SIDE.test(key) ? `${key} · unilatéral` : key;
}

/** Au-delà, un 1RM estimé grimpe trop vite (20 répétitions à 60 kg ne valent pas 100 kg). Au poids du corps, tout compte. */
const MAX_REPS = 12;

/**
 * Ma plus lourde charge par exercice (`lifts`, lue par mes amis), et ma place à gabarit égal (`scores`).
 * `scores` se calcule avec mon poids : il part dans une table que moi seule peux lire, le serveur ne dit que qui est devant.
 * Aidé (élastique, machine) : la charge est négative, « −20 kg » porte 20 kg de moins que le corps.
 */
export function strengthOf(data: AppData): { lifts: Lift[]; scores: Record<string, number>; /** Ma meilleure note rapportée à celle de la charge affichée (60 kg × 12 vaut mieux que 70 kg × 1) : reste sur ce téléphone. */ boost: Record<string, number> } {
  const best = new Map<string, { lift: Lift; own: number; score: number; top: { w: number; r: number }; times: number }>();
  for (const session of data.sessions) {
    const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, session.date);
    for (const s of session.sets) {
      if (!s.completed || s.failed || s.isWarmup || s.timed || s.otherMachine || !(s.reps > 0)) continue;
      const body = isBodyweightOptionalExercise(s.exerciseName);
      const helped = isAssisted(s);
      // Pompes à l'élastique ou à la machine : impossible de savoir si ça aide ou si ça freine.
      if (body && equipmentKind(s.exerciseName) !== 'assist' && ['elastique', 'machine', 'poulie', 'smith'].includes(s.equipment ?? detectEquipmentFromName(s.exerciseName) ?? '')) continue;
      // Aide non chiffrée : impossible de savoir ce qui a été soulevé.
      if (helped && !s.weight) continue;
      const w = helped ? -Math.abs(s.weight) : s.weight;
      if (!body && !(w > 0)) continue;
      const key = duelKey(s);
      if (!key) continue;
      const total = body ? (bw ?? 0) * bodyweightTonnageFraction(s.exerciseName) + w : w;
      const score = (bw && data.gender && fairScore(data.gender, bw, s.exerciseName, calculate1RM(total, body ? s.reps : Math.min(s.reps, MAX_REPS)), data.muscleChoices, / Smith\b/.test(key) ? 'smith' : undefined)) || 0;
      const was = best.get(key);
      if (!was) { best.set(key, { lift: { key, w, r: s.reps }, own: score, score, top: { w, r: s.reps }, times: 1 }); continue; }
      was.times++;
      if (score > was.score) { was.score = score; was.top = { w, r: s.reps }; }
      if (w > was.lift.w || (w === was.lift.w && s.reps > was.lift.r)) { was.lift = { key, w, r: s.reps }; was.own = score; }
    }
  }
  const kept = [...best].sort(([a, x], [b, y]) => Number(isStandard(b)) - Number(isStandard(a)) || y.times - x.times).slice(0, MAX_LIFTS);
  return {
    lifts: kept.map(([, { lift, top, own, score }]) => (score > own ? { ...lift, top } : lift)),
    scores: Object.fromEntries(kept.filter(([, x]) => x.score > 0).map(([key, x]) => [key, roughLoad(x.score)])),
    boost: Object.fromEntries(kept.filter(([, x]) => x.own > 0).map(([key, x]) => [key, x.score / x.own])),
  };
}

/** Le mouvement sans matériel ni côté : « Curl biceps Haltères · unilatéral » donne « Curl biceps ». */
const movementOf = (key: string) => splitEquipmentVariant(key).base.replace(/( ·)? unilatéral$/, '');
/** Mes exercices sans matériel (`unsorted`) que mon ami fait aussi : les préciser permettrait de les comparer. */
export const toSpecify = (unsorted: string[] = [], mine: Lift[] = [], theirs: Lift[] = []): string[] => {
  const known = new Set(theirs.filter((l) => isComparable(l.key)).map((l) => movementOf(l.key)));
  // Déjà comparé, ou compté à la barre sans précision (squat, couché, soulevé de terre) : rien à demander.
  const done = new Set(duel(mine, theirs).map((r) => movementOf(r.key)));
  return [...new Set(unsorted.map(movementOf))].filter((m) => known.has(m) && !done.has(m) && !isComparable(m));
};

/** Dans la réponse du serveur, à côté des exercices : qui est le plus lourd, jamais de combien. */
export const WEIGHT_KEY = '_poids';
/** Tranche de poids de l'ami, de 10 en 10 : sert au calcul des tractions, dips et pompes, jamais affichée. */
export const CLASS_KEY = '_tranche';
/**
 * Ma tranche de poids, de 10 en 10 (57 kg : 50), jamais le poids : le serveur répond « plus lourde », « plus légère » ou « pareille ».
 * Volontairement large : même en changeant son propre poids pour tâtonner, un ami n'apprend que la tranche.
 */
export const weightClass = (kg?: number | null): Record<string, number> => (kg > 0 ? { [WEIGHT_KEY]: Math.floor(kg / 10) * 10 } : {});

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
