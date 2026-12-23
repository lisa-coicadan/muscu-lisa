// Même exercice, autre machine (salle différente, machine prise, deuxième poulie…) : une charge
// radicalement différente est mise à part, sans rien demander avant la séance. Une série mise à
// part (`SetLog.otherMachine`) reste dans la séance et l'historique, mais ne compte ni dans le
// record, ni dans la courbe, ni dans le conseil, ni dans les comparaisons. Fonctions pures.
import type { ExerciseEquipment, SessionLog, SetLog } from './types';
import { suggestEquipment } from './equipment';
import { detectUnilateralFromName, isBodyweightOptionalExercise, splitEquipmentVariant } from './exerciseNormalize';
import { sameExercise } from './freeHistory';
import { topSet } from './effort';

type Tags = Pick<SetLog, 'exerciseName' | 'equipment' | 'unilateral'>;

/** Écart à partir duquel deux charges, à effort égal, ne viennent pas de la même machine. */
export const OTHER_MACHINE_RATIO = 1.25;
/** Un cran de machine fait souvent 5 kg : passer de 15 à 20 est une progression, pas une autre machine. */
const ONE_NOTCH = 5;
/** Sauf si la charge double : 5 → 10 kg, typique de deux poulies différentes (mais pas 2,5 → 5, un seul petit cran). */
const DOUBLE = 2;
const SMALL_NOTCH = 2.5;
/** Au bout de combien de séances de suite on demande si c'est la nouvelle machine habituelle. */
export const NEW_USUAL_AFTER = 3;
/** Le repère vers le bas : les dernières séances (une débutante a forcément fait bien plus léger il y a un an). */
const REFERENCE_SESSIONS = 3;

const FIXED: ExerciseEquipment[] = ['machine', 'poulie', 'smith'];
const equipmentOf = (s: Tags) => s.equipment ?? suggestEquipment(s.exerciseName);

/** Machine, poulie ou Smith seulement : une barre et des haltères pèsent pareil partout. */
export const machineCanDiffer = (s: Tags): boolean =>
  !isBodyweightOptionalExercise(s.exerciseName) && FIXED.includes(equipmentOf(s)!);

const NOUN: Partial<Record<ExerciseEquipment, string>> = { poulie: 'poulie', smith: 'Smith' };
export const machineNoun = (s: Tags): string => NOUN[equipmentOf(s)!] ?? 'machine';

// Epley sans arrondi : au dixième près, un écart de 25 % pile serait parfois manqué.
const effort = (s: { weight: number; reps: number }) => (s.reps === 1 ? s.weight : s.weight * (1 + s.reps / 30));

// Mêmes étiquettes que la série, sans regarder si elle est mise à part.
// Un matériel jamais précisé vaut celui que le nom laisse deviner.
const tagsOf = (s: Tags): Tags => ({ exerciseName: s.exerciseName, equipment: equipmentOf(s) ?? undefined, unilateral: s.unilateral });
/**
 * La même série, faite un bras ou une jambe à la fois. Le matériel deviné par le nom est écrit en
 * clair : dès qu'une étiquette existe, l'app ne lit plus le nom.
 */
export const asUnilateral = (s: SetLog): SetLog => ({ ...s, equipment: equipmentOf(s) ?? undefined, unilateral: true });
/** Même exercice, même matériel. */
export const sameMachineKind = (s: SetLog, tags: Tags) => sameExercise(tagsOf(s), tagsOf(tags));

const newestFirst = (sessions: SessionLog[]) =>
  [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.startTime - a.startTime);

const loaded = (sets: SetLog[]) => sets.filter(s => s.weight > 0 && s.reps > 0 && !s.timed);
// Cluster, EMOM, 5/3/1 et tests de max ont leurs propres charges : jamais un repère.
const ordinary = (sets: SetLog[]) => loaded(sets).filter(s => !s.isTestMax && (!s.methodUsed || s.methodUsed === 'none'));

/** Les séries réussies de chaque séance passée, sur la machine habituelle ou sur une autre. */
function pastWork(sessions: SessionLog[], tags: Tags, other: boolean, limit = Infinity) {
  const out: { top: SetLog; sets: SetLog[] }[] = [];
  for (const session of newestFirst(sessions)) {
    if (out.length >= limit) break;
    if (session.isDeload) continue;
    const own = ordinary(session.sets).filter(s => !!s.otherMachine === other && sameMachineKind(s, tags));
    const top = topSet(own);
    if (top) out.push({ top, sets: own.filter(s => s.completed && !s.isWarmup && !s.dropSetStage && !s.failed) });
  }
  return out;
}

