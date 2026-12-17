// Ce que mes amis pourront lire : un résumé, fabriqué ici à partir de mes données.
// Rien d'autre ne sort : ni ressenti, ni RPE, ni notes, ni poids du corps.
import { EQUIPMENT_LABELS, type AppData, type SessionLog, type SetLog } from '@/lib/types';
import { bestSuccessfulSet, computeBodyweightAdjustedE1RM, computeSessionTonnage } from '@/lib/tonnage';
import { comparisonKey } from '@/lib/statsPage';
import { sessionsBefore } from '@/lib/sessionOrder';
import { formatLoad } from '@/lib/formatLoad';
import type { Pin, PostData, PostExercise, Stats } from './model';

export const PUBLISHED_SESSIONS = 30;
const METHOD = { '531': '5/3/1', cluster: 'Cluster', emom: 'EMOM' } as const;

const done = (s: SetLog) => s.completed && !s.isWarmup && !s.failed;
const unit = (s: SetLog, n: number) => (s.timed ? `${n} sec` : `${n} rep${n > 1 ? 's' : ''}`);
const load = (s: SetLog) => (s.weight > 0 ? ` à ${formatLoad(s.weight)} kg` : '');

/** « 3 × 10 reps à 26 kg » : les séries identiques à la suite sont regroupées, les paliers de dropset à part. */
export function setLines(sets: SetLog[]): string[] {
  const main = sets.filter((s) => !s.dropSetStage);
  const groups: { set: SetLog; n: number }[] = [];
  for (const s of main) {
    const last = groups[groups.length - 1];
    if (last && last.set.reps === s.reps && last.set.weight === s.weight) last.n++;
    else groups.push({ set: s, n: 1 });
  }
  const lines = groups.map(({ set, n }) => `${n > 1 ? `${n} × ` : ''}${unit(set, set.reps)}${load(set)}`);
  const drops = sets.filter((s) => s.dropSetStage);
  if (drops.length) lines.push('Dropset :', ...drops.map((s) => `↳ ${unit(s, s.reps)}${load(s)}`));
  return lines;
}

const byExercise = (sets: SetLog[]) => {
  const map = new Map<string, SetLog[]>();
  sets.forEach((s) => map.set(s.exerciseName, [...(map.get(s.exerciseName) ?? []), s]));
  return [...map.values()];
};

// Sans poids du corps : un 1RM ou un tonnage ne doit pas permettre de le deviner.
const e1rm = (s: SetLog) => computeBodyweightAdjustedE1RM(s, undefined);
const bestOf = (sets: SetLog[], key: string) =>
  bestSuccessfulSet(sets.filter((s) => done(s) && s.weight > 0 && comparisonKey(s) === key), e1rm);
const pctBetween = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : 0);

export function sessionPost(session: SessionLog, data: AppData): PostData {
  const sets = session.sets.filter(done);
  const earlier = sessionsBefore(data.sessions, session);
  const previous = earlier.find((s) => s.workoutTypeId === session.workoutTypeId);
  const template = data.workoutTypes.flatMap((w) => w.exercises);
  const pcts: number[] = [];
  let record: string | null = null;

  const items = byExercise(sets).map((group) => {
    const first = group[0];
    const exercise = template.find((e) => e.id === first.exerciseId);
    const method = first.methodUsed ?? exercise?.method?.type;
    const item: PostExercise & { superset?: string } = {
      name: first.exerciseName,
      lines: setLines(group),
      superset: first.supersetGroupId,
    };
    if (method && method !== 'none') item.method = METHOD[method];
    else if (group.some((s) => s.dropSetStage)) item.method = 'Dropset';
    const equipment = first.equipment ?? exercise?.equipment;
    if (equipment) item.equipment = EQUIPMENT_LABELS[equipment];
    if (first.unilateral ?? exercise?.unilateral) item.unilateral = true;
    const best = bestSuccessfulSet(group.filter((s) => s.weight > 0), e1rm);
    if (best) {
      const key = comparisonKey(best);
      const before = previous && bestOf(previous.sets, key);
      if (before) { item.pct = pctBetween(e1rm(best), e1rm(before)); pcts.push(item.pct); }
      const all = earlier.flatMap((s) => s.sets).filter((s) => done(s) && s.weight > 0 && comparisonKey(s) === key);
      if (all.length && e1rm(best) > Math.max(...all.map(e1rm))) { item.record = true; record ??= item.name; }
    }
    return item;
  });

  const blocks: NonNullable<PostData['blocks']> = [];
  for (let i = 0; i < items.length; i++) {
    const { superset, ...a } = items[i];
    if (superset && items[i + 1]?.superset === superset) {
      const { superset: _, ...b } = items[++i];
      blocks.push({ superset: true, items: [a, b] });
    } else blocks.push({ items: [a] });
  }

  const tonnage = computeSessionTonnage(session.sets, undefined);
  let compare: PostData['compare'] = null;
  if (previous) {
    const volume = pctBetween(tonnage, computeSessionTonnage(previous.sets, undefined));
    const rm = pcts.length ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10 : 0;
    // Même règle que le récapitulatif : le 1RM estimé pèse plus que le tonnage.
    const score = rm / 3 + volume / 10;
    compare = { verdict: score >= 1 ? 'better' : score <= -1 ? 'below' : 'similar', volume, rm };
  }

  return {
    kind: 'm',
    title: session.workoutTypeName,
    duration: session.duration,
    reps: sets.filter((s) => !s.timed).reduce((n, s) => n + s.reps, 0),
    tonnage: Math.round(tonnage),
    record,
    compare,
    blocks,
  };
}

