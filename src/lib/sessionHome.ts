// Accueil de l'onglet Séance : quelle séance ouvrir, et ce qu'on écrit sur chaque ligne.
import { Exercise, SessionLog, WorkoutType } from './types';

const lastDate = (sessions: SessionLog[], typeId: string): string | undefined =>
  sessions.reduce<string | undefined>((last, s) => (s.workoutTypeId === typeId && (!last || s.date > last) ? s.date : last), undefined);

// La séance faite il y a le plus longtemps ; une séance jamais faite passe devant.
// À égalité, l'ordre du programme.
export const nextLogicalType = (types: WorkoutType[], sessions: SessionLog[]): WorkoutType | undefined =>
  [...types].sort((a, b) => (lastDate(sessions, a.id) ?? '').localeCompare(lastDate(sessions, b.id) ?? ''))[0];

// Dates comparées en UTC pur (voir deload.ts).
export const lastDoneLabel = (sessions: SessionLog[], typeId: string, today: string): string => {
  const date = lastDate(sessions, typeId);
  if (!date) return 'jamais faite';
  const days = Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000);
  if (days <= 0) return "dernière fois aujourd'hui";
  return days === 1 ? 'dernière fois hier' : `dernière fois il y a ${days} jours`;
};

const METHOD_LABELS = { '531': '5/3/1', cluster: 'Cluster', emom: 'EMOM' } as const;

export const exerciseTarget = (ex: Exercise): { text: string; isMethod: boolean } => {
  if (ex.method) return { text: METHOD_LABELS[ex.method.type], isMethod: true };
  const reps = ex.amrap ? 'max' : ex.timed ? `${ex.reps} s` : ex.reps;
  return { text: `${ex.sets} × ${reps}`, isMethod: false };
};
