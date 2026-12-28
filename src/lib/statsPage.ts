// Calculs de la page Statistiques (purs, sans React). Règle commune : une donnée absente
// n'est jamais comptée comme zéro — les fonctions renvoient null et l'écran l'explique.
import { cardioGoalDates } from './sessionCardio';
import type { AppData, CardioActivityType, CardioSession, SessionLog, SetLog } from './types';
import { resolveProgramName, EQUIPMENT_LABELS } from './types';
import { FREE_SESSION, isFreeSession } from './freeSession';
import { formatWeightDisplay, isBodyweightOptionalExercise, resolveSetVariant, resolveSetVariantName, splitEquipmentVariant } from './exerciseNormalize';
import { computeBodyweightAdjustedE1RM, computeSessionTonnage, latestBodyWeightLog, resolveBodyWeightAtDate } from './tonnage';
import { FORCE_ELIGIBLE_MOVEMENTS, LEVEL_LABELS, LEVEL_ORDER, STANDARD_MOVEMENTS, StandardMovement, getLevel, LevelKey } from './strengthStandards';
import { calculatePaceMinPerKm } from './cardio';
import { latestRecord } from './exerciseProgress';
import { goalForWeek } from './goalHistory';
import { comparePlan, planFromProgram, PlanComparison } from './sessionPlan';

export type Period = 'week' | 'month' | 'quarter' | 'all';
export const PERIOD_LABELS: Record<Period, string> = { week: '1 sem', month: '1 mois', quarter: '3 mois', all: 'Tout' };

// Dates 'YYYY-MM-DD' manipulées en UTC pur (même règle que deload.ts).
const toUtc = (d: string) => new Date(d + 'T00:00:00Z');
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => {
  const x = toUtc(d);
  x.setUTCDate(x.getUTCDate() + n);
  return iso(x);
};
export const mondayOf = (d: string) => addDays(d, -((toUtc(d).getUTCDay() + 6) % 7));
import { todayIso } from './today';
export { todayIso };
export const shortDate = (d: string) =>
  toUtc(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// Période en court : « 18 au 27 déc. » dans le même mois, « 28/11 au 5/12 » sinon.
export const shortRange = (from: string, to: string) => {
  if (from === to) return shortDate(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))} au ${shortDate(to)}`;
  const dayMonth = (d: string) => `${Number(d.slice(8))}/${d.slice(5, 7)}`;
  return `${dayMonth(from)} au ${dayMonth(to)}`;
};

// 7 et 30 jours glissants, aujourd'hui compris (jamais vide le lundi) ; Tout = pas de borne.
export const periodStart = (period: Period, today: string): string | null =>
  period === 'week' ? addDays(today, -6) : period === 'month' ? addDays(today, -29) : period === 'quarter' ? addDays(today, -89) : null;

export const inPeriod = (date: string, period: Period, today: string) => {
  const start = periodStart(period, today);
  return date <= today && (!start || date >= start);
};

// Charge affichée sur la page Statistiques : à la française, avec une virgule.
export const frWeight = (weight: number, exerciseName: string) => formatWeightDisplay(weight, exerciseName).replace('.', ',');

// Total lisible d'une main : « 45 min », « 2h10 ».
export const formatHours = (minutes: number) => {
  const total = Math.round(minutes);
  if (total < 60) return `${total} min`;
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`;
};

// ---------- Résumé ----------

const isStrengthSet = (s: SetLog) =>
  s.completed && !s.failed && !s.isWarmup && !s.otherMachine && !s.timed && s.reps > 0 &&
  (s.weight > 0 || isBodyweightOptionalExercise(s.exerciseName));

// Les objectifs, eux, restent sur la semaine du lundi au dimanche, comme au Calendrier.
export function weekCounts(data: AppData, today: string) {
  const thisWeek = (s: { date: string }) => s.date >= mondayOf(today) && s.date <= today;
  return {
    strength: data.sessions.filter(thisWeek).length,
    cardio: cardioGoalDates(data).filter(date => thisWeek({ date })).length,
  };
}

