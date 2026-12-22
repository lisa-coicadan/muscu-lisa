// Espace admin : comprendre comment chaque personne utilise l'app, et croiser les informations
// (par statut, mode, onglet ouvert, choix du RPE, exercice en Force). Module pur, sans React.
// Les chiffres bruts viennent de la fonction SQL admin_people (supabase/migrations/20261222000000_admin_people.sql).
import { RPE_LEVELS, type RpeLevel } from './rpeLevel';

export interface AdminPerson {
  userId: string;
  email: string;
  pseudo: string;
  createdAt: string;
  appVersion: string | null;
  lastSeenAt: string | null;
  lastSyncAt: string | null;
  importCompletedAt: string | null;
  declaredSessionCount: number | null;
  sessionsTotal: number;
  cardioTotal: number;
  /** Réglages tels qu'enregistrés : null = jamais choisi (l'app applique la valeur par défaut). */
  mode: 'simple' | 'complete' | null;
  rpeLevel: RpeLevel | null;
  forceExercises: string[] | null;
  /** Séances des 120 derniers jours : date, durée (min) et séries faites. */
  days: { d: string; min: number | null; sets: number }[];
  cardioDays: string[];
  programs: { name: string; total: number; last30: number }[];
  /** Exercices des 30 derniers jours : séries faites et RPE moyen (null si jamais noté). */
  exercises30d: { name: string; sets: number; rpe: number | null }[];
  opens30d: number;
  opensPrev30d: number;
  activeDays30d: number;
  /** Onglets ouverts sur 30 jours : calendrier, seance, stats, amis, moi. */
  tabs30d: Record<string, number>;
  features30d: { name: string; detail: string | null; count: number }[];
  started30d: number;
  saved30d: number;
  /** « Supprimer la séance » ou brouillon abandonné (noté depuis le 21 décembre). */
  abandoned30d: number;
  /** Dont retours dans l'app après au moins une minute ailleurs (depuis le 21 décembre). */
  resumes30d: number;
  /** Écrans secondaires ouverts (récap, historique d'exercice, réglages de séance, cardio…). */
  screens30d: Record<string, number>;
  /** Commencées puis ni enregistrées, ni abandonnées, ni gardées en brouillon dans les 6 heures. */
  unfinished30d: number;
  drafted30d: number;
  resumed30d: number;
}

export type Segment = 'regulier' | 'occasionnel' | 'decroche' | 'nouveau' | 'jamais';

export const SEGMENTS: { value: Segment; label: string; help: string }[] = [
  { value: 'regulier', label: 'Régulier', help: 'une séance au moins 3 semaines sur les 4 dernières' },
  { value: 'occasionnel', label: 'Occasionnel', help: 'des séances, mais pas toutes les semaines' },
  { value: 'decroche', label: 'Décroche', help: 'aucune séance depuis 14 jours ou plus' },
  { value: 'nouveau', label: 'Nouveau', help: 'compte créé il y a moins de 14 jours' },
  { value: 'jamais', label: 'Jamais lancé', help: 'aucune séance enregistrée' },
];

export const TABS: { value: string; label: string }[] = [
  { value: 'seance', label: 'Séance' },
  { value: 'calendrier', label: 'Calendrier' },
  { value: 'stats', label: 'Stats' },
  { value: 'amis', label: 'Amis' },
  { value: 'moi', label: 'Moi' },
];

export const segmentLabel = (s: Segment) => SEGMENTS.find((x) => x.value === s)!.label;
export const rpeLabel = (r: RpeLevel) => RPE_LEVELS.find((x) => x.value === r)?.label ?? r;
export const modeLabel = (m: 'simple' | 'complete') => (m === 'simple' ? 'Simple' : 'Complet');

// ---------- dates (toujours en UTC pur : « YYYY-MM-DD » sans heure locale) ----------

const dayNum = (d: string) => Math.floor(Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / 86_400_000);
/** Jours écoulés entre deux dates « YYYY-MM-DD » (ou ISO), b - a. */
export const daysBetween = (a: string, b: string) => dayNum(b) - dayNum(a);

// ---------- résumé d'une personne ----------

