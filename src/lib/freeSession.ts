// Séance libre : hors programme, remplie à la main. Elle lit l'historique (freeHistory.ts) mais ne
// modifie jamais le programme. Ce n'est PAS un type de séance enregistré : storage.ts le
// rattacherait au programme actif.
import type { SetLog, WorkoutType } from './types';

export const FREE_SESSION: WorkoutType = { id: 'libre', name: 'Séance libre', color: '220 25% 88%', exercises: [] };

export const isFreeSession = (s: { workoutTypeId: string }): boolean => s.workoutTypeId === FREE_SESSION.id;

/** Nom d'un exercice ajouté tant qu'elle ne l'a pas nommé. */
export const UNNAMED_EXERCISE = 'Nouvel exercice';

/** Ce qui est enregistré : les séries validées d'exercices nommés. Vide = rien à terminer. */
export const freeSetsToSave = (sets: SetLog[]): SetLog[] => {
  const kept = sets.filter(s => s.completed && s.exerciseName !== UNNAMED_EXERCISE);
  return kept.some(s => !s.isWarmup) ? kept : [];
};

/** Ce qui empêche de terminer, dit en clair ; rien quand la séance peut être enregistrée. */
export const freeFinishBlock = (sets: SetLog[]): string | null => {
  if (freeSetsToSave(sets).length === 0) return 'Possible dès la première série validée';
  if (sets.some(s => s.exerciseName === UNNAMED_EXERCISE)) return 'Donne un nom à chaque exercice, ou supprime-le';
  return null;
};