/** Deux charges trop éloignées pour venir de la même machine : 25 % d'écart et plus d'un cran, ou le double. */
const farApart = (a: number, b: number) => {
  const [low, high] = a < b ? [a, b] : [b, a];
  return (high >= low * DOUBLE && high - low > SMALL_NOTCH) || (high >= low * OTHER_MACHINE_RATIO - 1e-9 && high - low > ONE_NOTCH);
};
const near = (a: number, b: number) => !farApart(a, b);
export const nearLoad = near;
/** Même effort à charges et reps différentes : 55 × 8 et 40 × 20. */
export const closeEffort = (a: { weight: number; reps: number }, b: { weight: number; reps: number }): boolean =>
  Math.max(effort(a), effort(b)) < Math.min(effort(a), effort(b)) * OTHER_MACHINE_RATIO;

export interface UnusualLoad { weight: number; usual: number; /** Une des séries concernées. */ set: SetLog }

/**
 * La charge d'aujourd'hui est-elle radicalement différente de d'habitude ? `own` : les séries de
 * l'exercice dans la séance en cours. Rien avant la première série validée, ni sans repère.
 * Un matériel changé en cours de route est jugé à part : chaque charge contre la sienne.
 */
export function unusualLoad(sessions: SessionLog[], own: SetLog[]): UnusualLoad | null {
  const work = loaded(own).filter(s => !s.isWarmup && !s.dropSetStage && machineCanDiffer(s));
  if (own.some(s => s.isTestMax)) return null;
  for (const [i, first] of work.entries()) {
    if (work.findIndex(s => sameMachineKind(s, first)) !== i) continue;
    const found = unusualGroup(sessions, work.filter(s => sameMachineKind(s, first)));
    if (found) return found;
  }
  return null;
}

function unusualGroup(sessions: SessionLog[], work: SetLog[]): UnusualLoad | null {
  const done = topSet(work);
  if (!done) return null;
  const all = pastWork(sessions, done, false);
  if (!all.length) return null;
  const before = all.slice(0, REFERENCE_SESSIONS);
  const past = before.map(p => p.top);

  const max = (list: SetLog[], of: (s: SetLog) => number) => Math.max(...list.map(of));
  const min = (list: SetLog[], of: (s: SetLog) => number) => Math.min(...list.map(of));
  const weight = (s: SetLog) => s.weight;
  // La charge ET l'effort doivent s'écarter : plus lourd avec moins de reps ne déclenche rien.
  const over = (a: number, b: number) => a >= b * OTHER_MACHINE_RATIO - 1e-9;

  // Plus lourd : contre tout ce qui a déjà été fait sur la machine habituelle, pas la dernière fois.
  // Après des semaines de fatigue à 15 kg, remonter à 25 est normal quand 20 a déjà été fait.
  // Une charge ancienne faite une seule fois, loin de toutes les autres, ne compte pas : faute de
  // frappe, ou autre machine d'avant cette fonction. Elle cacherait la question pour toujours.
  const tops = all.map(p => p.top);
  const best = tops.filter((t, i) => i < REFERENCE_SESSIONS || tops.some((o, j) => j !== i && near(o.weight, t.weight)));
  const top = max(best, weight);
  if (done.weight > top && farApart(done.weight, top) && over(effort(done), max(best, effort))) return { weight: done.weight, usual: top, set: done };
  // Plus léger : les séries pas encore faites comptent, une montée en charge n'est pas une baisse.
  const today = max(work, weight);
  const lighter = (usual: SetLog[], now: SetLog[], nowWeight: number) =>
    usual.length > 0 && nowWeight < min(usual, weight) && farApart(min(usual, weight), nowWeight) && over(min(usual, effort), max(now, effort));
  if (lighter(past, work, today)) return { weight: done.weight, usual: min(past, weight), set: done };
  // Sauf si le fait du jour est déjà bien sous TOUTES les séries d'habitude, même les plus légères :
  // les charges préremplies encore à faire ne prouvent alors rien (elle peut s'arrêter là).
  const doneSets = work.filter(s => s.completed);
  if (lighter(before.flatMap(p => p.sets), doneSets, done.weight)) return { weight: done.weight, usual: past[0].weight, set: done };
  return null;
}