export interface PersonSummary {
  person: AdminPerson;
  segment: Segment;
  accountAgeDays: number;
  sessions30d: number;
  sessionsPrev30d: number;
  /** Séances par semaine sur les 8 dernières semaines, la plus ancienne d'abord. */
  weeks8: number[];
  activeWeeks4: number;
  activeWeeks8: number;
  lastSession: string | null;
  daysSinceLast: number | null;
  avgMinutes: number | null;
  avgSets: number | null;
  cardio30d: number;
  /** Valeurs appliquées par l'app (le réglage, ou sa valeur par défaut). */
  mode: 'simple' | 'complete';
  modeChosen: boolean;
  rpe: RpeLevel;
  rpeChosen: boolean;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function summarize(p: AdminPerson, today: string): PersonSummary {
  const ago = (d: string) => daysBetween(d, today);
  const recent = p.days.filter((x) => ago(x.d) >= 0);
  const sessions30d = recent.filter((x) => ago(x.d) < 30).length;
  const sessionsPrev30d = recent.filter((x) => ago(x.d) >= 30 && ago(x.d) < 60).length;
  const weeks8 = Array.from({ length: 8 }, (_, i) => {
    const from = 7 * (7 - i);
    return recent.filter((x) => ago(x.d) >= from && ago(x.d) < from + 7).length;
  });
  const activeWeeks4 = weeks8.slice(4).filter((n) => n > 0).length;
  const activeWeeks8 = weeks8.filter((n) => n > 0).length;
  const lastSession = recent.length ? recent.reduce((m, x) => (x.d > m ? x.d : m), recent[0].d) : null;
  const daysSinceLast = lastSession ? ago(lastSession) : null;
  const last30 = recent.filter((x) => ago(x.d) < 30);
  const minutes = last30.map((x) => x.min).filter((m): m is number => m != null && m > 0);
  const sets = last30.map((x) => x.sets).filter((n) => n > 0);
  const accountAgeDays = Math.max(0, daysBetween(p.createdAt, today));
  const mode = p.mode ?? 'complete';
  const rpe = p.rpeLevel ?? (mode === 'simple' ? 'none' : 'force');

  let segment: Segment;
  if (accountAgeDays < 14) segment = 'nouveau';
  else if (p.sessionsTotal === 0 && p.cardioTotal === 0) segment = 'jamais';
  else if (daysSinceLast == null || daysSinceLast >= 14) segment = 'decroche';
  else if (activeWeeks4 >= 3) segment = 'regulier';
  else segment = 'occasionnel';

  const m = avg(minutes);
  const s = avg(sets);
  return {
    person: p, segment, accountAgeDays, sessions30d, sessionsPrev30d, weeks8, activeWeeks4, activeWeeks8,
    lastSession, daysSinceLast,
    avgMinutes: m == null ? null : Math.round(m), avgSets: s == null ? null : round1(s),
    cardio30d: p.cardioDays.filter((d) => ago(d) >= 0 && ago(d) < 30).length,
    mode, modeChosen: p.mode != null, rpe, rpeChosen: p.rpeLevel != null,
  };
}

/** « +3 », « −2 » ou « = » : évolution par rapport aux 30 jours d'avant. */
export function trend(now: number, before: number): { label: string; dir: 'up' | 'down' | 'same' } {
  const d = now - before;
  if (d === 0) return { label: '=', dir: 'same' };
  return d > 0 ? { label: `+${d}`, dir: 'up' } : { label: `−${-d}`, dir: 'down' };
}

/** Tri de la liste : la dernière séance la plus récente d'abord, « jamais » à la fin. */
export function sortByActivity(list: PersonSummary[]): PersonSummary[] {
  return [...list].sort((a, b) => (a.daysSinceLast ?? 1e9) - (b.daysSinceLast ?? 1e9) || a.person.pseudo.localeCompare(b.person.pseudo));
}

/** Ordre de la liste « Personnes » : l'app ouverte le plus récemment en haut, « jamais notée » à la fin (ordre reçu gardé à égalité). */
export function sortByLastOpen(list: PersonSummary[]): PersonSummary[] {
  const at = (s: PersonSummary) => (s.person.lastSeenAt && Date.parse(s.person.lastSeenAt)) || 0;
  return [...list].sort((a, b) => at(b) - at(a));
}

/** Temps écoulé depuis la dernière ouverture : « à l’instant », « il y a 5 min », « il y a 2 h », « il y a 3 jours ». */
export function openedAgo(iso: string | null | undefined, now: number): string | null {
  const t = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(t)) return null;
  const min = Math.floor((now - t) / 60_000);
  if (min < 1) return 'à l’instant'; // aussi quand l'horloge du téléphone retarde un peu
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  return `il y a ${d} jour${d > 1 ? 's' : ''}`;
}

