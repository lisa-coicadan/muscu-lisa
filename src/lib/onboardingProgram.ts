import { WORKOUT_COLORS, type Exercise, type ExerciseEquipment, type ExerciseMethod, type WorkoutType } from './types';
import { CLUSTER_PRESETS } from './cluster';
import { withNameDetectedTags } from './exerciseNormalize';
import { equipmentInDoubt, suggestEquipment } from './equipment';
import { linkSuperset, unlinkSuperset } from './superset';
import { stripMethods, type ExperienceMode } from './experienceMode';
import { HOLD_RE, parseMultiSessionNotes, parseSessionNotes, type ParsedExercise } from './notesParser';

// Pure logic of the first-launch onboarding: turns pasted notes into a draft the person can
// check ("Voilà ce qu'on a compris"), then into real WorkoutTypes. No React in here.

/** Until this date the "reprendre ma sauvegarde" screen is shown in full; after it, only a small link (Lisa, Dec 2026). */
export const BACKUP_PROMINENT_UNTIL = '2027-01-03';

export function backupIsProminent(now: Date = new Date()): boolean {
  return now.getTime() < new Date(`${BACKUP_PROMINENT_UNTIL}T00:00:00`).getTime();
}

export type MethodSettings = Partial<Omit<Extract<ExerciseMethod, { type: '531' }>, 'type'> & Omit<Extract<ExerciseMethod, { type: 'cluster' }>, 'type'> & Omit<Extract<ExerciseMethod, { type: 'emom' }>, 'type'>>;

export interface DraftExercise extends ParsedExercise {
  /** Identifiant le temps de la vérification (ordre, menu « ⋯ »). */
  id?: string;
  /** Training Max et réglages fins de la méthode, saisis pendant le parcours. */
  settings?: MethodSettings;
  /** Index of the chosen option when the notes said "A ou B". */
  chosen?: number;
  /** Absent : on suit la suggestion. null : « Je ne sais pas ». */
  equipment?: ExerciseEquipment | null;
}

export interface DraftSession {
  name: string;
  exercises: DraftExercise[];
  /** Lines the reader did not understand, shown so the person can fix or drop them. */
  rejected: string[];
  /** Cardio lines: a programme only holds strength sessions, so they are never added. */
  cardio: string[];
}

const withId = (e: DraftExercise): DraftExercise => ({ ...e, id: e.id ?? nextId('d') });

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Sessions found in the pasted text (sessions without any exercise are dropped, their lines are kept for the first one). */
export function draftsFromNotes(text: string): DraftSession[] {
  const results = parseMultiSessionNotes(text);
  const drafts: DraftSession[] = [];
  let orphanRejected: string[] = [];
  let orphanCardio: string[] = [];
  for (const r of results) {
    if (r.exercises.length === 0) {
      orphanRejected = orphanRejected.concat(r.sessionName ? [r.sessionName, ...r.unrecognizedLines] : r.unrecognizedLines);
      orphanCardio = orphanCardio.concat(r.cardioLines ?? []);
      continue;
    }
    drafts.push({
      name: r.sessionName || 'Nouvelle séance',
      exercises: r.exercises.map(withId),
      rejected: r.unrecognizedLines,
      cardio: r.cardioLines ?? [],
    });
  }
  if (drafts.length > 0) {
    drafts[0] = {
      ...drafts[0],
      rejected: [...orphanRejected.filter(l => !drafts.some(d => d.name === l)), ...drafts[0].rejected],
      cardio: [...orphanCardio, ...drafts[0].cardio],
    };
  }
  return drafts;
}

export const draftEquipment = (e: DraftExercise): ExerciseEquipment | undefined =>
  e.equipment === undefined ? suggestEquipment(e.name) : e.equipment ?? undefined;

export const countExercises = (drafts: DraftSession[]) => drafts.reduce((n, d) => n + d.exercises.length, 0);

/** Ce que les notes demandent et que seul le mode Complet propose (méthodes, dropset, AMRAP). Vide = Simple suffit. */
export function completeOnlyFeatures(drafts: DraftSession[]): string[] {
  const found = new Set<string>();
  drafts.forEach(d => d.exercises.forEach(e => {
    if (e.method === '531') found.add('5/3/1');
    if (e.method === 'cluster') found.add('Cluster');
    if (e.method === 'emom') found.add('EMOM');
    if (e.dropset) found.add('dropset');
    if (e.amrap) found.add('AMRAP');
  }));
  return [...found];
}

/** "Tractions ou tirage vertical" → keep one of the two. The name becomes the chosen option. */
export function chooseAlternative(ex: DraftExercise, index: number): DraftExercise {
  const alt = ex.alternatives?.[index];
  if (!alt) return ex;
  return { ...ex, name: capitalize(alt), chosen: index };
}