/** Ce qui avait été fait à peu près à cette charge sur une autre machine ; la dernière fois si rien n'est encore fait. */
export function lastOnOtherMachine(sessions: SessionLog[], tags: Tags, weight: number): { weight: number; reps: number } | null {
  const top = pastWork(sessions, tags, true).map(p => p.top).find(s => !weight || near(s.weight, weight));
  return top ? { weight: top.weight, reps: top.reps } : null;
}

/**
 * Est-ce la 3e séance de suite (celle-ci comprise) sur cette autre machine ? Après un « Non », on
 * redemande à la 6e, pas à chaque séance.
 */
export function becomesUsual(sessions: SessionLog[], tags: Tags, weight: number): boolean {
  return (apartStreak(sessions, tags, weight).length + 1) % NEW_USUAL_AFTER === 0;
}

/** Les dernières séances de suite mises à part à ce poids. */
function apartStreak(sessions: SessionLog[], tags: Tags, weight: number): string[] {
  const tops = newestFirst(sessions)
    .filter(s => !s.isDeload)
    .map(s => ({ id: s.id, top: topSet(ordinary(s.sets).filter(x => sameMachineKind(x, tags))) }))
    .filter(s => !!s.top);
  const end = tops.findIndex(({ top }) => !top!.otherMachine || !near(top!.weight, weight));
  return (end === -1 ? tops : tops.slice(0, end)).map(s => s.id);
}

/**
 * L'écart venait du côté, pas de la machine : les dernières séances de suite mises à part à ce poids
 * reviennent sur l'habituelle, avec le bon côté. Celles rangées à la main dans les réglages restent.
 */
export function backFromApart(sessions: SessionLog[], among: SessionLog[], tags: Tags, weight: number, unilateral: boolean): SessionLog[] {
  const ids = new Set(apartStreak(among, tags, weight));
  return sessions.map(session => (!ids.has(session.id) ? session : {
    ...session,
    sets: session.sets.map(s => (s.otherMachine && !s.otherMachineGroup && sameMachineKind(s, tags)
      ? { ...(unilateral ? asUnilateral(s) : { ...s, unilateral: undefined }), otherMachine: false, otherMachineGroup: undefined } : s)),
  }));
}

/**
 * L'autre machine devient l'habituelle : ses séances comptent, celles de l'ancienne sont mises à
 * part, toutes sous le même repère. Aucune charge n'est modifiée, et le jour où l'ancienne
 * redevient l'habituelle, toute sa période revient d'un bloc.
 */
export function makeUsual(sessions: SessionLog[], tags: Tags, weight: number, group = new Date().toISOString()): SessionLog[] {
  const ownOf = (session: SessionLog) => session.sets.filter(s => sameMachineKind(s, tags));
  const isTarget = (own: SetLog[]) => {
    const top = topSet(loaded(own));
    return !!top?.otherMachine && near(top.weight, weight);
  };
  // Un seul bloc revient, le plus proche en charge (le plus récent à égalité) : deux autres machines
  // séparées dans les réglages ne se remélangent pas.
  const back = newestFirst(sessions).map(ownOf).filter(isTarget).map(own => topSet(loaded(own))!).filter(s => s.otherMachineGroup)
    .reduce<SetLog | undefined>((best, s) => (!best || Math.abs(s.weight - weight) < Math.abs(best.weight - weight) ? s : best), undefined)?.otherMachineGroup;
  return sessions.map(session => {
    const own = ownOf(session);
    if (!own.length) return session;
    const grouped = own.find(s => s.otherMachine && s.otherMachineGroup);
    const usual = grouped ? own.some(s => s.otherMachine && s.otherMachineGroup === back) : isTarget(own);
    if (!usual && own.every(s => s.otherMachine)) return session;
    const patch = usual ? { otherMachine: false, otherMachineGroup: undefined } : { otherMachine: true, otherMachineGroup: group };
    return { ...session, sets: session.sets.map(s => (own.includes(s) ? { ...s, ...patch } : s)) };
  });
}