// ---------- filtres croisés ----------

export interface AdminFilters {
  segment: 'all' | Segment;
  mode: 'all' | 'simple' | 'complete' | 'unset';
  tab: 'all' | string;
  rpe: 'all' | RpeLevel;
  force: 'all' | string;
  /** Raccourcis des tuiles du haut : qui est derrière chaque chiffre. */
  quick: 'all' | QuickFilter;
}

export type QuickFilter = 'active7' | 'active30' | 'joinedWeek' | 'joinedMonth';
export const QUICK_LABELS: Record<QuickFilter, string> = {
  active7: 'Actifs cette semaine',
  active30: 'Au moins une séance sur 30 jours',
  joinedWeek: 'Inscrits cette semaine',
  joinedMonth: 'Inscrits ce mois-ci',
};

export const NO_FILTERS: AdminFilters = { segment: 'all', mode: 'all', tab: 'all', rpe: 'all', force: 'all', quick: 'all' };

/** Début de la semaine (lundi) et du mois de « today », au format YYYY-MM-DD. */
function periodStarts(today: string) {
  const t = new Date(`${today}T00:00:00Z`);
  const monday = new Date(t); monday.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return { week: monday.toISOString().slice(0, 10), month: `${today.slice(0, 7)}-01` };
}

function matchesQuick(s: PersonSummary, q: AdminFilters['quick'], today: string): boolean {
  if (q === 'all') return true;
  if (q === 'active7') return s.daysSinceLast != null && s.daysSinceLast < 7;
  if (q === 'active30') return s.sessions30d > 0;
  const day = s.person.createdAt.slice(0, 10);
  const { week, month } = periodStarts(today);
  return day <= today && day >= (q === 'joinedWeek' ? week : month);
}