/** A rejected line the person retyped: if the reader now understands it, it joins the session. */
export function recoverLine(session: DraftSession, oldLine: string, newLine: string): DraftSession | null {
  const parsed = parseSessionNotes(`x\n${newLine}`).exercises;
  if (parsed.length === 0) return null;
  return {
    ...session,
    exercises: [...session.exercises, ...parsed.map(withId)],
    rejected: session.rejected.filter(l => l !== oldLine),
  };
}

/** Exercice ajouté à la main : « Squat 3x8 » est lu, un simple nom demandera séries et répétitions. */
export function addExercise(session: DraftSession, text: string): DraftSession {
  const line = text.trim();
  if (!line) return session;
  const parsed = parseSessionNotes(`x\n${line}`).exercises;
  const added = parsed.length ? parsed : [{ name: line, sets: 0, reps: 0, ...(HOLD_RE.test(line) ? { timed: true } : {}) }];
  return { ...session, exercises: [...session.exercises, ...added.map(withId)] };
}

/** Change la méthode d'un exercice à la vérification ; « none » la retire. */
export function setTechnique(ex: DraftExercise, value: 'none' | 'dropset' | 'cluster' | 'emom' | '531'): DraftExercise {
  const method = value === 'none' || value === 'dropset' ? undefined : value;
  return { ...ex, method, dropset: value === 'dropset' || undefined, settings: method === ex.method ? ex.settings : undefined };
}

/** Applique une modification à un exercice ; les séries restent communes aux deux côtés d'un superset. */
export function patchExercise(session: DraftSession, id: string, patch: Partial<DraftExercise>): DraftSession {
  const group = session.exercises.find(e => e.id === id)?.supersetGroupId;
  return {
    ...session,
    exercises: session.exercises.map(e => {
      if (e.id === id) return { ...e, ...patch };
      return group && e.supersetGroupId === group && patch.sets !== undefined ? { ...e, sets: patch.sets } : e;
    }),
  };
}

/** Lie deux exercices en superset et place le second juste après le premier. */
export function pairExercises(session: DraftSession, idA: string, idB: string): DraftSession {
  const linked = linkSuperset(session.exercises as unknown as Exercise[], idA, idB) as unknown as DraftExercise[];
  const b = linked.find(e => e.id === idB);
  const rest = linked.filter(e => e.id !== idB);
  rest.splice(rest.findIndex(e => e.id === idA) + 1, 0, b);
  return { ...session, exercises: rest };
}

export function unpairExercise(session: DraftSession, id: string): DraftSession {
  const group = session.exercises.find(e => e.id === id)?.supersetGroupId;
  if (!group) return session;
  return { ...session, exercises: unlinkSuperset(session.exercises as unknown as Exercise[], group) as unknown as DraftExercise[] };
}

export function removeExercise(session: DraftSession, id: string): DraftSession {
  const next = unpairExercise(session, id);
  return { ...next, exercises: next.exercises.filter(e => e.id !== id) };
}

export const dropRejectedLine = (session: DraftSession, line: string): DraftSession => ({
  ...session,
  rejected: session.rejected.filter(l => l !== line),
});

/** « 3x(4+4+4) » : les mini-séries et le nombre de séries écrits sont repris. Les charges (% du TM)
 *  viennent du format de référence aux mêmes répétitions, sinon du format uniforme. */
function writtenCluster(ex: DraftExercise) {
  const reps = ex.clusterReps;
  if (!reps?.length) return {};
  const same = CLUSTER_PRESETS.find(p => p.miniSeries.map(m => m.reps).join() === reps.join());
  const percentage = CLUSTER_PRESETS[1].miniSeries[0].percentage;
  return {
    miniSeries: same?.miniSeries ?? reps.map(r => ({ reps: r, percentage })),
    ...(ex.sets ? { numSeries: ex.sets } : {}),
  };
}

export function methodFor(ex: DraftExercise): ExerciseMethod | undefined {
  const s = ex.settings ?? {};
  if (ex.method === '531') return { type: '531', trainingMax: 0, currentCycle: 1, currentWeek: 1, increment: 2.5, ...s } as ExerciseMethod;
  if (ex.method === 'cluster') return { type: 'cluster', trainingMax: 0, miniSeries: CLUSTER_PRESETS[1].miniSeries, ...writtenCluster(ex), ...s } as ExerciseMethod;
  if (ex.method === 'emom') {
    return {
      type: 'emom',
      trainingMax: 0,
      durationMinutes: ex.emomMinutes || 10,
      // « 3x10 emom » : le 10 n'est pas un nombre de répétitions par minute (trop pour tenir une minute).
      repsPerMinute: ex.reps && ex.reps <= 8 ? ex.reps : 3,
      ...s,
    } as ExerciseMethod;
  }
  return undefined;
}

