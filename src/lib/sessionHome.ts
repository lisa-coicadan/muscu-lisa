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

// Une ligne par exercice ; les deux partenaires d'un superset partagent la leur
// (« Curl + Triceps · 3 × 10 + 8 »), à la place du premier des deux.
export const exerciseRows = (exercises: Exercise[]): { id: string; name: string; text: string; isMethod: boolean }[] => {
  const done = new Set<string>();
  return exercises.flatMap(ex => {
    if (done.has(ex.id)) return [];
    const pair = ex.supersetGroupId ? exercises.filter(e => e.supersetGroupId === ex.supersetGroupId) : [ex];
    pair.sort((a, b) => (a.supersetRole ?? '').localeCompare(b.supersetRole ?? ''));
    pair.forEach(e => done.add(e.id));
    const targets = pair.map(exerciseTarget);
    const sameSets = targets.every((t, i) => !t.isMethod && pair[i].sets === pair[0].sets);
    const text = targets.map((t, i) => (i && sameSets ? t.text.split(' × ')[1] : t.text)).join(' + ');
    return [{ id: ex.id, name: pair.map(e => e.name).join(' + '), text, isMethod: targets.some(t => t.isMethod) }];
  });
};
