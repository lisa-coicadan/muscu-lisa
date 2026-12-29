// Espace admin : qui est actif, combien de séances sont faites, et des totaux sans nom sur l'usage de l'app.
// Par personne : le compte, la version, la dernière ouverture, le nombre et les dates des séances, rien d'autre.
// Module pur, sans React. Chiffres bruts : admin_people et admin_usage_stats (supabase/migrations/20261229020000_admin_allege.sql).
import type { UsageStats } from './cloudSync/account';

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
  /** Dates des séances des 120 derniers jours. */
  days: { d: string }[];
  cardioDays: string[];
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
  cardio30d: number;
}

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
  const accountAgeDays = Math.max(0, daysBetween(p.createdAt, today));
  let segment: Segment;
  if (accountAgeDays < 14) segment = 'nouveau';
  else if (p.sessionsTotal === 0 && p.cardioTotal === 0) segment = 'jamais';
  else if (daysSinceLast == null || daysSinceLast >= 14) segment = 'decroche';
  else if (activeWeeks4 >= 3) segment = 'regulier';
  else segment = 'occasionnel';

  return {
    person: p, segment, accountAgeDays, sessions30d, sessionsPrev30d, weeks8, activeWeeks4, activeWeeks8,
    lastSession, daysSinceLast,
    cardio30d: p.cardioDays.filter((d) => ago(d) >= 0 && ago(d) < 30).length,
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

// ---------- filtres ----------

export interface AdminFilters {
  segment: 'all' | Segment;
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

export const NO_FILTERS: AdminFilters = { segment: 'all', quick: 'all' };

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

/** Nom d'exercice lisible : espaces en trop retirés, première lettre en majuscule. */
export const cleanName = (s: string) => { const t = s.trim().replace(/\s+/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };

export function applyFilters(list: PersonSummary[], f: AdminFilters, today = new Date().toISOString().slice(0, 10)): PersonSummary[] {
  return list.filter((s) =>
    matchesQuick(s, f.quick ?? 'all', today)
    && (f.segment === 'all' || s.segment === f.segment));
}

export const activeFilterCount = (f: AdminFilters) => Object.values(f).filter((v) => v !== 'all').length;

// ---------- répartitions d'un groupe ----------

export interface GroupStats {
  people: number;
  segments: { value: Segment; label: string; count: number }[];
  sessions30d: number;
  sessionsPrev30d: number;
}

export function groupStats(list: PersonSummary[]): GroupStats {
  return {
    people: list.length,
    segments: SEGMENTS.map((x) => ({ value: x.value, label: x.label, count: list.filter((s) => s.segment === x.value).length })),
    sessions30d: list.reduce((a, s) => a + s.sessions30d, 0),
    sessionsPrev30d: list.reduce((a, s) => a + s.sessionsPrev30d, 0),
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
  return {
    today: String(d.today ?? new Date().toISOString().slice(0, 10)).slice(0, 10),
    people: arr(d.people).map((r) => ({
      userId: String(r.user_id), email: String(r.email ?? ''), pseudo: String(r.pseudo ?? '(sans pseudo)'),
      createdAt: String(r.created_at ?? ''), appVersion: str(r.app_version), lastSeenAt: str(r.last_seen_at),
      lastSyncAt: str(r.last_sync_at), importCompletedAt: str(r.import_completed_at),
      declaredSessionCount: r.declared_session_count == null ? null : num(r.declared_session_count),
      sessionsTotal: num(r.sessions_total), cardioTotal: num(r.cardio_total),
      // Seules les dates sont lues : tout autre détail envoyé par une ancienne base est ignoré.
      days: arr(r.days).filter((x) => x && x.d).map((x) => ({ d: String(x.d).slice(0, 10) })),
      cardioDays: arr(r.cardio_days).filter(Boolean).map((x) => String(x).slice(0, 10)),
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
    declaredSessionCount: null, sessionsTotal: 0, cardioTotal: 0, days: [], cardioDays: [], ...over,
  });
  function withDeclared(p: AdminPerson): AdminPerson { return { ...p, declaredSessionCount: p.sessionsTotal + p.cardioTotal }; }
  const every = (step: number, until: number, from = 0) =>
    Array.from({ length: Math.floor((until - from) / step) + 1 }, (_, i) => ({ d: shift(today, from + i * step) })).reverse();
  return [
    base({ userId: 'demo-camille', pseudo: 'Camille (exemple)', days: every(2, 110, 1), sessionsTotal: 92, cardioTotal: 6, cardioDays: [shift(today, 5), shift(today, 12)] }),
    base({ userId: 'demo-theo', pseudo: 'Théo (exemple)', days: every(9, 100, 3), sessionsTotal: 25 }),
    base({ userId: 'demo-ines', pseudo: 'Inès (exemple)', days: every(3, 110, 20), sessionsTotal: 40, lastSeenAt: `${shift(today, 18)}T09:00:00Z` }),
    base({ userId: 'demo-sam', pseudo: 'Raph (exemple)', createdAt: `${shift(today, 5)}T10:00:00Z`, days: [{ d: shift(today, 2) }], sessionsTotal: 1 }),
    base({ userId: 'demo-lou', pseudo: 'Jessica (exemple)', appVersion: null, lastSeenAt: null }),
  ];
}

/** Totaux fictifs, pour l'exemple. */
export function demoUsage(): UsageStats {
  return {
    accounts: 5, sessionsTotal: 158, cardioTotal: 6,
    tabs: [{ name: 'seance', views: 59, people: 4 }, { name: 'stats', views: 22, people: 2 }, { name: 'amis', views: 12, people: 2 }, { name: 'calendrier', views: 8, people: 2 }, { name: 'moi', views: 5, people: 2 }],
    screens: [{ name: 'summary', views: 19, people: 3 }, { name: 'history', views: 11, people: 1 }],
    features: [{ name: 'feature_use', detail: 'rest_timer', count: 23, people: 2 }, { name: 'feature_use', detail: 'friend_like', count: 13, people: 2 }, { name: 'share_image', detail: null, count: 6, people: 1 }],
    exercises: [{ name: 'Squat', sets: 49, people: 2 }, { name: 'Développé couché', sets: 36, people: 1 }, { name: 'Tractions', sets: 30, people: 1 }],
    started: 26, saved: 22, abandoned: 2, unfinished: 2, drafted: 2,
  };
}