const norm = (s: string) => s.trim().toLowerCase();
/** Nom d'exercice lisible : espaces en trop retirés, première lettre en majuscule. */
export const cleanName = (s: string) => { const t = s.trim().replace(/\s+/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };

export function applyFilters(list: PersonSummary[], f: AdminFilters, today = new Date().toISOString().slice(0, 10)): PersonSummary[] {
  return list.filter((s) =>
    matchesQuick(s, f.quick ?? 'all', today)
    && (f.segment === 'all' || s.segment === f.segment)
    && (f.mode === 'all' || (f.mode === 'unset' ? !s.modeChosen : s.modeChosen && s.mode === f.mode))
    && (f.tab === 'all' || (s.person.tabs30d[f.tab] ?? 0) > 0)
    && (f.rpe === 'all' || s.rpe === f.rpe)
    && (f.force === 'all' || (s.person.forceExercises ?? []).some((x) => norm(x) === norm(f.force))));
}

export const activeFilterCount = (f: AdminFilters) => Object.values(f).filter((v) => v !== 'all').length;

// ---------- répartitions d'un groupe ----------

export interface GroupStats {
  people: number;
  segments: { value: Segment; label: string; count: number }[];
  modes: { label: string; count: number }[];
  rpe: { value: RpeLevel; label: string; count: number; chosen: number }[];
  tabs: { value: string; label: string; people: number; views: number }[];
  force: { name: string; people: number }[];
  exercises: { name: string; sets: number; people: number; rpe: number | null }[];
  features: { name: string; detail: string | null; people: number; count: number }[];
  screens: { value: string; people: number; views: number }[];
  avgSessions30d: number | null;
  avgMinutes: number | null;
  avgSets: number | null;
  avgOpens30d: number | null;
  avgActiveDays30d: number | null;
  sessions30d: number;
  sessionsPrev30d: number;
  started30d: number;
  saved30d: number;
  abandoned30d: number;
  unfinished30d: number;
  drafted30d: number;
}

export function groupStats(list: PersonSummary[]): GroupStats {
  const n = list.length;
  const count = (pred: (s: PersonSummary) => boolean) => list.filter(pred).length;
  const force = new Map<string, { name: string; people: number }>();
  const ex = new Map<string, { name: string; sets: number; people: number; rpeSum: number; rpeSets: number }>();
  const feats = new Map<string, { name: string; detail: string | null; people: number; count: number }>();
  for (const s of list) {
    for (const f of new Set((s.person.forceExercises ?? []).map(cleanName))) {
      const k = norm(f);
      const cur = force.get(k) ?? { name: f, people: 0 };
      cur.people += 1; force.set(k, cur);
    }
    for (const e of s.person.exercises30d) {
      const k = norm(e.name);
      const cur = ex.get(k) ?? { name: cleanName(e.name), sets: 0, people: 0, rpeSum: 0, rpeSets: 0 };
      cur.sets += e.sets; cur.people += 1;
      if (e.rpe != null) { cur.rpeSum += e.rpe * e.sets; cur.rpeSets += e.sets; }
      ex.set(k, cur);
    }
    for (const f of s.person.features30d) {
      const k = `${f.name}|${f.detail ?? ''}`;
      const cur = feats.get(k) ?? { name: f.name, detail: f.detail, people: 0, count: 0 };
      cur.people += 1; cur.count += f.count; feats.set(k, cur);
    }
  }
  const screenKeys = [...new Set(list.flatMap((s) => Object.keys(s.person.screens30d ?? {})))];
  const mean = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); const a = avg(v); return a == null ? null : round1(a); };
  const sum = (pick: (s: PersonSummary) => number) => list.reduce((a, s) => a + pick(s), 0);
  return {
    people: n,
    segments: SEGMENTS.map((x) => ({ value: x.value, label: x.label, count: count((s) => s.segment === x.value) })),
    modes: [
      { label: 'Simple', count: count((s) => s.modeChosen && s.mode === 'simple') },
      { label: 'Complet', count: count((s) => s.modeChosen && s.mode === 'complete') },
      { label: 'Jamais choisi (Complet par défaut)', count: count((s) => !s.modeChosen) },
    ],
    rpe: RPE_LEVELS.map((r) => ({ value: r.value, label: r.label, count: count((s) => s.rpe === r.value), chosen: count((s) => s.rpe === r.value && s.rpeChosen) })),
    tabs: TABS.map((t) => ({ ...t, people: count((s) => (s.person.tabs30d[t.value] ?? 0) > 0), views: sum((s) => s.person.tabs30d[t.value] ?? 0) })),
    force: [...force.values()].sort((a, b) => b.people - a.people || a.name.localeCompare(b.name)),
    exercises: [...ex.values()].sort((a, b) => b.sets - a.sets).slice(0, 12)
      .map((e) => ({ name: e.name, sets: e.sets, people: e.people, rpe: e.rpeSets ? round1(e.rpeSum / e.rpeSets) : null })),
    features: [...feats.values()].sort((a, b) => b.people - a.people || b.count - a.count),
    screens: screenKeys.map((k) => ({ value: k, people: count((s) => (s.person.screens30d?.[k] ?? 0) > 0), views: sum((s) => s.person.screens30d?.[k] ?? 0) }))
      .sort((a, b) => b.people - a.people || b.views - a.views),
    avgSessions30d: n ? round1(sum((s) => s.sessions30d) / n) : null,
    avgMinutes: mean(list.map((s) => s.avgMinutes)),
    avgSets: mean(list.map((s) => s.avgSets)),
    avgOpens30d: n ? round1(sum((s) => s.person.opens30d) / n) : null,
    avgActiveDays30d: n ? round1(sum((s) => s.person.activeDays30d) / n) : null,
    sessions30d: sum((s) => s.sessions30d),
    sessionsPrev30d: sum((s) => s.sessionsPrev30d),
    started30d: sum((s) => s.person.started30d),
    saved30d: sum((s) => s.person.saved30d),
    abandoned30d: sum((s) => s.person.abandoned30d),
    unfinished30d: sum((s) => s.person.unfinished30d ?? 0),
    drafted30d: sum((s) => s.person.drafted30d ?? 0),
  };
}

