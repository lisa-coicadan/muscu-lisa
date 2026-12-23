// Trier mes anciennes séances (Réglages) : d'abord le matériel qui manque, puis les machines
// mélangées (sortMachines.ts). Un exercice n'apparaît qu'une fois. Aucune charge n'est modifiée.
import type { Exercise, ExerciseEquipment, SessionLog, SetLog, WorkoutType } from './types';
import { equipmentKind, suggestEquipment } from './equipment';
import { topSet } from './effort';
import { detectUnilateralFromName, resolveSetVariant, splitEquipmentVariant } from './exerciseNormalize';
import { UNNAMED_EXERCISE } from './freeSession';
import { machineCanDiffer, nearLoad } from './otherMachine';
import { machinesToSort, weightGroups, type SortProposal } from './sortMachines';

export interface MissingDay {
  id: string;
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

/** Les exercices à trier, le plus souvent fait d'abord. */
export function sessionsToSort(sessions: SessionLog[], workoutTypes: WorkoutType[]): SortItem[] {
  const read = reader();
  const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.startTime - b.startTime);
  const missing = new Map<string, (Omit<MissingDay, 'group'> & { unilateral: boolean; name: string })[]>();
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
      missing.get(base)!.push({ id: missingId(session, top), date: session.date, weight: top.weight, reps: top.reps, unilateral: oneSided(top), name: top.exerciseName, ...(nearLoad(low, top.weight) ? {} : { low }) });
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
    sides.forEach((own, side) => {
      const start = guesses.length;
      weightGroups(own).forEach((g, i) => {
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
    items.set(base, { base, guesses, proposals: [], missing: days.map(({ id, date, weight, reps, low }) => ({ id, date, weight, reps, ...(low ? { low } : {}), group: numbers.get(id)! })).reverse() });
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

/** Écrit le matériel sur ces exercices du programme. Un « Unilatéral » déjà coché y reste. */
export const tagProgram = (workoutTypes: WorkoutType[], ids: string[], tags: { equipment: ExerciseEquipment; unilateral?: boolean }): WorkoutType[] =>
  editProgram(workoutTypes, ids, e => ({ ...e, equipment: tags.equipment, unilateral: tags.unilateral || e.unilateral }));

/** Annule `tagProgram` : chaque exercice retrouve ce qu'il avait. */
export const untagProgram = (workoutTypes: WorkoutType[], before: Exercise[]): WorkoutType[] =>
  editProgram(workoutTypes, before.map(e => e.id), e => {
    const { equipment, unilateral } = before.find(b => b.id === e.id)!;
    return { ...e, equipment, unilateral };
  });
