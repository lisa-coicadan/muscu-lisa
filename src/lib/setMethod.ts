import { ExerciseMethod, SetLog, WorkoutType } from './types';

// Méthode (5/3/1, Cluster, EMOM) à afficher à côté d'une série enregistrée. C'est
// l'exercice qui fait foi (son identifiant), pas son nom : deux « Tractions lestées »
// peuvent exister, l'une en EMOM et l'autre en séries classiques. Le nom ne sert de repli
// que pour une série dont l'exercice n'existe plus dans les modèles (anciennes données,
// exercice supprimé). Un exercice ajouté à la volée (« temp- ») n'a jamais de méthode.
// Une série enregistrée avec `methodUsed` dit elle-même quelle méthode elle a suivie ; un palier
// de test 1RM n'en a jamais, même sur un exercice EMOM ou Cluster.
const withoutConfig = (type: ExerciseMethod['type']): ExerciseMethod => type === '531'
  ? { type, trainingMax: 0, currentCycle: 1, currentWeek: 1, increment: 2.5 }
  : { type, trainingMax: 0 };

export function buildSetMethodResolver(workoutTypes: WorkoutType[]) {
  const byId = new Map<string, ExerciseMethod | undefined>();
  const byName = new Map<string, ExerciseMethod>();
  workoutTypes.forEach(t => t.exercises.forEach(e => {
    byId.set(e.id, e.method);
    if (e.method) byName.set(e.name, e.method);
  }));
  const fromTemplates = (set: Pick<SetLog, 'exerciseId' | 'exerciseName'>): ExerciseMethod | undefined => {
    if (byId.has(set.exerciseId)) return byId.get(set.exerciseId);
    if (set.exerciseId.startsWith('temp-')) return undefined;
    return byName.get(set.exerciseName);
  };
  return (set: Pick<SetLog, 'exerciseId' | 'exerciseName' | 'isTestMax' | 'methodUsed'>): ExerciseMethod | undefined => {
    if (set.isTestMax || set.methodUsed === 'none') return undefined;
    const configured = fromTemplates(set);
    if (set.methodUsed === undefined || configured?.type === set.methodUsed) return configured;
    return withoutConfig(set.methodUsed);
  };
}