/**
 * Deux séances à comparer en tonnage : un exercice mis à part dans l'une est retiré des deux.
 * S'il ne reste rien de fait d'un côté, il n'y a plus rien à comparer : deux listes vides.
 */
export function fairPair(a: SetLog[], b: SetLog[]): [SetLog[], SetLog[]] {
  const apart = new Set([...a, ...b].filter(s => s.otherMachine).map(s => s.exerciseName));
  if (!apart.size) return [a, b];
  const keep = (s: SetLog) => !apart.has(s.exerciseName);
  const pair: [SetLog[], SetLog[]] = [a.filter(keep), b.filter(keep)];
  return pair.every(sets => sets.some(s => s.completed && !s.isWarmup)) ? pair : [[], []];
}

/** Annule `makeUsual` ou un tri : remet les marques et la variante d'avant, sans toucher aux charges. */
export function restoreMarks(sessions: SessionLog[], before: SessionLog[]): SessionLog[] {
  const old = new Map(before.map(s => [s.id, s]));
  return sessions.map(session => {
    const was = old.get(session.id);
    if (!was || was.sets.length !== session.sets.length) return session;
    const KEYS = ['otherMachine', 'otherMachineGroup', 'equipment', 'unilateral', 'equipmentUnknown'] as const;
    if (session.sets.every((s, i) => KEYS.every(k => s[k] === was.sets[i][k]))) return session;
    return { ...session, sets: session.sets.map((s, i) => {
      const { otherMachine, otherMachineGroup, equipment, unilateral, equipmentUnknown } = was.sets[i];
      return { ...s, otherMachine, otherMachineGroup, equipment, unilateral, equipmentUnknown };
    }) };
  });
}

export interface MachineDay {
  weight: number;
  reps: number;
  /** `SetLog.otherMachineGroup` : une ancienne machine habituelle, toujours d'un bloc. */
  group?: string;
  /** Deload, méthode, échauffement seul : sa charge ne dit rien de la machine. */
  vague?: boolean;
}

/**
 * Plusieurs autres machines (une 3e, une 4e…) ne se mélangent pas entre elles non plus : le numéro
 * de chacune, d'après sa charge et ses reps. `days` : du plus ancien au plus récent.
 */
export function numberMachines(days: MachineDay[]): number[] {
  const known: MachineDay[] = [];
  const gap = (a: number, b: number) => Math.max(a, b) / Math.min(a, b);
  const closest = (day: MachineDay, among: MachineDay[]) =>
    among.reduce<MachineDay | undefined>((best, k) => (!best || gap(k.weight, day.weight) < gap(best.weight, day.weight) ? k : best), undefined);
  const same = (a: MachineDay, b: MachineDay) =>
    !(a.group && b.group) && (near(a.weight, b.weight) || closeEffort(a, b));
  const numbers = days.map(day => {
    if (day.vague) return 0;
    const found = known.find(k => !!day.group && k.group === day.group) ?? closest(day, known.filter(k => same(k, day)));
    if (!found) return known.push({ ...day });
    Object.assign(found, { weight: day.weight, reps: day.reps, group: day.group ?? found.group });
    return known.indexOf(found) + 1;
  });
  // Un jour qui ne dit rien rejoint la machine la plus proche, sans en créer une.
  return numbers.map((n, i) => n || Math.max(1, known.indexOf(known.find(k => !!days[i].group && k.group === days[i].group) ?? closest(days[i], known)) + 1));
}

export const median = (weights: number[]) => {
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

/**
 * Une charge à la moitié ou au double de l'habitude vient d'abord d'un côté à la fois :
 * `now` : aujourd'hui en unilatéral ; `before` : les fois d'avant l'étaient ; `both` : cochée
 * unilatéral, mais faite des deux côtés. `null` : l'écart ne s'explique pas comme ça.
 */
export type SideGuess = 'now' | 'before' | 'both' | null;
export function sideGuess({ weight, usual, set }: UnusualLoad): SideGuess {
  // « Leg curl uni » : décocher n'y changerait rien, le nom le dit.
  if (!canBeUnilateral({ ...set, unilateral: undefined })) return null;
  if (set.unilateral) return isAboutHalf([usual], [weight]) ? 'both' : null;
  if (isAboutHalf([weight], [usual])) return 'now';
  return isAboutHalf([usual], [weight]) ? 'before' : null;
}
