// Mode d'utilisation : « Simple » masque les options d'optimisation (RPE, ressenti, méthodes
// 5/3/1-Cluster-EMOM, Training Max, test 1RM, deload, records de force) ; « Complet » = l'app
// entière. Une donnée absente (comptes existants) vaut « Complet » : aucune migration à écrire.
import type { AppData, Exercise, ExerciseMethod, WorkoutType } from './types';

export type ExperienceMode = 'simple' | 'complete';

export const isSimpleMode = (data?: Pick<AppData, 'experienceMode'> | null): boolean =>
  data?.experienceMode === 'simple';

// Le mode Simple ne propose plus de méthode : on retire celles qu'une détection par nom
// (ex. « Squat » → 5/3/1) aurait posées à la création du programme.
export const stripMethods = <T extends { exercises: Exercise[] }>(type: T): T => ({
  ...type,
  exercises: type.exercises.map(e => {
    if (!e.method) return e;
    const { method: _method, ...rest } = e;
    return rest as Exercise;
  }),
});

// Passage en Simple : toutes les méthodes sont désactivées (exercices « sans méthode »).
// Elles sont mises de côté, par id d'exercice, pour que repasser en Complet ne perde ni Training Max
// ni semaine de cycle. Un backup déjà présent est conservé tel quel pour les exercices qui
// n'ont plus de méthode.
export const disableMethods = (
  types: WorkoutType[],
  previous: Record<string, ExerciseMethod> = {},
): { workoutTypes: WorkoutType[]; backup: Record<string, ExerciseMethod> } => {
  const backup = { ...previous };
  types.forEach(t => t.exercises.forEach(e => { if (e.method) backup[e.id] = e.method; }));
  return { workoutTypes: types.map(stripMethods), backup };
};

// Retour en Complet : on remet les méthodes mises de côté, sans écraser une méthode déjà
// choisie depuis, et seulement pour les exercices qui existent encore.
export const restoreMethods = (
  types: WorkoutType[],
  backup: Record<string, ExerciseMethod> = {},
): WorkoutType[] =>
  types.map(t => ({
    ...t,
    exercises: t.exercises.map(e => (!e.method && backup[e.id] ? { ...e, method: backup[e.id] } : e)),
  }));