// ---------- détail d'une tuile (pop-up « qui est derrière ce chiffre ») ----------

export type TileKind = 'active7' | 'regulier' | 'decroche' | 'active30' | 'joinedWeek' | 'joinedMonth' | 'all';

const ago = (n: number) => (n === 0 ? 'aujourd’hui' : n === 1 ? 'hier' : `il y a ${n} jours`);
const lastLabel = (s: PersonSummary) =>
  s.daysSinceLast != null ? `dernière séance ${ago(s.daysSinceLast)}` : s.person.sessionsTotal > 0 ? 'dernière séance il y a plus de 4 mois' : 'aucune séance';

/** Les personnes d'une tuile, chacune avec la raison qui la place là, dans l'ordre le plus parlant. */
export function tileRows(kind: TileKind, list: PersonSummary[], today: string): { s: PersonSummary; detail: string }[] {
  const filters: Record<TileKind, Partial<AdminFilters>> = {
    active7: { quick: 'active7' }, regulier: { segment: 'regulier' }, decroche: { segment: 'decroche' }, active30: { quick: 'active30' },
    joinedWeek: { quick: 'joinedWeek' }, joinedMonth: { quick: 'joinedMonth' }, all: {},
  };
  const rows = applyFilters(list, { ...NO_FILTERS, ...filters[kind] }, today);
  const joinedDay = (s: PersonSummary) => s.person.createdAt.slice(0, 10);
  switch (kind) {
    case 'active30':
      return [...rows].sort((a, b) => b.sessions30d - a.sessions30d)
        .map((s) => ({ s, detail: `${s.sessions30d} séance${s.sessions30d > 1 ? 's' : ''} sur 30 j (${s.sessionsPrev30d} les 30 jours d’avant)` }));
    case 'regulier':
      return rows.map((s) => ({ s, detail: `${s.activeWeeks4} semaines actives sur 4 · ${lastLabel(s)}` }));
    case 'joinedWeek': case 'joinedMonth': case 'all':
      return [...rows].sort((a, b) => joinedDay(b).localeCompare(joinedDay(a)))
        .map((s) => ({ s, detail: `inscrit ${ago(s.accountAgeDays)} · ${s.person.sessionsTotal} séance${s.person.sessionsTotal > 1 ? 's' : ''}` }));
    default:
      return rows.map((s) => ({ s, detail: lastLabel(s) }));
  }
}

/** Nouveaux comptes : cette semaine (depuis lundi), ce mois (depuis le 1er) et au total. */
export function signups(people: AdminPerson[], today: string): { week: number; month: number; total: number } {
  const { week: weekStart, month: monthStart } = periodStarts(today);
  const day = (p: AdminPerson) => p.createdAt.slice(0, 10);
  return {
    week: people.filter((p) => day(p) >= weekStart && day(p) <= today).length,
    month: people.filter((p) => day(p) >= monthStart && day(p) <= today).length,
    total: people.length,
  };
}

/** Taux de séances menées au bout : « 14 sur 15 (93 %) ». */
export function completionLabel(started: number, saved: number): string {
  if (started === 0) return saved > 0 ? `${saved} enregistrée${saved > 1 ? 's' : ''}, aucun démarrage noté` : 'aucune séance commencée';
  const done = Math.min(saved, started);
  return `${done} sur ${started} (${Math.round((done / started) * 100)} %)`;
}

// ---------- lecture de la réponse SQL ----------

