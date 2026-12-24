// Objectif muscu « à date » : changer l'objectif ne réécrit pas les semaines passées.
import { todayIso } from './today';
import type { AppData } from './types';

type Entry = NonNullable<AppData['weeklyGoalHistory']>[number];

const monday = (d: string) => {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
};

// Ajoute l'historique à une mise à jour qui change l'objectif. Un import de sauvegarde (qui
// apporte ses séances) ou une donnée qui a déjà son historique passe telle quelle.
export function withGoalHistory(prev: AppData, partial: Partial<AppData>, today: string): Partial<AppData> {
  const next = partial.weeklyGoal;
  if (next === undefined || next === prev.weeklyGoal || 'weeklyGoalHistory' in partial || 'sessions' in partial) return partial;
  const from = monday(today); // le nouvel objectif vaut dès la semaine en cours
  const history: Entry[] = prev.weeklyGoalHistory?.length ? prev.weeklyGoalHistory : [{ from: '', goal: prev.weeklyGoal }];
  return { ...partial, weeklyGoalHistory: [...history.filter(h => h.from < from), { from, goal: next }] };
}

export function goalForWeek(data: Pick<AppData, 'weeklyGoal' | 'weeklyGoalHistory'>, weekMonday: string): number {
  const entry = [...(data.weeklyGoalHistory ?? [])].reverse().find(h => h.from <= weekMonday);
  return entry?.goal ?? data.weeklyGoal;
}

/** Historique retrouvé d'un côté et objectif venu de l'autre : l'objectif actuel compte dès la semaine en cours. */
export function alignGoalHistory<T extends { weeklyGoal?: unknown; weeklyGoalHistory?: unknown }>(data: T, today = todayIso()): T {
  const history = data.weeklyGoalHistory as Entry[] | undefined;
  const goal = data.weeklyGoal;
  if (!history?.length || typeof goal !== 'number' || history[history.length - 1].goal === goal) return data;
  const from = monday(today);
  return { ...data, weeklyGoalHistory: [...history.filter(h => h.from < from), { from, goal }] };
}
