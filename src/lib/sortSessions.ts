// Trier mes anciennes séances (Réglages) : d'abord le matériel qui manque, puis les machines
// mélangées (sortMachines.ts). Un exercice n'apparaît qu'une fois. Aucune charge n'est modifiée.
import type { Exercise, ExerciseEquipment, SessionLog, SetLog, WorkoutType } from './types';
import { equipmentKind, likelyEquipment, suggestEquipment } from './equipment';
import { topSet } from './effort';
import { detectUnilateralFromName, resolveSetVariant, splitEquipmentVariant } from './exerciseNormalize';
import { UNNAMED_EXERCISE } from './freeSession';
import { machineCanDiffer, median, nearLoad } from './otherMachine';
import { machinesToSort, weightGroups, type SortProposal } from './sortMachines';

export interface MissingDay {
  id: string;
  /** La ligne du programme (`SetLog.exerciseId`). */
  exercise: string;
  date: string;
  weight: number;
  reps: number;
  /** La série de travail la plus légère, quand elle est très loin de la plus lourde. */
  low?: number;
  group: number;
}
export interface GroupTags { equipment?: ExerciseEquipment; unilateral: boolean }
export interface SortItem {
  /** Le mouvement, sans son matériel : « Développé couché ». */
  base: string;
  /** Séances sans matériel, de la plus récente à la plus ancienne. */
  missing: MissingDay[];
  /** Ce qu'on propose pour chaque groupe de `missing`. */
  guesses: GroupTags[];
  /** Une fois le matériel connu : les machines à séparer. */
  proposals: SortProposal[];
}

const baseOf = (name: string) => splitEquipmentVariant(name).base;
const oneSided = (s: SetLog) => !!s.unilateral || detectUnilateralFromName(s.exerciseName);

// Une même recherche par nom et étiquettes : reconnaître un nom coûte cher.
function reader() {
  const seen = new Map<string, { base: string; missing: boolean }>();
  return (s: SetLog) => {
    const key = [s.exerciseName, s.equipment ?? '', s.unilateral].join('|');
    let found = seen.get(key);
    if (!found) {
      const asked = s.exerciseName !== UNNAMED_EXERCISE && equipmentKind(s.exerciseName) === 'equipment';
      found = { base: baseOf(s.exerciseName), missing: asked && resolveSetVariant({ ...s, otherMachine: undefined }).equipmentLabel === null };
      seen.set(key, found);
    }
    return found;
  };
}

// Le même mouvement fait deux fois dans la séance (barre puis haltères) : deux lignes.
const missingId = (session: SessionLog, s: SetLog) => `${session.id}|${oneSided(s) ? 1 : 0}|${s.exerciseId}`;

interface VariantDay { session: string; exercise: string; weight: number; reps: number }
/** Sous ce rapport, la version légère n'est pas la même que la lourde (10 et 15 kg, pas 40 et 42,5). */
const CLEARLY_LIGHTER = 0.85;

/**
 * Un exercice noté deux fois dans la même séance (barre, puis haltères) l'a été de deux façons :
 * la lourde et la légère font deux groupes, et chaque autre séance rejoint la plus proche.
 * Sans séance double, on regroupe par charges proches. `heavy` et `light` : ces deux groupes.
 */
export function variantGroups(days: VariantDay[]): { groups: number[]; heavy?: number; light?: number } {
  const bySession = new Map<string, number[]>();
  days.forEach((d, i) => bySession.set(d.session, [...(bySession.get(d.session) ?? []), i]));
  const doubles = [...bySession.values()].filter(own => own.length === 2)
    .map(own => [...own].sort((a, b) => days[b].weight - days[a].weight))
    .filter(([a, b]) => days[b].weight <= days[a].weight * CLEARLY_LIGHTER);
  if (!doubles.length) return { groups: weightGroups(days) };
  // Toujours les deux mêmes lignes du programme : elles disent qui est qui, même si l'une rattrape l'autre.
  const [first, second] = doubles[0].map(i => days[i].exercise);
  const samePair = first !== second && doubles.every(own => own.some(i => days[i].exercise === first) && own.some(i => days[i].exercise === second));
  const sides = doubles.map(own => (samePair && days[own[0]].exercise !== first ? [own[1], own[0]] : own));
  const middle = (side: number) => median(sides.map(own => days[own[side]].weight));
  if (middle(1) > middle(0)) sides.forEach(own => own.reverse());

  const side = new Map<number, number>();
  sides.forEach(([a, b]) => { side.set(a, 0); side.set(b, 1); });
  const range = [...side.keys()].map(i => days[i].weight);
  const gap = (a: number, b: number) => Math.max(a, b) / Math.min(a, b);
  // La dernière charge connue de ce côté-là : une progression ne change pas de groupe.
  const nearest = (which: number, i: number) => days[[...side].filter(([, w]) => w === which).map(([j]) => j).reduce((best, j) => (Math.abs(j - i) < Math.abs(best - i) ? j : best))].weight;
  const start = Math.min(...side.keys());
  const alone = days.map((_, i) => i).filter(i => !side.has(i));
  // Très loin des deux : une troisième façon.
  const far = alone.filter(i => days[i].weight > Math.max(...range) * 2 || days[i].weight < Math.min(...range) / 2);
  const near = alone.filter(i => !far.includes(i));
  // D'abord vers le présent, puis en remontant le temps.
  [...near.filter(i => i > start), ...near.filter(i => i < start).reverse()]
    .forEach(i => {
      // La même ligne du programme, à une charge voisine, la fois d'à côté : même façon.
      const beside = [...side.keys()].filter(j => days[j].exercise === days[i].exercise).sort((a, b) => Math.abs(a - i) - Math.abs(b - i))[0];
      const follows = beside !== undefined && gap(days[i].weight, days[beside].weight) <= 1 / CLEARLY_LIGHTER;
      side.set(i, follows ? side.get(beside)! : gap(days[i].weight, nearest(0, i)) <= gap(days[i].weight, nearest(1, i)) ? 0 : 1);
    });
  weightGroups(far.map(i => days[i])).forEach((g, n) => side.set(far[n], 2 + g));
  // Numérotés dans l'ordre d'apparition.
  const order = [...new Set(days.map((_, i) => side.get(i)!))];
  return { groups: days.map((_, i) => order.indexOf(side.get(i)!)), heavy: order.indexOf(0), light: order.indexOf(1) };
}