let idCounter = 0;
const nextId = (prefix: string) => `${prefix}${Date.now()}-${idCounter++}`;

/**
 * Drafts → WorkoutTypes. In Simple mode no method is attached (the keyword in the notes is ignored,
 * the exercise stays a normal one); in Complet mode the recognized method, drop set, etc. are set.
 */
export function buildWorkoutTypes(drafts: DraftSession[], mode: ExperienceMode, programId: string): WorkoutType[] {
  return drafts.map((d, i) => {
    const exercises: Exercise[] = d.exercises.map(e => {
      const complete = mode === 'complete';
      const method = complete ? methodFor(e) : undefined;
      // 5/3/1 lines carry no sets/reps of their own: without the method (Simple) give a usual 3 × 5.
      const needsDefault = e.method === '531' && !method;
      const ex: Exercise = {
        id: nextId('e'),
        name: e.name,
        sets: needsDefault && e.sets === 0 ? 3 : e.sets,
        reps: needsDefault && e.reps === 0 ? 5 : e.reps,
        ...(e.supersetGroupId ? { supersetGroupId: e.supersetGroupId, supersetRole: e.supersetRole } : {}),
        ...(e.unilateral ? { unilateral: true } : {}),
        ...(e.timed ? { timed: true } : {}),
        ...(e.maxReps || (complete && e.amrap) ? { amrap: true } : {}),
        ...(complete && e.dropset ? { dropSet: e.dropStep === undefined ? {} : { stepReps: e.dropStep } } : {}),
        ...(method ? { method } : {}),
      };
      const equipment = draftEquipment(e);
      return withNameDetectedTags(equipment ? { ...ex, equipment } : ex);
    });
    const type: WorkoutType = {
      id: nextId('t'),
      name: d.name,
      color: WORKOUT_COLORS[i % WORKOUT_COLORS.length],
      exercises,
      programId,
    };
    return mode === 'simple' ? stripMethods(type) : type;
  });
}

/** « Nouveau programme » depuis des notes : même lecture que le premier démarrage. Un exercice déjà
 *  connu garde son identifiant (historique), son matériel et les réglages de sa méthode. */
export function programFromNotes(source: string | DraftSession[], mode: ExperienceMode, known: Exercise[]): WorkoutType[] {
  // « A ou B » non tranché : le premier choix est retenu.
  const drafts = (typeof source === 'string' ? draftsFromNotes(source) : source).map(d => ({ ...d, exercises: d.exercises.map(e => (e.alternatives && e.chosen === undefined ? chooseAlternative(e, 0) : e)) }));
  const key = (name: string) => name.trim().toLowerCase();
  return buildWorkoutTypes(drafts, mode, '').map(type => ({
    ...type,
    exercises: type.exercises.map(read => {
      const old = known.find(x => key(x.name) === key(read.name));
      if (!old) return read;
      const method = old.method && (!read.method || read.method.type === old.method.type) ? old.method : read.method;
      const merged: Exercise = {
        ...old,
        ...read,
        id: old.id,
        equipment: old.equipment ?? read.equipment,
        supersetGroupId: read.supersetGroupId,
        supersetRole: read.supersetRole,
        timed: read.timed,
        amrap: read.amrap,
        method,
      };
      return mode === 'simple' ? { ...merged, method: undefined } : merged;
    }),
  }));
}

/** Il manque les séries ou les répétitions (hors méthode, qui a ses propres réglages). */
const missingSpec = (e: DraftSession['exercises'][number]): boolean => !e.method && (!e.sets || (!e.reps && !e.maxReps));

/** Un exercice est « réglé » quand rien n'y manque : séries et reps, choix « A ou B » fait, matériel confirmé en cas de doute. */
export const exerciseDone = (e: DraftSession['exercises'][number]): boolean =>
  !missingSpec(e) && !!e.name.trim() && !(e.alternatives && e.chosen === undefined) && !(e.equipment === undefined && equipmentInDoubt(e.name));

export const sessionDone = (d: DraftSession): boolean => d.rejected.length === 0 && d.exercises.every(exerciseDone);

/** Tout est réglé : plus de ligne à corriger, reps et séries remplies, « A ou B » tranché, matériel confirmé. */
export const draftsDone = (drafts: DraftSession[]): boolean => drafts.every(sessionDone);
