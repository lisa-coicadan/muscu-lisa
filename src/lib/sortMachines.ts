// Trier les anciennes séances (Réglages > « Trier mes machines ») : avant `otherMachine.ts`, un
// exercice fait sur deux machines différentes mélangeait ses charges. Ici on propose des groupes,
// elle vérifie, puis on pose les marques. Aucune charge ni séance n'est modifiée. Fonctions pures.
import type { SessionLog, SetLog, WorkoutType } from './types';
import { topSet } from './effort';
import { asUnilateral, closeEffort, machineCanDiffer, nearLoad, sameMachineKind } from './otherMachine';
import { buildSetMethodResolver } from './setMethod';
import { detectUnilateralFromName, splitEquipmentVariant } from './exerciseNormalize';

export interface SortDay {
  /** La séance, et la marque déjà posée : deux machines le même jour font deux lignes. */
  id: string;
  date: string;
  weight: number;
  reps: number;
  machine: number;
}
export interface SortProposal {
  /** Stable d'un rendu à l'autre. */
  key: string;
  /** Une des séries, pour retrouver les autres : même exercice, même matériel. */
  set: SetLog;
  /** Du plus récent au plus ancien, chacun sur la machine 0, 1, 2… */
  days: SortDay[];
  machines: number;
  /** La machine habituelle, d'après les dernières séances. */
  usual: number;
}

interface Day extends Omit<SortDay, 'machine'> {
  /** true : déjà à part ; false : elle a dit « l'habituelle » ; absent : jamais trié. */
  mark?: boolean;
  group?: string;
  /** Deload, méthode ou échauffement seul : sa charge ne dit rien de la machine. */
  vague: boolean;
}
interface Machine { days: Day[] }

const dayId = (session: SessionLog, s: SetLog) => (s.otherMachine ? `${session.id}#${s.otherMachineGroup ?? ''}` : session.id);

/** Une charge ressemble-t-elle à celles d'une machine, progression comprise ? */
function fits(machine: Machine, day: Day): boolean {
  const known = machine.days;
  const high = Math.max(...known.map(d => d.weight));
  const low = Math.min(...known.slice(-3).map(d => d.weight));
  if (day.weight >= low && day.weight <= high) return true;
  return nearLoad(day.weight, day.weight > high ? high : low) || closeEffort(day, known[known.length - 1]);
}

const distance = (machine: Machine, day: Day): number => {
  const last = machine.days[machine.days.length - 1].weight;
  return Math.max(last, day.weight) / Math.min(last, day.weight);
};
const closest = (machines: Machine[], day: Day) =>
  machines.reduce<Machine | undefined>((best, m) => (!best || distance(m, day) < distance(best, day) ? m : best), undefined);

function propose(set: SetLog, all: Day[]): SortProposal | null {
  let machines: Machine[] = [];
  // Un deload ou une méthode ne dit rien de la machine : on n'y touche pas.
  const mixed = all.filter(d => !d.mark && !d.vague);
  for (const day of mixed) {
    // Confirmée habituelle : jamais seule sur une machine de plus, quelle que soit sa charge.
    const into = closest(machines.filter(m => fits(m, day)), day) ?? (day.mark === false ? closest(machines, day) : undefined);
    if (into) into.days.push(day); else machines.push({ days: [day] });
  }
  // Toutes les séances confirmées sont sur une seule machine, l'habituelle.
  const confirmed = machines.filter(m => m.days.some(d => d.mark === false));
  if (confirmed.length > 1) {
    const merged = { days: mixed.filter(d => confirmed.some(m => m.days.includes(d))) };
    machines = [merged, ...machines.filter(m => !confirmed.includes(m))];
    confirmed.splice(0, confirmed.length, merged);
  }
  // Rien à trier : tout ce qui n'a jamais été trié ressemble à la machine habituelle.
  if (machines.length < 2) return null;
  // Sinon l'habituelle est la plus fréquente des 5 dernières séances (une seule visite ailleurs ne
  // la change pas) ; à égalité, la plus récente.
  const recent = mixed.slice(-5).reverse().map(d => machines.find(m => m.days.includes(d))!);
  const times = (m: Machine) => recent.filter(r => r === m).length;
  const usual = confirmed[0] ?? recent.reduce((best, m) => (times(m) > times(best) ? m : best));
  // Déjà mis à part par elle : jamais remis d'office sur la machine habituelle.
  const apart = all.filter(d => d.mark);
  apart.filter(d => !d.vague).forEach(day => {
    const others = machines.filter(m => m !== usual);
    const into = others.find(m => !!day.group && m.days.some(d => d.group === day.group))
      ?? closest(others.filter(m => fits(m, day) && !(day.group && m.days.some(d => d.group))), day);
    if (into) into.days.push(day); else machines.push({ days: [day] });
  });
  apart.filter(d => d.vague && d.group).forEach(day => machines.find(m => m.days.some(d => d.group === day.group))?.days.push(day));
  const machineOf = new Map(machines.flatMap((m, i) => m.days.map(d => [d.id, i] as const)));
  return {
    key: [set.exerciseName, set.equipment ?? '', set.unilateral ? 'uni' : ''].join('|'),
    set, machines: machines.length, usual: machines.indexOf(usual),
    days: all.filter(d => machineOf.has(d.id)).map(({ id, date, weight, reps }) => ({ id, date, weight, reps, machine: machineOf.get(id)! })).reverse(),
  };
}