/** Les exercices à trier, le plus souvent fait d'abord. */
export function sessionsToSort(sessions: SessionLog[], workoutTypes: WorkoutType[]): SortItem[] {
  const read = reader();
  const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.startTime - b.startTime);
  const missing = new Map<string, (Omit<MissingDay, 'group'> & { unilateral: boolean; name: string; session: string; exercise: string })[]>();
  const known = new Map<string, { weight: number; equipment: ExerciseEquipment }[]>();
  const forgotten = new Set<string>();
  for (const session of ordered) {
    const own = new Map<string, { base: string; sets: SetLog[] }>();
    for (const s of session.sets) {
      // Sans charge, le matériel ne change rien : pas la peine de le demander.
      if (!s.completed || s.timed || !(s.weight > 0) || !(s.reps > 0)) continue;
      const { base, missing: lacks } = read(s);
      if (!lacks) {
        if (s.equipment) known.set(base, [...(known.get(base) ?? []), { weight: s.weight, equipment: s.equipment }]);
        continue;
      }
      if (s.equipmentUnknown) { forgotten.add(base); continue; }
      const key = `${base}|${missingId(session, s)}`;
      if (!own.has(key)) own.set(key, { base, sets: [] });
      own.get(key)!.sets.push(s);
    }
    own.forEach(({ base, sets }) => {
      const top = topSet(sets) ?? sets.reduce((best, s) => (s.weight > best.weight ? s : best));
      const low = Math.min(...sets.filter(s => !s.isWarmup && !s.dropSetStage).map(s => s.weight), top.weight);
      if (!missing.has(base)) missing.set(base, []);
      missing.get(base)!.push({ id: missingId(session, top), date: session.date, weight: top.weight, reps: top.reps, unilateral: oneSided(top), name: top.exerciseName, session: session.id, exercise: top.exerciseId, ...(nearLoad(low, top.weight) ? {} : { low }) });
    });
  }
  // « Je ne sais plus » vaut aussi pour les séances d'après.
  forgotten.forEach(base => missing.delete(base));
  const items = new Map<string, SortItem>();
  missing.forEach((days, base) => {
    // Une jambe et deux jambes ne vont jamais dans le même groupe.
    const sides = [false, true].map(side => days.filter(d => d.unilateral === side));
    const numbers = new Map<string, number>();
    const guesses: GroupTags[] = [];
    let pair: [number, number] | undefined;
    sides.forEach((own, side) => {
      const start = guesses.length;
      const found = variantGroups(own);
      if (side === 0 && found.heavy !== undefined) pair = [found.heavy, found.light!];
      found.groups.forEach((g, i) => {
        numbers.set(own[i].id, start + g);
        guesses[start + g] ??= { equipment: undefined, unilateral: side === 1 };
      });
    });
    guesses.forEach((guess, g) => {
      const last = days.filter(d => numbers.get(d.id) === g).at(-1)!;
      // À ce poids-là, elle a déjà précisé un matériel : sans doute le même.
      const like = (known.get(base) ?? []).filter(k => nearLoad(k.weight, last.weight)).at(-1);
      guess.equipment = like?.equipment ?? suggestEquipment(last.name);
    });
    // Deux façons dans la même séance, même matériel deviné : barre pour la lourde, haltères pour la
    // légère. Pas si elle a déjà précisé un matériel à cette charge précise.
    if (pair && guesses[pair[0]].equipment === guesses[pair[1]].equipment && ['barre', 'halteres'].every(eq => likelyEquipment(base).includes(eq as ExerciseEquipment))) {
      pair.forEach((g, light) => {
        const last = days.filter(d => numbers.get(d.id) === g).at(-1)!;
        const sure = (known.get(base) ?? []).some(k => k.equipment === guesses[g].equipment && Math.abs(k.weight - last.weight) <= 1);
        if (!sure) guesses[g].equipment = light ? 'halteres' : 'barre';
      });
    }
    items.set(base, { base, guesses, proposals: [], missing: days.map(({ id, exercise, date, weight, reps, low }) => ({ id, exercise, date, weight, reps, ...(low ? { low } : {}), group: numbers.get(id)! })).reverse() });
  });
  machinesToSort(sessions, workoutTypes).forEach(p => {
    const base = baseOf(p.set.exerciseName);
    const item = items.get(base);
    if (item) item.proposals.push(p); else items.set(base, { base, missing: [], guesses: [], proposals: [p] });
  });
  const size = (item: SortItem) => item.missing.length + item.proposals.reduce((n, p) => n + p.days.length, 0);
  return [...items.values()].sort((a, b) => size(b) - size(a) || a.base.localeCompare(b.base));
}