/* eslint-disable @typescript-eslint/no-explicit-any */
export function parseAdminPeople(raw: unknown): { today: string; people: AdminPerson[] } {
  const d = (raw ?? {}) as Record<string, any>;
  const arr = (x: unknown) => (Array.isArray(x) ? (x as any[]) : []);
  const num = (x: unknown) => Number(x ?? 0) || 0;
  const str = (x: unknown) => (x == null ? null : String(x));
  const levels = RPE_LEVELS.map((r) => r.value as string);
  return {
    today: String(d.today ?? new Date().toISOString().slice(0, 10)).slice(0, 10),
    people: arr(d.people).map((r) => ({
      userId: String(r.user_id), email: String(r.email ?? ''), pseudo: String(r.pseudo ?? '(sans pseudo)'),
      createdAt: String(r.created_at ?? ''), appVersion: str(r.app_version), lastSeenAt: str(r.last_seen_at),
      lastSyncAt: str(r.last_sync_at), importCompletedAt: str(r.import_completed_at),
      declaredSessionCount: r.declared_session_count == null ? null : num(r.declared_session_count),
      sessionsTotal: num(r.sessions_total), cardioTotal: num(r.cardio_total),
      mode: r.mode === 'simple' || r.mode === 'complete' ? r.mode : null,
      rpeLevel: levels.includes(r.rpe_level) ? (r.rpe_level as RpeLevel) : null,
      forceExercises: Array.isArray(r.force_exercises) ? r.force_exercises.map(String) : null,
      days: arr(r.days).filter((x) => x && x.d).map((x) => ({ d: String(x.d).slice(0, 10), min: x.min == null ? null : num(x.min), sets: num(x.sets) })),
      cardioDays: arr(r.cardio_days).filter(Boolean).map((x) => String(x).slice(0, 10)),
      programs: arr(r.programs).map((g) => ({ name: String(g.name), total: num(g.total), last30: num(g.last30) })),
      exercises30d: arr(r.exercises_30d).map((x) => ({ name: String(x.name), sets: num(x.sets), rpe: x.rpe == null ? null : Number(x.rpe) })),
      opens30d: num(r.opens_30d), opensPrev30d: num(r.opens_prev_30d), activeDays30d: num(r.active_days_30d),
      tabs30d: Object.fromEntries(Object.entries((r.tabs_30d ?? {}) as Record<string, unknown>).map(([k, v]) => [k, num(v)])),
      features30d: arr(r.features_30d).map((f) => ({ name: String(f.name), detail: f.detail ?? null, count: num(f.count) })),
      started30d: num(r.sessions_started_30d), saved30d: num(r.sessions_saved_30d), abandoned30d: r.sessions_unfinished_30d == null ? 0 : num(r.sessions_abandoned_30d),
      resumes30d: num(r.resumes_30d),
      screens30d: Object.fromEntries(Object.entries((r.screens_30d ?? {}) as Record<string, unknown>).map(([k, v]) => [k, num(v)])),
      // Ancienne fonction SQL (sans ces champs) : les abandons étaient déduits de la règle des 6 heures.
      unfinished30d: r.sessions_unfinished_30d == null ? num(r.sessions_abandoned_30d) : num(r.sessions_unfinished_30d),
      drafted30d: num(r.sessions_drafted_30d), resumed30d: num(r.sessions_resumed_30d),
    })),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- exemple 100 % fictif (jamais lu ni écrit dans la base) ----------

const shift = (today: string, n: number) => { const t = new Date(`${today}T00:00:00Z`); t.setUTCDate(t.getUTCDate() - n); return t.toISOString().slice(0, 10); };

export function demoPeople(today: string): AdminPerson[] {
  const base = (over: Partial<AdminPerson> & Pick<AdminPerson, 'userId' | 'pseudo'>): AdminPerson => withDeclared({
    email: `${over.pseudo.split(' ')[0].toLowerCase()}@exemple.fr`, createdAt: `${shift(today, 60)}T10:00:00Z`, appVersion: '2.43',
    lastSeenAt: `${shift(today, 1)}T18:00:00Z`, lastSyncAt: `${shift(today, 1)}T19:00:00Z`, importCompletedAt: `${shift(today, 60)}T10:05:00Z`,
    declaredSessionCount: null, sessionsTotal: 0, cardioTotal: 0, mode: null, rpeLevel: null, forceExercises: null,
    days: [], cardioDays: [], programs: [], exercises30d: [], opens30d: 0, opensPrev30d: 0, activeDays30d: 0, tabs30d: {},
    features30d: [], started30d: 0, saved30d: 0, abandoned30d: 0, resumes30d: 0, screens30d: {}, unfinished30d: 0, drafted30d: 0, resumed30d: 0, ...over,
  });
  function withDeclared(p: AdminPerson): AdminPerson { return { ...p, declaredSessionCount: p.sessionsTotal + p.cardioTotal }; }
  const every = (step: number, until: number, from = 0, min = 60, sets = 18) =>
    Array.from({ length: Math.floor((until - from) / step) + 1 }, (_, i) => ({ d: shift(today, from + i * step), min, sets })).reverse();
  return [
    base({ userId: 'demo-camille', pseudo: 'Camille (exemple)', mode: 'complete', rpeLevel: 'force', forceExercises: ['Squat', 'Développé couché', 'Soulevé de terre'],
      days: every(2, 110, 1, 65, 20), sessionsTotal: 92, cardioTotal: 6, cardioDays: [shift(today, 5), shift(today, 12)],
      programs: [{ name: '5/3/1', total: 70, last30: 12 }, { name: 'Haut du corps', total: 22, last30: 3 }],
      exercises30d: [{ name: 'Squat', sets: 40, rpe: 8.1 }, { name: 'Développé couché', sets: 36, rpe: 8.4 }, { name: 'Tractions', sets: 30, rpe: 7.5 }],
      opens30d: 44, opensPrev30d: 39, activeDays30d: 21, tabs30d: { seance: 40, stats: 18, calendrier: 6, amis: 9, moi: 3 },
      features30d: [{ name: 'feature_use', detail: 'rest_timer', count: 20 }, { name: 'feature_use', detail: 'warmup', count: 12 }, { name: 'feature_use', detail: 'method_531', count: 12 },
        { name: 'feature_use', detail: 'rpe', count: 15 }, { name: 'share_image', detail: null, count: 6 }, { name: 'feature_use', detail: 'friend_like', count: 9 }],
      screens30d: { summary: 15, history: 11, session_detail: 7 }, resumes30d: 18, drafted30d: 2, resumed30d: 2,
      started30d: 16, saved30d: 15, abandoned30d: 1 }),
    base({ userId: 'demo-theo', pseudo: 'Théo (exemple)', mode: 'simple', days: every(9, 100, 3, 45, 12), sessionsTotal: 25,
      programs: [{ name: 'Full body', total: 25, last30: 3 }], exercises30d: [{ name: 'Squat', sets: 9, rpe: null }, { name: 'Pompes', sets: 9, rpe: null }],
      opens30d: 8, opensPrev30d: 12, activeDays30d: 5, tabs30d: { seance: 8, calendrier: 2 }, features30d: [{ name: 'feature_use', detail: 'rest_timer', count: 3 }],
      screens30d: { summary: 3 }, started30d: 5, saved30d: 3, abandoned30d: 1, unfinished30d: 1 }),
    base({ userId: 'demo-ines', pseudo: 'Inès (exemple)', mode: 'complete', rpeLevel: 'all', forceExercises: ['Squat', 'Tractions lestées'],
      days: every(3, 110, 20, 75, 24), sessionsTotal: 40, programs: [{ name: 'PPL', total: 40, last30: 4 }],
      exercises30d: [{ name: 'Tractions lestées', sets: 12, rpe: 8.8 }], lastSeenAt: `${shift(today, 18)}T09:00:00Z`,
      opens30d: 5, opensPrev30d: 30, activeDays30d: 3, tabs30d: { seance: 5, stats: 4 }, started30d: 3, saved30d: 3 }),
    base({ userId: 'demo-sam', pseudo: 'Sam (exemple)', createdAt: `${shift(today, 5)}T10:00:00Z`, mode: 'simple', rpeLevel: 'none',
      days: [{ d: shift(today, 2), min: 40, sets: 10 }], sessionsTotal: 1, programs: [{ name: 'Débutant', total: 1, last30: 1 }],
      opens30d: 6, activeDays30d: 4, tabs30d: { seance: 6, amis: 3, moi: 2 }, features30d: [{ name: 'feature_use', detail: 'friend_like', count: 4 }, { name: 'feature_use', detail: 'feeling', count: 1 }],
      screens30d: { summary: 1 }, started30d: 2, saved30d: 1, abandoned30d: 0, unfinished30d: 1 }),
    base({ userId: 'demo-lou', pseudo: 'Lou (exemple)', appVersion: null, lastSeenAt: null, opens30d: 0 }),
  ];
}