/**
 * Les exercices à la machine, à la poulie ou à la Smith dont les charges passées sautent d'une
 * machine à l'autre. `workoutTypes` : la méthode des anciennes séries qui ne la disent pas.
 */
export function machinesToSort(sessions: SessionLog[], workoutTypes: WorkoutType[]): SortProposal[] {
  const methodOf = buildSetMethodResolver(workoutTypes);
  const kinds: { set: SetLog; days: Day[] }[] = [];
  // Reconnaître un exercice par son nom est long : une seule fois par nom, matériel et unilatéral.
  const seen = new Map<string, (typeof kinds)[number] | null>();
  const kindOf = (s: SetLog) => {
    const tags = [s.exerciseName, s.equipment ?? '', !!s.unilateral].join('|');
    let kind = seen.get(tags);
    if (kind === undefined) {
      kind = machineCanDiffer(s) ? kinds.find(k => sameMachineKind(k.set, s)) ?? { set: s, days: [] } : null;
      if (kind && !kinds.includes(kind)) kinds.push(kind);
      seen.set(tags, kind);
    }
    return kind;
  };
  const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.startTime - b.startTime);
  for (const session of ordered) {
    const own = new Map<(typeof kinds)[number], Map<string, SetLog[]>>();
    for (const s of session.sets) {
      if (!s.completed || s.timed || !(s.weight > 0) || !(s.reps > 0)) continue;
      const kind = kindOf(s);
      if (!kind) continue;
      if (!own.has(kind)) own.set(kind, new Map());
      const id = dayId(session, s);
      own.get(kind)!.set(id, [...(own.get(kind)!.get(id) ?? []), s]);
    }
    own.forEach((byId, kind) => byId.forEach((sets, id) => {
      const normal = session.isDeload ? undefined : topSet(sets.filter(s => !s.isTestMax && !methodOf(s) && !s.isWarmup && !s.dropSetStage && !s.failed));
      const top = normal ?? sets.reduce((best, s) => (s.weight > best.weight ? s : best));
      const mark = sets[0].otherMachine ? true : sets.some(s => s.otherMachine === false) ? false : undefined;
      kind.days.push({ id, date: session.date, weight: top.weight, reps: top.reps, mark, group: sets[0].otherMachineGroup, vague: !normal });
    }));
  }
  return kinds.map(k => propose(k.set, k.days)).filter((p): p is SortProposal => !!p);
}

const median = (weights: number[]) => {
  const sorted = [...weights].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
};
/** Environ la moitié : souvent la même machine, un bras ou une jambe à la fois (un peu plus de la moitié, en général). */
export function isAboutHalf(weights: number[], of: number[]): boolean {
  const ratio = median(weights) / median(of);
  return ratio >= 0.4 && ratio <= 0.65;
}
/** Déjà en unilatéral, par l'étiquette ou par le nom (« Rowing un bras ») : rien à proposer. */
export const canBeUnilateral = (set: SetLog): boolean => 
  !set.unilateral && !detectUnilateralFromName(set.exerciseName) && splitEquipmentVariant(set.exerciseName).base !== 'Rowing un bras';

/** Pose les marques : `machineOf` dit la machine de chaque `SortDay.id`, `usual` celle qui compte.
 * `unilateral` : les groupes faits en unilatéral, sur la machine habituelle. */
export function applySort(sessions: SessionLog[], set: SetLog, machineOf: Record<string, number>, usual: number, unilateral: number[] = [], stamp = new Date().toISOString()): SessionLog[] {
  return sessions.map(session => {
    let changed = false;
    const sets = session.sets.map(s => {
      const machine = machineOf[dayId(session, s)];
      if (machine === undefined || !sameMachineKind(s, set)) return s;
      changed = true;
      if (unilateral.includes(machine)) return { ...asUnilateral(s), otherMachine: false, otherMachineGroup: undefined };
      return machine === usual ? { ...s, otherMachine: false, otherMachineGroup: undefined } : { ...s, otherMachine: true, otherMachineGroup: `${stamp}/${machine}` };
    });
    return changed ? { ...session, sets } : session;
  });
}

/** « C'est la même machine » : l'exercice ne sera plus proposé ; ce qui est déjà à part le reste. */
export function keepTogether(sessions: SessionLog[], set: SetLog): SessionLog[] {
  return sessions.map(session => {
    if (!session.sets.some(s => s.otherMachine === undefined && sameMachineKind(s, set))) return session;
    return { ...session, sets: session.sets.map(s => (s.otherMachine === undefined && sameMachineKind(s, set) ? { ...s, otherMachine: false } : s)) };
  });
}
