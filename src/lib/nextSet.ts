import { SetLog } from './types';

// « La prochaine série » : la première à faire après la dernière faite, pour qu'une série
// sautée (un échauffement, par exemple) ne la retienne pas en arrière. S'il n'en reste
// aucune après, on revient sur la première oubliée. -1 quand tout est fait.
export function nextPosition(done: boolean[]): number {
  const after = done.indexOf(false, done.lastIndexOf(true) + 1);
  return after !== -1 ? after : done.indexOf(false);
}

/** L'index de la prochaine série d'un exercice, dans l'ordre de la carte : échauffements d'abord. */
export function nextSetOf(sets: Pick<SetLog, 'exerciseId' | 'isWarmup' | 'completed'>[], exerciseId: string): number | undefined {
  const own = sets.map((_, i) => i).filter(i => sets[i].exerciseId === exerciseId);
  const ordered = [...own.filter(i => sets[i].isWarmup), ...own.filter(i => !sets[i].isWarmup)];
  return ordered[nextPosition(ordered.map(i => sets[i].completed))];
}
