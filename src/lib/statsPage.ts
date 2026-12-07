// Calculs de la page Statistiques (purs, sans React). Règle commune : une donnée absente
// n'est jamais comptée comme zéro — les fonctions renvoient null et l'écran l'explique.
import type { AppData, CardioActivityType, CardioSession, SessionLog, SetLog } from './types';
import { resolveProgramName, EQUIPMENT_LABELS } from './types';
import { isBodyweightOptionalExercise, resolveSetVariantName, splitEquipmentVariant } from './exerciseNormalize';
import { computeBodyweightAdjustedE1RM, computeSetTonnage, resolveBodyWeightAtDate } from './tonnage';
import { LEVEL_LABELS, LEVEL_ORDER, STANDARD_MOVEMENTS, StandardMovement, getLevel, LevelKey } from './strengthStandards';
import { calculatePaceMinPerKm } from './cardio';
import { comparePlan, PlanComparison } from './sessionPlan';

export type Period = 'week' | 'month' | 'all';
export const PERIOD_LABELS: Record<Period, string> = { week: '7 jours', month: '30 jours', all: 'Tout' };

// Dates 'YYYY-MM-DD' manipulées en UTC pur (même règle que deload.ts).
const toUtc = (d: string) => new Date(d + 'T00:00:00Z');
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => {
  const x = toUtc(d);
  x.setUTCDate(x.getUTCDate() + n);
  return iso(x);
};
export const mondayOf = (d: string) => addDays(d, -((toUtc(d).getUTCDay() + 6) % 7));
export const todayIso = (now: Date = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
export const shortDate = (d: string) =>
  toUtc(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// 7 et 30 jours glissants, aujourd'hui compris (jamais vide le lundi) ; Tout = pas de borne.
export const periodStart = (period: Period, today: string): string | null =>
  period === 'week' ? addDays(today, -6) : period === 'month' ? addDays(today, -29) : null;

export const inPeriod = (date: string, period: Period, today: string) => {
  const start = periodStart(period, today);
  return date <= today && (!start || date >= start);
};

// Total lisible d'une main : « 45 min », « 2h10 ».
export const formatHours = (minutes: number) => {
  const total = Math.round(minutes);
  if (total < 60) return `${total} min`;
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`;
};

// ---------- Résumé ----------

const isStrengthSet = (s: SetLog) =>
  s.completed && !s.failed && !s.isWarmup && !s.timed && s.reps > 0 &&
  (s.weight > 0 || isBodyweightOptionalExercise(s.exerciseName));

// Les objectifs, eux, restent sur la semaine du lundi au dimanche, comme au Calendrier.
export function weekCounts(data: AppData, today: string) {
  const thisWeek = (s: { date: string }) => s.date >= mondayOf(today) && s.date <= today;
  return {
    strength: data.sessions.filter(thisWeek).length,
    cardio: (data.cardioSessions ?? []).filter(thisWeek).length,
  };
}

// Exercices (variante d'équipement comprise) dont le 1RM estimé des 30 derniers jours dépasse
// le record d'avant. Un premier repère n'est pas un record. null = rien à comparer.
export type NewRecord = { name: string; value: number; previous: number; date: string; sessionId: string };

export function newRecords(data: AppData, today: string): NewRecord[] | null {
  const start = addDays(today, -29);
  const before = new Map<string, number>();
  const recent = new Map<string, { value: number; date: string; sessionId: string }>();
  data.sessions.forEach(session => {
    if (session.date > today) return;
    const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, session.date);
    session.sets.filter(isStrengthSet).forEach(s => {
      const name = resolveSetVariantName(s);
      const value = computeBodyweightAdjustedE1RM(s, bw);
      if (session.date >= start) {
        if (!recent.has(name) || value > recent.get(name)!.value) recent.set(name, { value, date: session.date, sessionId: session.id });
      } else if (!before.has(name) || value > before.get(name)!) {
        before.set(name, value);
      }
    });
  });
  if (before.size === 0) return null;
  return [...recent]
    .filter(([name, r]) => before.has(name) && r.value > before.get(name)!)
    .map(([name, r]) => ({ name, previous: before.get(name)!, ...r }))
    .sort((x, y) => y.date.localeCompare(x.date) || x.name.localeCompare(y.name));
}

export const newRecords30d = (data: AppData, today: string): number | null => newRecords(data, today)?.length ?? null;

// ---------- Force ----------

export type ForcePoint = {
  date: string; value: number; kind: 'estimate' | 'tested';
  weight?: number; reps?: number; sessionId?: string;
};

// Historique d'un mouvement suivi : meilleur 1RM estimé par séance, plus les vrais 1RM testés.
export function forceHistory(data: AppData, movement: string): ForcePoint[] {
  const points: ForcePoint[] = [];
  data.sessions.forEach(session => {
    const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, session.date);
    let best: ForcePoint | null = null;
    session.sets
      .filter(s => isStrengthSet(s) && splitEquipmentVariant(s.exerciseName).base === movement)
      .forEach(s => {
        const value = computeBodyweightAdjustedE1RM(s, bw);
        if (!best || value > best.value) {
          best = { date: session.date, value, kind: 'estimate', weight: s.weight, reps: s.reps, sessionId: session.id };
        }
      });
    if (best) points.push(best);
  });
  return points.sort((a, b) => a.date.localeCompare(b.date));
}

// Niveau d'un mouvement : même règle que la fiche exercice (variante barre / poids de corps,
// rapportée au dernier poids de corps).
export function movementLevel(data: AppData, movement: string): LevelKey | null {
  if (!data.gender || !STANDARD_MOVEMENTS.includes(movement as StandardMovement)) return null;
  const latest = [...(data.bodyWeightLogs ?? [])].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!latest) return null;
  let best = 0;
  data.sessions.forEach(session => {
    const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, session.date);
    session.sets.filter(isStrengthSet).forEach(s => {
      const name = resolveSetVariantName(s);
      if (name !== movement && name !== `${movement} ${EQUIPMENT_LABELS.barre}`) return;
      best = Math.max(best, computeBodyweightAdjustedE1RM(s, bw));
    });
  });
  return best > 0 ? getLevel(data.gender, movement as StandardMovement, best / latest.weight) : null;
}

export function averageLevel(levels: (LevelKey | null)[]): { label: string; count: number } | null {
  const known = levels.filter((l): l is LevelKey => !!l);
  if (known.length === 0) return null;
  const mean = known.reduce((a, l) => a + LEVEL_ORDER.indexOf(l), 0) / known.length;
  return { label: LEVEL_LABELS[LEVEL_ORDER[Math.floor(mean + 0.5)]].name, count: known.length };
}

// Progression moyenne en kg : meilleur 1RM estimé des 30 derniers jours moins le meilleur d'avant,
// pour les mouvements qui ont les deux. En kg et non en % : au poids du corps, la charge ajoutée
// peut être proche de zéro ou négative.
export function averageGain(histories: ForcePoint[][], today: string): { kg: number; count: number } | null {
  const start = addDays(today, -29);
  const gains = histories.flatMap(points => {
    const recent = points.filter(p => p.date >= start && p.date <= today).map(p => p.value);
    const before = points.filter(p => p.date < start).map(p => p.value);
    return recent.length && before.length ? [Math.max(...recent) - Math.max(...before)] : [];
  });
  if (!gains.length) return null;
  return { kg: Math.round((gains.reduce((a, g) => a + g, 0) / gains.length) * 10) / 10, count: gains.length };
}

// ---------- Volume ----------

export type VolumePoint = {
  sessionId: string; date: string; tonnage: number; isDeload: boolean; isTest: boolean;
};
export type VolumeSegment = { key: string; typeName: string; programName?: string; points: VolumePoint[] };

// Un segment = un type de séance dans UN programme. Changer de programme ouvre un autre segment.
export function volumeSegments(data: AppData): VolumeSegment[] {
  const map = new Map<string, VolumeSegment>();
  [...data.sessions].sort((a, b) => a.date.localeCompare(b.date)).forEach(s => {
    const programName = resolveProgramName(s, data);
    const key = `${s.programId ?? programName ?? ''}|${s.workoutTypeName}`;
    const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, s.date);
    const tonnage = s.sets.filter(x => x.completed).reduce((a, x) => a + computeSetTonnage(x, bw), 0);
    if (!map.has(key)) map.set(key, { key, typeName: s.workoutTypeName, programName, points: [] });
    map.get(key)!.points.push({
      sessionId: s.id, date: s.date, tonnage,
      isDeload: !!s.isDeload, isTest: s.sets.some(x => x.isTestMax),
    });
  });
  // Le dernier pratiqué d'abord.
  return [...map.values()].sort((a, b) => b.points[b.points.length - 1].date.localeCompare(a.points[a.points.length - 1].date));
}

const isComparable = (p: VolumePoint) => !p.isDeload && !p.isTest && p.tonnage > 0;

// Les X séances ordinaires de la période face aux X ordinaires juste avant (même nombre des deux
// côtés : jamais une semaine entamée contre une semaine entière).
export function tonnageComparison(segment: VolumeSegment | undefined, period: Period, today: string) {
  const usable = (segment?.points ?? []).filter(p => isComparable(p) && p.date <= today);
  const current = usable.filter(p => inPeriod(p.date, period, today));
  if (current.length === 0) return null;
  const sum = (list: VolumePoint[]) => list.reduce((a, p) => a + p.tonnage, 0);
  if (period === 'all') {
    // Pas de « avant » quand tout est affiché : on compare la dernière à la précédente.
    const last = usable[usable.length - 1];
    const prev = usable[usable.length - 2];
    return { total: sum(current), count: current.length, deltaPct: prev ? ((last.tonnage - prev.tonnage) / prev.tonnage) * 100 : null, compared: prev ? 1 : 0 };
  }
  const previous = usable.filter(p => p.date < current[0].date);
  const n = Math.min(current.length, previous.length);
  const deltaPct = n > 0 ? ((sum(current.slice(-n)) - sum(previous.slice(-n))) / sum(previous.slice(-n))) * 100 : null;
  return { total: sum(current), count: current.length, deltaPct, compared: n };
}

// ---------- Cardio ----------

// Allure comparable seulement à activité égale ; Hyrox et « Autre » mélangent des formats.
const PACE_TYPES: CardioActivityType[] = ['Course à pied', 'Natation', 'Vélo'];

export function cardioStats(sessions: CardioSession[], filter: CardioActivityType | null, period: Period, today: string) {
  const list = sessions
    .filter(s => inPeriod(s.date, period, today) && (!filter || s.activityType === filter))
    .sort((a, b) => a.date.localeCompare(b.date));
  const withDistance = list.filter(s => (s.distanceKm ?? 0) > 0);
  const counts = new Map<CardioActivityType, number>();
  withDistance.filter(s => PACE_TYPES.includes(s.activityType))
    .forEach(s => counts.set(s.activityType, (counts.get(s.activityType) ?? 0) + 1));
  const paceType = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const paced = paceType ? withDistance.filter(s => s.activityType === paceType) : [];
  const minutes = list.reduce((a, s) => a + s.durationMinutes, 0);
  return {
    list,
    minutes: list.length ? minutes : null,
    distanceKm: withDistance.length ? withDistance.reduce((a, s) => a + s.distanceKm!, 0) : null,
    withDistance,
    paceType,
    pace: paced.length
      ? calculatePaceMinPerKm(paced.reduce((a, s) => a + s.durationMinutes, 0), paced.reduce((a, s) => a + s.distanceKm!, 0))
      : null,
    paced: paced.map(s => ({ session: s, pace: calculatePaceMinPerKm(s.durationMinutes, s.distanceKm)! })),
  };
}

// Une barre par jour sur la semaine en cours, sinon une par semaine (semaines vides comprises).
export function bucketByDayOrWeek<T extends { date: string }>(items: T[], value: (item: T) => number, period: Period, today: string) {
  const start = periodStart(period, today) ?? [...items].map(i => i.date).sort()[0] ?? today;
  const first = period === 'week' ? start : mondayOf(start);
  const step = period === 'week' ? 1 : 7;
  const end = period === 'week' ? addDays(first, 6) : mondayOf(today);
  const out: { start: string; value: number; count: number }[] = [];
  for (let d = first; d <= end; d = addDays(d, step)) {
    const inside = items.filter(i => i.date >= d && i.date < addDays(d, step));
    out.push({ start: d, value: inside.reduce((a, i) => a + value(i), 0), count: inside.length });
  }
  return out;
}

// ---------- Régularité ----------

// Semaines du lundi au dimanche tenues à l'objectif muscu. La semaine en cours ne compte que si
// l'objectif est déjà atteint : elle n'est jamais comptée comme ratée avant d'être finie.
export function goalWeeks(data: AppData, period: Period, today: string) {
  const goal = data.weeklyGoal;
  const first = data.sessions.map(s => s.date).sort()[0];
  if (!goal || !first) return null;
  const hit = (monday: string) =>
    data.sessions.filter(s => s.date >= monday && s.date <= addDays(monday, 6) && s.date <= today).length >= goal;
  const weeks: boolean[] = []; // de la plus récente à la plus ancienne
  if (hit(mondayOf(today))) weeks.push(true);
  for (let m = addDays(mondayOf(today), -7); m >= mondayOf(first); m = addDays(m, -7)) weeks.push(hit(m));
  const shown = period === 'all' ? weeks : weeks.slice(0, period === 'week' ? 1 : 4);
  const missed = weeks.indexOf(false);
  return { hit: shown.filter(Boolean).length, total: shown.length, streak: missed === -1 ? weeks.length : missed };
}

// Plus grand nombre de jours d'affilée sans muscu ni cardio sur la période. Aujourd'hui n'est
// pas fini : il ne compte pas.
export function longestPause(data: AppData, period: Period, today: string): number | null {
  const dates = new Set([...data.sessions, ...(data.cardioSessions ?? [])].map(s => s.date));
  if (!dates.size) return null;
  const first = periodStart(period, today) ?? [...dates].sort()[0];
  let run = 0;
  let best = 0;
  for (let d = first; d < today; d = addDays(d, 1)) {
    run = dates.has(d) ? 0 : run + 1;
    best = Math.max(best, run);
  }
  return best;
}

// Type du programme actif fait il y a le plus longtemps (days = null : jamais fait).
export function neglectedType(data: AppData, today: string): { name: string; days: number | null } | null {
  const types = data.workoutTypes.filter(t => !t.hidden && (!data.activeProgramId || t.programId === data.activeProgramId));
  if (!types.length || !data.sessions.length) return null;
  const rows = types.map(t => {
    const last = data.sessions.filter(s => s.workoutTypeId === t.id && s.date <= today).map(s => s.date).sort().pop();
    return { name: t.name, days: last ? Math.round((toUtc(today).getTime() - toUtc(last).getTime()) / 86_400_000) : null };
  });
  return rows.sort((a, b) => (b.days ?? Infinity) - (a.days ?? Infinity))[0];
}

// Répartition entre les types du programme actif, face à une part égale.
export function programSplit(data: AppData, period: Period, today: string) {
  const types = data.workoutTypes.filter(t => !t.hidden && (!data.activeProgramId || t.programId === data.activeProgramId));
  const rows = types.map(t => ({
    id: t.id, name: t.name, color: t.color,
    count: data.sessions.filter(s => s.workoutTypeId === t.id && inPeriod(s.date, period, today)).length,
  }));
  const total = rows.reduce((a, r) => a + r.count, 0);
  const expected = rows.length ? total / rows.length : 0;
  // Moins de séances que de types : trop tôt pour parler d'équilibre.
  const balance = rows.length >= 2 && total >= rows.length
    ? (rows.every(r => Math.abs(r.count - expected) < 1) ? 'Équilibrée' : 'Inégale')
    : null;
  return { rows, total, expected, balance };
}

// ---------- Prévu / réalisé ----------

export type PlannedRow = { session: SessionLog; comparison: PlanComparison };

// Séances ordinaires (ni deload ni test) : celles qui ont la photo du prévu, et le nombre total
// pour dire sur combien la comparaison porte.
export function plannedRows(sessions: SessionLog[], period: Period, today: string) {
  const ordinary = sessions
    .filter(s => inPeriod(s.date, period, today) && !s.isDeload && !s.sets.some(x => x.isTestMax))
    .sort((a, b) => a.date.localeCompare(b.date));
  const rows: PlannedRow[] = ordinary.flatMap(session => {
    const comparison = comparePlan(session);
    return comparison ? [{ session, comparison }] : [];
  });
  const sum = (pick: (c: PlanComparison) => number) => rows.reduce((a, r) => a + pick(r.comparison), 0);
  const status = (s: string) => sum(c => c.exercises.filter(e => e.status === s).length);
  return {
    rows,
    total: ordinary.length,
    setsPlanned: sum(c => c.setsPlanned),
    setsDone: sum(c => c.setsDone),
    exercisesPlanned: sum(c => c.exercises.length),
    exercisesDone: status('done'),
    replaced: status('replaced'),
    skipped: status('skipped'),
    repsPlanned: sum(c => c.repsPlanned),
    repsDone: sum(c => c.repsDone),
  };
}

// « 6 séances », ou « données pour 3 séances sur 5 » quand des anciennes n'ont rien enregistré.
export const coverage = (withData: number, total: number) =>
  withData === total ? `${withData} séance${withData > 1 ? 's' : ''}` : `données pour ${withData} séance${withData > 1 ? 's' : ''} sur ${total}`;

// ---------- Couleur d'une évolution ----------

// Vert = mieux que la valeur d'avant, rouge = moins bien, bleu = premier repère ou égal.
// `null` = point hors comparaison (deload, test) : ni jugé, ni pris comme référence.
export function trendTones(values: (number | null)[], lowerIsBetter = false): ('success' | 'danger' | 'blue')[] {
  let previous: number | null = null;
  return values.map(v => {
    if (v === null) return 'blue';
    const tone = previous === null || v === previous ? 'blue' : (v > previous) !== lowerIsBetter ? 'success' : 'danger';
    previous = v;
    return tone;
  });
}