// Force pure : à la barre, ou lesté / au poids du corps. Ni haltères, ni machine, ni Smith, ni
// assisté. Un mouvement ajouté à la main (« Autre ») garde toutes ses variantes.
// Deux séries ne se comparent qu'à matériel égal. Pour les mouvements de force, une série
// sans précision vaut une série à la barre (même règle qu'isForceSet).
export function comparisonKey(s: SetLog): string {
  const name = resolveSetVariantName(s);
  const bar = ` ${EQUIPMENT_LABELS.barre}`;
  const base = name.endsWith(bar) ? name.slice(0, -bar.length) : name;
  return FORCE_ELIGIBLE_MOVEMENTS.some(m => m === base) ? base : name;
}

export function isForceSet(s: SetLog, movement: string): boolean {
  if (!FORCE_ELIGIBLE_MOVEMENTS.some(m => m === movement)) return splitEquipmentVariant(s.exerciseName).base === movement;
  const name = resolveSetVariantName(s);
  return name === movement || name === `${movement} ${EQUIPMENT_LABELS.barre}`;
}

// Pour dire « mieux qu'avant », tout est estimé au même poids du corps (le plus récent) : peser
// un kilo de plus n'est pas un record, il faut plus de répétitions ou plus de lest.
type Mark = { value: number; date: string; sessionId: string; weight: number; reps: number };

function marksByExercise(data: AppData, today: string): Map<string, Mark[]> {
  const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, today);
  const out = new Map<string, Mark[]>();
  data.sessions.forEach(session => {
    if (session.date > today) return;
    session.sets.filter(isStrengthSet).forEach(s => {
      const name = resolveSetVariantName(s);
      if (!out.has(name)) out.set(name, []);
      out.get(name)!.push({ value: computeBodyweightAdjustedE1RM(s, bw), date: session.date, sessionId: session.id, weight: s.weight, reps: s.reps });
    });
  });
  return out;
}

// Record égalé : la date est celle de la dernière fois.
const bestMark = (marks: Mark[]) => latestRecord(marks, m => m.value)?.latest ?? null;

// Exercices (variante d'équipement comprise) dont le meilleur 1RM estimé de la période dépasse celui
// de la période de même durée juste avant. null = rien à comparer (toujours le cas sur « Tout »).
export type NewRecord = { name: string; value: number; previous: number; date: string; sessionId: string };

export function newRecords(data: AppData, today: string, period: Period = 'month'): NewRecord[] | null {
  const start = periodStart(period, today);
  if (!start) return null;
  const previousStart = periodStart(period, addDays(start, -1))!;
  let comparable = false;
  const records = [...marksByExercise(data, today)].flatMap(([name, marks]) => {
    const before = bestMark(marks.filter(m => m.date >= previousStart && m.date < start));
    if (!before) return [];
    comparable = true;
    const recent = bestMark(marks.filter(m => m.date >= start));
    return recent && recent.value > before.value
      ? [{ name, value: recent.value, previous: before.value, date: recent.date, sessionId: recent.sessionId }]
      : [];
  });
  if (!comparable) return null;
  return records.sort((x, y) => y.date.localeCompare(x.date) || x.name.localeCompare(y.name));
}