/** Les machines à séparer pour un exercice, une fois son matériel connu. */
export const machinesOf = (sessions: SessionLog[], workoutTypes: WorkoutType[], base: string): SortProposal[] =>
  machinesToSort(sessions, workoutTypes).filter(p => baseOf(p.set.exerciseName) === base);

/** Écrit le matériel et le côté de chaque groupe. Un groupe sans matériel choisi ne change pas. */
export function applyTags(sessions: SessionLog[], base: string, groupOf: Record<string, number>, tags: Record<number, GroupTags>): SessionLog[] {
  const read = reader();
  return editMissing(sessions, base, read, (s, id) => {
    const chosen = tags[groupOf[id]];
    if (!chosen?.equipment) return s;
    const next: SetLog = { ...s, equipment: chosen.equipment, unilateral: chosen.unilateral || undefined, equipmentUnknown: undefined };
    // Déjà mise à part : le reste, sauf si le matériel (haltères) ou le côté explique l'écart.
    const explained = !machineCanDiffer(next) || (chosen.unilateral && !oneSided(s));
    return s.otherMachine && explained ? { ...next, otherMachine: undefined, otherMachineGroup: undefined } : next;
  });
}

/** « Je ne sais plus » : l'exercice reste sans précision et n'est plus proposé. */
export const forgetEquipment = (sessions: SessionLog[], base: string): SessionLog[] =>
  editMissing(sessions, base, reader(), s => ({ ...s, equipmentUnknown: true }));

function editMissing(sessions: SessionLog[], base: string, read: ReturnType<typeof reader>, edit: (s: SetLog, id: string) => SetLog): SessionLog[] {
  return sessions.map(session => {
    let changed = false;
    const sets = session.sets.map(s => {
      const found = read(s);
      if (!found.missing || found.base !== base || s.equipmentUnknown) return s;
      const next = edit(s, missingId(session, s));
      if (next !== s) changed = true;
      return next;
    });
    return changed ? { ...session, sets } : session;
  });
}

/** Les exercices du programme sans matériel : sans lui, chaque nouvelle séance serait encore à trier. */
export const programLacks = (workoutTypes: WorkoutType[], base: string): Exercise[] => {
  const read = reader();
  return workoutTypes.flatMap(t => t.exercises).filter(e => {
    const found = read({ exerciseName: e.name, equipment: e.equipment, unilateral: e.unilateral } as SetLog);
    return found.missing && found.base === base;
  });
};

const editProgram = (workoutTypes: WorkoutType[], ids: string[], edit: (e: Exercise) => Exercise): WorkoutType[] =>
  workoutTypes.map(t => (t.exercises.some(e => ids.includes(e.id)) ? { ...t, exercises: t.exercises.map(e => (ids.includes(e.id) ? edit(e) : e)) } : t));

export interface ProgramTags { equipment: ExerciseEquipment; unilateral?: boolean }
/** Écrit le matériel sur ces exercices du programme, par identifiant. Un « Unilatéral » déjà coché y reste. */
export const tagProgram = (workoutTypes: WorkoutType[], tags: Record<string, ProgramTags>): WorkoutType[] =>
  editProgram(workoutTypes, Object.keys(tags), e => ({ ...e, equipment: tags[e.id].equipment, unilateral: tags[e.id].unilateral || e.unilateral }));

/** Annule `tagProgram` : chaque exercice retrouve ce qu'il avait. */
export const untagProgram = (workoutTypes: WorkoutType[], before: Exercise[]): WorkoutType[] =>
  editProgram(workoutTypes, before.map(e => e.id), e => {
    const { equipment, unilateral } = before.find(b => b.id === e.id)!;
    return { ...e, equipment, unilateral };
  });
