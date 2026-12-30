// Ce que mes amis pourront lire : un résumé, fabriqué ici à partir de mes données.
// Rien d'autre ne sort : ni ressenti, ni RPE, ni notes, ni poids du corps.
import { countsForCardioGoal, finisherEntries } from '@/lib/sessionCardio';
import { EQUIPMENT_LABELS, type AppData, type SessionLog, type SetLog } from '@/lib/types';
import { fairPair } from '@/lib/otherMachine';
import { bestSuccessfulSet, computeBodyweightAdjustedE1RM, computeSessionTonnage } from '@/lib/tonnage';
import { addDays, comparisonKey } from '@/lib/statsPage';
import { ratesEachSet } from '@/lib/strengthStandards';
import { sessionsBefore } from '@/lib/sessionOrder';
import { latestRecord } from '@/lib/exerciseProgress';
import { formatLoad } from '@/lib/formatLoad';
import { formatKm } from '@/lib/cardio';
import { withoutGarmin } from '@/lib/garmin';
import { goalForWeek } from '@/lib/goalHistory';
import { skippedWork } from '@/lib/skipped';
import { splitEquipmentVariant } from '@/lib/exerciseNormalize';
import { sessionMuscles } from '@/lib/muscles';
import { countSeries, sessionMethodOf } from '@/lib/seriesCount';
import { isFreeSession } from '@/lib/freeSession';
import { lastTimeFor, sameExercise } from '@/lib/freeHistory';
import { activeProgram, friendProgram, isAssisted, monthMuscles, programWeek, strengthOf } from './profile';
import type { FriendRecord, Pin, PostData, PostExercise, Stats } from './model';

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

/** Le texte écrit pour les amis. La note personnelle (`notes`) ne part jamais. */
const captionOf = (s: { friendCaption?: string }) => s.friendCaption?.trim().slice(0, 300) || undefined;