// « Voir plus » : le record des autres exercices, seulement s'ils ont progressé depuis leur
// première séance.
export function olderRecords(data: AppData, today: string, period: Period = 'month') {
  const recent = new Set((newRecords(data, today, period) ?? []).map(r => r.name));
  return [...marksByExercise(data, today)]
    .flatMap(([name, marks]) => {
      const firstDate = marks.reduce((d, m) => (m.date < d ? m.date : d), marks[0].date);
      const first = bestMark(marks.filter(m => m.date === firstDate))!;
      const best = bestMark(marks)!;
      if (recent.has(name) || best.value <= first.value) return [];
      // Le record qu'il a battu : le meilleur d'avant la première fois où il a été fait.
      const reached = marks.reduce((d, m) => (m.value === best.value && m.date < d ? m.date : d), best.date);
      const previous = bestMark(marks.filter(m => m.date < reached))!.value;
      return [{ name, ...best, previous }];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export const newRecords30d = (data: AppData, today: string): number | null => newRecords(data, today)?.length ?? null;

// ---------- Force ----------

export type ForcePoint = {
  date: string; value: number; kind: 'estimate' | 'tested';
  weight?: number; reps?: number; sessionId?: string;
};

// Historique d'un mouvement suivi : meilleur 1RM estimé par séance, plus les vrais 1RM testés.
export function forceHistory(data: AppData, movement: string, bodyWeight?: number): ForcePoint[] {
  const points: ForcePoint[] = [];
  data.sessions.forEach(session => {
    const bw = bodyWeight ?? resolveBodyWeightAtDate(data.bodyWeightLogs, session.date);
    let best: ForcePoint | null = null;
    session.sets
      .filter(s => isStrengthSet(s) && isForceSet(s, movement))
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
  const latest = latestBodyWeightLog(data.bodyWeightLogs);
  if (!latest) return null;
  let best = -Infinity; // 0 ou négatif = au poids du corps / assisté, ça compte
  data.sessions.forEach(session => {
    const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, session.date);
    session.sets.filter(isStrengthSet).forEach(s => {
      const name = resolveSetVariantName(s);
      if (name !== movement && name !== `${movement} ${EQUIPMENT_LABELS.barre}`) return;
      best = Math.max(best, computeBodyweightAdjustedE1RM(s, bw));
    });
  });
  return best > -Infinity ? getLevel(data.gender, movement as StandardMovement, best / latest.weight) : null;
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
// Les deux repères comparés : le meilleur des 30 jours d'avant (J-59 à J-30) et celui des 30 derniers, avec leurs dates.
export function recentBests(points: ForcePoint[], today: string): { from: ForcePoint; to: ForcePoint } | null {
  const start = addDays(today, -29);
  const best = (list: ForcePoint[]) => {
    const r = latestRecord(list, p => p.value)!;
    return { ...r.latest, value: r.best.value };
  };
  const recent = points.filter(p => p.date >= start && p.date <= today);
  const before = points.filter(p => p.date >= addDays(today, -59) && p.date < start);
  return recent.length && before.length ? { from: best(before), to: best(recent) } : null;
}

export function averageGain(histories: ForcePoint[][], today: string): { kg: number; count: number } | null {
  const gains = histories.flatMap(points => {
    const b = recentBests(points, today);
    return b ? [b.to.value - b.from.value] : [];
  });
  if (!gains.length) return null;
  return { kg: Math.round((gains.reduce((a, g) => a + g, 0) / gains.length) * 10) / 10, count: gains.length };
}

// ---------- Volume ----------

export type VolumePoint = {
  sessionId: string; date: string; tonnage: number; isDeload: boolean; isTest: boolean;
};
export type VolumeSegment = { key: string; typeName: string; programName?: string; points: VolumePoint[] };
// Les séances libres comptent dans le total, mais n'ont pas de courbe : elles ne se comparent pas entre elles.
export const FREE_SEGMENT = `#${FREE_SESSION.id}`;

// Un segment = une séance, d'un programme à l'autre : « Pull A » d'avant et « pull » d'aujourd'hui se
// suivent sur la même courbe. Mais deux séances distinctes d'UN programme (Pull A, Pull B) le restent.
const plainName = (name: string) => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const familyName = (name: string) => plainName(name).replace(/ (?:[a-d]|\d)$/, '').replace(/s$/, '');

export function volumeSegments(data: AppData): VolumeSegment[] {
  const map = new Map<string, VolumeSegment>();
  // Rattaché à la séance elle-même : la renommer ne coupe pas sa courbe.
  const rows = [...data.sessions].sort((a, b) => a.date.localeCompare(b.date)).map(s => {
    const programName = resolveProgramName(s, data);
    const typeName = data.workoutTypes.find(t => t.id === s.workoutTypeId)?.name ?? s.workoutTypeName;
    return { s, programName, typeName, program: s.programId ?? programName ?? '' };
  });
  const names = new Map<string, Set<string>>();
  rows.filter(r => !isFreeSession(r.s)).forEach(r => {
    const id = `${r.program}|${familyName(r.typeName)}`;
    names.set(id, (names.get(id) ?? new Set()).add(plainName(r.typeName)));
  });
  const split = new Set([...names].filter(([, set]) => set.size > 1).map(([id]) => id.slice(id.indexOf('|') + 1)));
  rows.forEach(({ s, programName, typeName }) => {
    const family = familyName(typeName);
    const key = isFreeSession(s) ? FREE_SEGMENT : split.has(family) ? plainName(typeName) : family;
    const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, s.date);
    const tonnage = computeSessionTonnage(s.sets, bw);
    if (!map.has(key)) map.set(key, { key, typeName, programName, points: [] });
    const segment = map.get(key)!;
    // Le nom le plus récent ; plusieurs programmes = pas de nom de programme.
    segment.typeName = typeName;
    if (segment.programName !== programName) segment.programName = undefined;
    map.get(key)!.points.push({
      sessionId: s.id, date: s.date, tonnage,
      isDeload: !!s.isDeload, isTest: s.sets.some(x => x.isTestMax),
    });
  });
  // Le dernier pratiqué d'abord.
  return [...map.values()].sort((a, b) => b.points[b.points.length - 1].date.localeCompare(a.points[a.points.length - 1].date));
}

// Les points où le record a été battu, dans l'ordre chronologique : le premier n'a rien battu.
export function recordBreaks<T>(chronological: T[], value: (p: T) => number, lowerIsBetter = false): T[] {
  const score = (p: T) => (lowerIsBetter ? -value(p) : value(p));
  let best = chronological.length ? score(chronological[0]) : 0;
  return chronological.slice(1).filter(p => {
    if (score(p) <= best) return false;
    best = score(p);
    return true;
  });
}

// Tout ce qui a été soulevé sur la période, face à la période de même durée juste avant (rien sur « Tout »).
export function totalTonnage(segments: VolumeSegment[], period: Period, today: string) {
  const points = segments.flatMap(s => s.points).filter(p => p.date <= today);
  const sum = (list: VolumePoint[]) => list.reduce((a, p) => a + p.tonnage, 0);
  const current = points.filter(p => inPeriod(p.date, period, today));
  if (current.length === 0) return null;
  const start = periodStart(period, today);
  const previous = start ? sum(points.filter(p => inPeriod(p.date, period, addDays(start, -1)))) : 0;
  return { total: sum(current), deltaPct: previous > 0 ? ((sum(current) - previous) / previous) * 100 : null };
}

// Exercices faits avec un autre matériel qu'à la séance comparée d'avant : la barre de tonnage
// n'est alors pas tout à fait comparable.
export function equipmentChanges(session: SessionLog, previous: SessionLog): string[] {
  const variants = (s: SessionLog) => {
    const out = new Map<string, string>();
    s.sets.filter(x => x.completed && !x.isWarmup).forEach(x => {
      const base = splitEquipmentVariant(x.exerciseName).base;
      const { equipmentLabel, unilateral } = resolveSetVariant(x);
      const plain = FORCE_ELIGIBLE_MOVEMENTS.some(m => m === base) ? EQUIPMENT_LABELS.barre : 'sans matériel';
      if (!out.has(base)) out.set(base, [equipmentLabel ?? plain, unilateral ? 'unilatéral' : ''].filter(Boolean).join(' '));
    });
    return out;
  };
  const before = variants(previous);
  return [...variants(session)].flatMap(([name, now]) => {
    const was = before.get(name);
    return was && was.toLowerCase() !== now.toLowerCase() ? [`${name} : ${now} au lieu de ${was}`] : [];
  });
}

// ---------- Cardio ----------

// Allure comparable seulement à activité égale ; Hyrox et « Autre » mélangent des formats.
const PACE_TYPES: CardioActivityType[] = ['Course à pied', 'Natation', 'Vélo'];

export function cardioStats<T extends CardioSession>(sessions: T[], filter: CardioActivityType | null, period: Period, today: string) {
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
  items = items.filter(i => i.date); // une activité sans date (ancien défaut) ne doit pas faire planter la page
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
  const first = data.sessions.map(s => s.date).sort()[0];
  if (!data.weeklyGoal || !first) return null;
  const hit = (monday: string) =>
    data.sessions.filter(s => s.date >= monday && s.date <= addDays(monday, 6) && s.date <= today).length >= goalForWeek(data, monday);
  const weeks: boolean[] = []; // de la plus récente à la plus ancienne
  if (hit(mondayOf(today))) weeks.push(true);
  for (let m = addDays(mondayOf(today), -7); m >= mondayOf(first); m = addDays(m, -7)) {
    // La semaine du tout début, commencée en cours de route, n'est jamais comptée comme ratée.
    if (m === mondayOf(first) && first > m && !hit(m)) continue;
    weeks.push(hit(m));
  }
  const shown = period === 'all' ? weeks : weeks.slice(0, period === 'week' ? 1 : period === 'quarter' ? 13 : 4);
  const missed = weeks.indexOf(false);
  let run = 0;
  const best = weeks.reduce((max, ok) => { run = ok ? run + 1 : 0; return Math.max(max, run); }, 0);
  return { hit: shown.filter(Boolean).length, total: shown.length, streak: missed === -1 ? weeks.length : missed, best };
}

// Plus grand nombre de jours d'affilée sans muscu ni cardio sur la période, avec le premier et le
// dernier jour de cet arrêt (le plus récent si plusieurs ont la même durée). Aujourd'hui n'est pas
// fini : il ne compte pas.
export function longestPauseSpan(data: AppData, period: Period, today: string): { days: number; from: string | null; to: string | null } | null {
  const dates = new Set([...data.sessions, ...(data.cardioSessions ?? [])].map(s => s.date));
  if (!dates.size) return null;
  // Les jours d'avant la toute première séance ne sont pas une pause.
  const oldest = [...dates].sort()[0];
  const start = periodStart(period, today);
  const first = start && start > oldest ? start : oldest;
  let run = 0;
  let runFrom = first;
  const best: { days: number; from: string | null; to: string | null } = { days: 0, from: null, to: null };
  for (let d = first; d < today; d = addDays(d, 1)) {
    if (dates.has(d)) { run = 0; continue; }
    if (!run) runFrom = d;
    run += 1;
    if (run >= best.days) Object.assign(best, { days: run, from: runFrom, to: d });
  }
  return best;
}

export const longestPause = (data: AppData, period: Period, today: string): number | null =>
  longestPauseSpan(data, period, today)?.days ?? null;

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

// Séances ordinaires (ni deload, ni test, ni séance libre) : celles qui ont la photo du prévu, et le nombre total
// pour dire sur combien la comparaison porte.
export function plannedRows(sessions: SessionLog[], period: Period, today: string, workoutTypes: AppData['workoutTypes'] = []) {
  const ordinary = sessions
    .filter(s => inPeriod(s.date, period, today) && !s.isDeload && !isFreeSession(s) && !s.sets.some(x => x.isTestMax))
    .sort((a, b) => a.date.localeCompare(b.date));
  const rows: PlannedRow[] = ordinary.flatMap(session => {
    const comparison = comparePlan({ sets: session.sets, plan: session.plan ?? planFromProgram(session, workoutTypes) });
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
    partial: status('partial'),
    skipped: status('skipped'),
    repsPlanned: sum(c => c.repsPlanned),
    repsDone: sum(c => c.repsDone),
  };
}

// Séries prévues et faites, additionnées par semaine (lundi).
export function setsByWeek(rows: PlannedRow[]) {
  const weeks = new Map<string, { start: string; planned: number; done: number }>();
  rows.forEach(({ session, comparison }) => {
    const start = mondayOf(session.date);
    const week = weeks.get(start) ?? { start, planned: 0, done: 0 };
    week.planned += comparison.setsPlanned;
    week.done += comparison.setsDone;
    weeks.set(start, week);
  });
  return [...weeks.values()].sort((a, b) => a.start.localeCompare(b.start));
}

// « 6 séances », ou « données pour 3 séances sur 5 » quand des anciennes n'ont rien enregistré.
export const coverage = (withData: number, total: number) =>
  withData === total ? `${withData} séance${withData > 1 ? 's' : ''}` : `données pour ${withData} séance${withData > 1 ? 's' : ''} sur ${total}`;

// ---------- Couleur d'une évolution ----------