/** Les séances à publier : les plus récentes, muscu et cardio. */
export function buildPosts(data: AppData): { id: string; post_date: string; data: PostData }[] {
  const muscu = [...data.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, PUBLISHED_SESSIONS)
    .map((s) => ({ id: s.id, post_date: s.date, data: sessionPost(s, data) }));
  const cardio = [...(data.cardioSessions ?? [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, PUBLISHED_SESSIONS)
    .map((c) => ({
      id: c.id,
      post_date: c.date,
      data: {
        kind: 'c' as const,
        title: c.activityType === 'Autre' ? c.customActivityLabel || 'Cardio' : c.activityType,
        duration: c.durationMinutes,
        distanceKm: c.distanceKm,
      },
    }));
  return [...muscu, ...cardio];
}

const PIN_DEFAULTS = ['Meilleur 1RM estimé', 'Dernier record', 'Exercice favori'];

/** Toutes les épingles que mes données permettent de calculer. */
export function availablePins(data: AppData, today = new Date().toISOString().slice(0, 10)): Pin[] {
  const sets = data.sessions.flatMap((s) => s.sets).filter((s) => done(s) && s.weight > 0);
  const top = bestSuccessfulSet(sets, e1rm);
  const heavy = sets.reduce<SetLog | undefined>((a, b) => (!a || b.weight > a.weight ? b : a), undefined);
  const count = new Map<string, number>();
  data.sessions.forEach((s) => new Set(s.sets.filter(done).map((x) => x.exerciseName)).forEach((n) => count.set(n, (count.get(n) ?? 0) + 1)));
  const favorite = [...count].sort((a, b) => b[1] - a[1])[0];
  const recent = [...data.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, PUBLISHED_SESSIONS);
  let last: string | undefined;
  for (const s of recent) {
    const record = sessionPost(s, data).blocks?.flatMap((b) => b.items).find((x) => x.record);
    if (record) { last = `${record.name} · ${record.lines[0]}`; break; }
  }
  const cardio = data.cardioSessions ?? [];
  const month = cardio.filter((c) => c.date.startsWith(today.slice(0, 7))).reduce((n, c) => n + (c.distanceKm ?? 0), 0);
  const longest = cardio.reduce<(typeof cardio)[number] | undefined>((a, b) => ((b.distanceKm ?? 0) > (a?.distanceKm ?? 0) ? b : a), undefined);
  const pins: (Pin | false | undefined)[] = [
    top && ['Meilleur 1RM estimé', `${top.exerciseName} · ${formatLoad(Math.round(e1rm(top)))} kg`],
    last !== undefined && ['Dernier record', last, true],
    favorite && ['Exercice favori', `${favorite[0]} · ${favorite[1]} fois`],
    heavy && ['Charge la plus lourde', `${heavy.exerciseName} · ${formatLoad(heavy.weight)} kg`],
    longest && ['Plus longue sortie', `${longest.activityType} · ${formatLoad(longest.distanceKm!)} km`],
    month > 0 && ['Distance ce mois-ci', `${formatLoad(Math.round(month * 10) / 10)} km`],
  ];
  return pins.filter(Boolean) as Pin[];
}

export function buildStats(data: AppData, chosen: string[] = PIN_DEFAULTS): Stats {
  const cardio = data.cardioSessions ?? [];
  const tonnage = data.sessions.reduce((n, s) => n + computeSessionTonnage(s.sets, undefined), 0);
  return {
    muscuGoal: data.weeklyGoal,
    cardioGoal: data.cardioWeeklyGoal ?? 0,
    sessions: data.sessions.length + cardio.length,
    tonnage: Math.round(tonnage),
    distanceKm: Math.round(cardio.reduce((n, c) => n + (c.distanceKm ?? 0), 0) * 10) / 10,
    done: [...data.sessions.map((s) => ({ d: s.date, k: 'm' as const })), ...cardio.map((c) => ({ d: c.date, k: 'c' as const }))]
      .sort((a, b) => b.d.localeCompare(a.d)).slice(0, 80),
    pins: availablePins(data).filter((p) => chosen.includes(p[0])).slice(0, 3),
  };
}