export function sessionPost(session: SessionLog, data: AppData): PostData {
  const sets = session.sets.filter(done);
  const earlier = sessionsBefore(data.sessions, session);
  // Une séance libre ne se compare à aucune autre : seulement exercice par exercice.
  // Allégée par un deload non plus : elle paraîtrait en baisse alors que c'est voulu.
  const previous = isFreeSession(session) || session.isDeload ? undefined : earlier.find((s) => s.workoutTypeId === session.workoutTypeId);
  const template = data.workoutTypes.flatMap((w) => w.exercises);
  const pcts: number[] = [];
  const missing = skippedWork(session);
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
    const missed = missing.sets.find((s) => s.exerciseId === first.exerciseId)?.reps.length;
    if (missed) item.missed = missed;
    if (method && method !== 'none') item.method = METHOD[method];
    else if (group.some((s) => s.dropSetStage)) item.method = 'Dropset';
    const equipment = first.equipment ?? exercise?.equipment;
    if (equipment) item.equipment = EQUIPMENT_LABELS[equipment];
    if (first.unilateral ?? exercise?.unilateral) item.unilateral = true;
    const best = bestSuccessfulSet(group.filter((s) => s.weight > 0), e1rm);
    // Sur une autre machine que d'habitude : ni record, ni pourcentage.
    if (best && !best.otherMachine) {
      const key = comparisonKey(best);
      const before = session.isDeload ? undefined : isFreeSession(session)
        ? bestSuccessfulSet((lastTimeFor(earlier, best, data.workoutTypes)?.sets ?? []).filter((s) => done(s) && s.weight > 0 && sameExercise(s, best)), e1rm)
        : previous && bestOf(previous.sets, key);
      if (before) { item.pct = pctBetween(e1rm(best), e1rm(before)); pcts.push(item.pct); }
      const all = earlier.flatMap((s) => s.sets).filter((s) => done(s) && s.weight > 0 && comparisonKey(s) === key);
      if (all.length && !isAssisted(best) && e1rm(best) > Math.max(...all.map(e1rm))) { item.record = true; item.best = setLines([{ ...best, dropSetStage: undefined }])[0]; record ??= item.name; }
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

  const muscles = sessionMuscles(session, data);
  const tonnage = computeSessionTonnage(session.sets, undefined);
  let compare: PostData['compare'] = null;
  if (previous) {
    const [now, then] = fairPair(session.sets, previous.sets);
    const volume = pctBetween(computeSessionTonnage(now, undefined), computeSessionTonnage(then, undefined));
    const rm = pcts.length ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10 : 0;
    // Même règle que le récapitulatif : le 1RM estimé pèse plus que le tonnage.
    const score = rm / 3 + volume / 10;
    // Tout a été fait sur une autre machine : rien à comparer.
    if (then.length || pcts.length || !previous.sets.length) compare = { verdict: score >= 1 ? 'better' : score <= -1 ? 'below' : 'similar', volume, rm };
  }

  return {
    kind: 'm',
    title: session.workoutTypeName,
    at: session.endTime ?? session.startTime ?? undefined,
    caption: captionOf(session),
    duration: session.duration,
    reps: sets.filter((s) => !s.timed).reduce((n, s) => n + s.reps, 0),
    sets: countSeries(session.sets, sessionMethodOf(data.workoutTypes, session.methodSettings)),
    tonnage: Math.round(tonnage),
    record,
    compare,
    skipped: missing.exercises.length || undefined,
    ...(session.isDeload ? { deload: true } : {}),
    ...(session.cardio?.length ? { cardio: session.cardio.map(({ machine, customLabel, durationMinutes, distanceKm, level }) => ({ machine, customLabel, durationMinutes, distanceKm, level })) } : {}),
    ...(Object.keys(muscles).length ? { muscles, female: data.gender === 'F' } : {}),
    blocks,
  };
}

/** Les séances à publier : les plus récentes, muscu et cardio. */
export function buildPosts(data: AppData, limit = PUBLISHED_SESSIONS, only?: Set<string>): { id: string; post_date: string; data: PostData }[] {
  data = withoutGarmin(data);
  const muscu = [...data.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit)
    .filter((s) => !only || only.has(s.id))
    .map((s) => ({ id: s.id, post_date: s.date, data: sessionPost(s, data) }));
  const cardio = [...(data.cardioSessions ?? [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit)
    .filter((c) => !only || only.has(c.id))
    .map((c) => ({
      id: c.id,
      post_date: c.date,
      data: {
        kind: 'c' as const,
        title: c.activityType === 'Autre' ? c.customActivityLabel || 'Cardio' : c.activityType,
        caption: captionOf(c),
        duration: c.durationMinutes,
        distanceKm: c.distanceKm,
      },
    }));
  return [...muscu, ...cardio];
}

/** Mes `count` séances les plus récentes, muscu et cardio mélangées, telles qu'elles sont sur le téléphone. */
export function myPosts(data: AppData, count: number) {
  const mine = withoutGarmin(data);
  const newest = [...mine.sessions, ...(mine.cardioSessions ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  return {
    posts: buildPosts(data, Infinity, new Set(newest.slice(0, count).map((s) => s.id))).sort((a, b) => b.post_date.localeCompare(a.post_date)),
    more: newest.length > count,
  };
}

const PIN_DEFAULTS = ['Meilleur 1RM estimé', 'Dernier record', 'Exercice favori'];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monday = (date: string) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};

/** Semaines de suite où l'objectif muscu est atteint ; la semaine en cours ne compte que si elle l'est déjà. */
export function goalStreak(data: AppData, today: string): number {
  const week = monday(today);
  let streak = 0;
  for (let i = 0; i < 520; i++) {
    const from = iso(week), to = iso(new Date(week.getFullYear(), week.getMonth(), week.getDate() + 6));
    const count = data.sessions.filter((s) => s.date >= from && s.date <= to).length;
    const reached = count > 0 && count >= goalForWeek(data, from);
    if (reached) streak++;
    else if (i > 0) break;
    week.setDate(week.getDate() - 7);
  }
  return streak;
}

/** Toutes les épingles que mes données permettent de calculer. */
export function availablePins(data: AppData, today = iso(new Date())): Pin[] {
  data = withoutGarmin(data);
  const sets = data.sessions.flatMap((s) => s.sets.map((x) => ({ ...x, date: s.date }))).filter((s) => done(s) && !s.otherMachine && s.weight > 0);
  // Mode Complet avec des exercices en Force : le meilleur 1RM et la plus lourde charge ne comptent qu'eux.
  // Sinon (mode Simple, ou aucun exercice en Force) : tous les exercices.
  const forceOnly = data.experienceMode !== 'simple' && !!data.forceExercises?.length;
  const ranked = forceOnly ? sets.filter((s) => ratesEachSet(s.exerciseName, data.forceExercises)) : sets;
  // Un exercice assisté ne passe jamais devant une vraie charge. S'il n'y a que lui : l'aide la plus faible
  // réussie, en négatif. Pas de formule de 1RM dessus : il faudrait le poids du corps, qui n'est jamais partagé.
  const top = bestSuccessfulSet(ranked.filter((s) => !isAssisted(s)), e1rm);
  const doneAll = data.sessions.flatMap((s) => s.sets).filter((s) => done(s) && !s.timed && (!forceOnly || ratesEachSet(s.exerciseName, data.forceExercises)));
  const helped = top ? undefined : bestSuccessfulSet(doneAll.filter((s) => s.weight !== 0 && isAssisted(s)), (s) => -Math.abs(s.weight));
  // Déjà fait sans aide : ce serait faux d'afficher l'aide comme son meilleur niveau.
  const unaided = helped && doneAll.some((s) => s.weight === 0 && !isAssisted(s) && splitEquipmentVariant(s.exerciseName).base === splitEquipmentVariant(helped.exerciseName).base);
  const heavy = ranked.reduce<SetLog | undefined>((a, b) => (!a || b.weight > a.weight ? b : a), undefined);
  // Exercice favori : le plus souvent fait sur les 30 derniers jours (aujourd'hui compris).
  const month30 = addDays(today, -29);
  const count = new Map<string, number>();
  data.sessions.filter((s) => s.date >= month30 && s.date <= today).forEach((s) => new Set(s.sets.filter(done).map((x) => x.exerciseName)).forEach((n) => count.set(n, (count.get(n) ?? 0) + 1)));
  const favorite = [...count].sort((a, b) => b[1] - a[1])[0];

  const recent = [...data.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, PUBLISHED_SESSIONS);
  let monthRecords = 0;
  for (const s of recent) {
    if (!s.date.startsWith(today.slice(0, 7))) continue;
    monthRecords += (sessionPost(s, data).blocks?.flatMap((b) => b.items) ?? []).filter((x) => x.record).length;
  }

  const [newest] = lastRecords(data);
  const last = newest && `${newest.name} · ${newest.line}`;

  // Progression : charge maxi d'aujourd'hui contre celle d'il y a 3 mois, sur le mouvement qui a le plus monté.
  const limit = new Date(`${today}T12:00:00`);
  limit.setMonth(limit.getMonth() - 3);
  const before = new Map<string, number>(), now = new Map<string, number>();
  sets.forEach((s) => {
    const key = comparisonKey(s);
    if (s.date <= iso(limit)) before.set(key, Math.max(before.get(key) ?? 0, s.weight));
    now.set(key, Math.max(now.get(key) ?? 0, s.weight));
  });
  const gain = [...before].map(([k, w]) => [k, now.get(k)! - w] as const).sort((a, b) => b[1] - a[1])[0];
  const sbd = ['Squat', 'Développé couché', 'Soulevé de terre'].map((m) => now.get(m));

  const program = activeProgram(data);
  const programLabel = program && `${program.name} · semaine ${programWeek(data, today)}`;

  const cardio = data.cardioSessions ?? [];
  const month = [...cardio, ...finisherEntries(data.sessions)].filter((c) => c.date.startsWith(today.slice(0, 7))).reduce((n, c) => n + (c.distanceKm ?? 0), 0);
  const longest = cardio.reduce<(typeof cardio)[number] | undefined>((a, b) => ((b.distanceKm ?? 0) > (a?.distanceKm ?? 0) ? b : a), undefined);
  const pace = cardio.filter((c) => c.activityType === 'Course à pied' && (c.distanceKm ?? 0) >= 1 && c.durationMinutes > 0)
    .map((c) => ({ km: c.distanceKm!, sec: Math.round((c.durationMinutes * 60) / c.distanceKm!) })).sort((a, b) => a.sec - b.sec)[0];
  const streak = goalStreak(data, today);

  const pins: (Pin | false | undefined)[] = [
    top && ['Meilleur 1RM estimé', `${top.exerciseName} · ${formatLoad(Math.round(e1rm(top)))} kg`],
    helped && !unaided && ['Meilleur 1RM estimé', `${helped.exerciseName} · -${String(Math.abs(helped.weight)).replace('.', ',')} kg`],
    last !== undefined && ['Dernier record', last, true],
    favorite && ['Exercice favori', `${favorite[0]} · ${favorite[1]} fois en 30 jours`],
    streak > 0 && ['Semaines d’objectif d’affilée', `${streak} semaine${streak > 1 ? 's' : ''}`],
    heavy && ['Charge la plus lourde', `${heavy.exerciseName} · ${formatLoad(heavy.weight)} kg`],
    monthRecords > 0 && ['Records battus ce mois-ci', `${monthRecords} record${monthRecords > 1 ? 's' : ''}`, true],
    gain && gain[1] > 0 && ['Progression sur 3 mois', `${gain[0]} · +${formatLoad(Math.round(gain[1] * 100) / 100)} kg`, true],
    sbd.every(Boolean) && ['Total SBD', `${formatLoad(sbd.reduce((a, b) => a! + b!, 0)!)} kg`],
    programLabel !== undefined && ['Programme en cours', programLabel],
    longest && ['Plus longue sortie', `${longest.activityType} · ${formatKm(longest.distanceKm!)}`],
    pace && ['Meilleure allure', `${Math.floor(pace.sec / 60)}:${String(pace.sec % 60).padStart(2, '0')} / km sur ${formatKm(pace.km)}`],
    month > 0 && ['Distance ce mois-ci', formatKm(Math.round(month * 10) / 10)],
  ];
  return pins.filter(Boolean) as Pin[];
}

/** Le record du jour `s` refait à l'identique depuis, sans être battu : la date de la dernière fois. */
function sinceEqualled(record: FriendRecord, s: SessionLog, data: AppData): FriendRecord {
  const best = bestSuccessfulSet(s.sets.filter((x) => done(x) && x.weight > 0 && x.exerciseName === record.name), e1rm);
  if (!best) return record;
  const key = comparisonKey(best);
  const since = data.sessions.filter((x) => x.date >= s.date)
    .flatMap((x) => x.sets.filter((y) => done(y) && y.weight > 0 && comparisonKey(y) === key).map((set) => ({ set, date: x.date, weight: set.weight, reps: set.reps })));
  const now = latestRecord(since, (x) => e1rm(x.set));
  if (!now || e1rm(now.best.set) !== e1rm(best) || now.latest.date === record.date) return record;
  // Même identifiant : un record déjà félicité ne se félicite pas une deuxième fois.
  return { ...record, line: setLines([{ ...now.latest.set, dropSetStage: undefined }])[0], date: now.latest.date };
}

/** Les séances anciennes dont un record vient d'être égalé dans une séance récente. */
function equalledOrigins(recent: SessionLog[], older: SessionLog[]): SessionLog[] {
  const reached = new Map<string, { value: number; session: SessionLog }>();
  // De la plus ancienne à la plus récente : on garde la première fois où le record a été atteint.
  for (const s of [...older].reverse()) for (const x of s.sets) {
    if (!done(x) || !(x.weight > 0)) continue;
    const key = comparisonKey(x), value = e1rm(x);
    if (value > (reached.get(key)?.value ?? -Infinity)) reached.set(key, { value, session: s });
  }
  const origins = recent.flatMap((s) => s.sets.filter((x) => done(x) && x.weight > 0)).flatMap((x) => {
    const r = reached.get(comparisonKey(x));
    return r && r.value === e1rm(x) ? [r.session] : [];
  });
  return [...new Set(origins)];
}

/** Les trois derniers records, parmi les séances publiées et ceux qu'elles égalent. */
/** `skip` : records déjà montrés ailleurs, écartés avant de garder les trois derniers. */
export function lastRecords(data: AppData, skip?: (session: SessionLog, exercise: string) => boolean): FriendRecord[] {
  const out: FriendRecord[] = [];
  const sorted = [...data.sessions].sort((a, b) => b.date.localeCompare(a.date));
  const recent = sorted.slice(0, PUBLISHED_SESSIONS);
  for (const s of [...recent, ...equalledOrigins(recent, sorted.slice(PUBLISHED_SESSIONS))]) {
    for (const x of sessionPost(s, data).blocks?.flatMap((b) => b.items) ?? []) {
      if (x.record && !skip?.(s, x.name)) out.push(sinceEqualled({ id: `${s.id}:${x.name}`.slice(0, 200), name: x.name, line: x.best ?? x.lines[0], date: s.date }, s, data));
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
}

/** Mes séances prévues, sans leur nom ni leur contenu : le jour, et muscu ou cardio. */
export const plannedDays = (data: Pick<AppData, 'plannedSessions'>, today: string): NonNullable<Stats['planned']> =>
  (data.plannedSessions ?? []).filter((p) => p.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 40)
    .map((p) => (p.cardio ? { d: p.date, k: 'c' as const, a: p.cardio.activityType } : { d: p.date, k: 'm' as const }));

export function buildStats(data: AppData, chosen: string[] = PIN_DEFAULTS, joined?: string, today = iso(new Date())): Stats {
  data = withoutGarmin(data);
  const cardio = data.cardioSessions ?? [];
  const tonnage = data.sessions.reduce((n, s) => n + computeSessionTonnage(s.sets, undefined), 0);
  return {
    muscuGoal: data.weeklyGoal,
    cardioGoal: data.cardioWeeklyGoal ?? 0,
    ...(joined ? { joined } : {}),
    ...(data.profileIcon ? { icon: data.profileIcon } : {}),
    ...(data.profileColor ? { iconColor: data.profileColor } : {}),
    sessions: data.sessions.length + cardio.length,
    tonnage: Math.round(tonnage),
    distanceKm: Math.round([...cardio, ...finisherEntries(data.sessions)].reduce((n, c) => n + (c.distanceKm ?? 0), 0) * 10) / 10,
    done: [...data.sessions.map((s) => ({ d: s.date, k: 'm' as const, t: s.endTime })), ...cardio.map((c) => ({ d: c.date, k: 'c' as const, a: c.activityType })),
      // Même règle que cardioGoalDates : une fois chaque séance qui finit par assez de cardio.
      ...data.sessions.filter(countsForCardioGoal).map((s) => ({ d: s.date, k: 'c' as const, a: s.cardio![0].machine }))]
      .sort((a, b) => b.d.localeCompare(a.d)).slice(0, 80),
    ...(data.hidePlanned ? {} : { planned: plannedDays(data, today) }),
    pins: availablePins(data).filter((p) => chosen.includes(p[0])).slice(0, 3),
    program: friendProgram(data, today),
    muscles: monthMuscles(data, today),
    female: data.gender === 'F',
    ...(data.gender ? { gender: data.gender } : {}),
    records: lastRecords(data),
    lifts: strengthOf(data).lifts,
  };
}
