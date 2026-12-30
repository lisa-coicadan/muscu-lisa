// Ce que les écrans Amis affichent, qu'il vienne des vrais comptes ou des personnes inventées.
import type { Kind, PeriodEntry } from '@/lib/friends';
import type { SessionCardio } from '@/lib/types';
import type { LevelKey } from '@/lib/strengthStandards';
import { monthGoal } from '@/lib/monthGoal';

export interface PostExercise {
  name: string;
  equipment?: string;
  unilateral?: boolean;
  method?: string;
  record?: boolean;
  /** La série du record. */
  best?: string;
  lines: string[];
  pct?: number;
  /** Séries prévues non faites (nombre seulement). */
  missed?: number;
}
export interface PostData {
  kind: Kind;
  title: string;
  caption?: string;
  /** Heure de fin de la séance, quand elle est connue. */
  at?: number;
  duration?: number;
  reps?: number;
  /** Séries faites (les paliers de dropset ne comptent pas comme des séries à part). */
  sets?: number;
  tonnage?: number;
  distanceKm?: number;
  /** Cardio fait à la fin de la séance de muscu (`duration` le comprend). */
  cardio?: Pick<SessionCardio, 'machine' | 'customLabel' | 'durationMinutes' | 'distanceKm' | 'level'>[];
  record?: string | null;
  compare?: { verdict: 'better' | 'similar' | 'below'; volume: number; rm: number } | null;
  blocks?: { superset?: boolean; items: PostExercise[] }[];
  /** Exercices prévus non faits : les amis n'en reçoivent que le nombre. */
  skipped?: number;
  /** Séance faite pendant une semaine de deload. */
  deload?: boolean;
  /** Séries par muscle travaillé pendant la séance (pour le petit corps), et le sexe du corps dessiné. */
  muscles?: Record<string, number>;
  female?: boolean;
}
/** Un exercice du programme. `superset` : même numéro pour les deux exercices, toujours voisins. */
export interface ProgramExercise { name: string; plan: string; method?: string; dropset?: boolean; equipment?: string; unilateral?: boolean; superset?: number }
/** Programme en cours, sans aucune charge. */
export interface FriendProgram { name: string; week: number; sessions: { name: string; exercises: ProgramExercise[] }[] }
/** Plus lourde charge sur un exercice, et le niveau quand il existe (jamais le poids du corps). */
export interface Lift { key: string; w: number; r: number; level?: LevelKey; /** Note sur 100, de 5 en 5. */ note?: number; /** La série qui compte à gabarit égal, quand ce n'est pas la plus lourde (60 kg × 12 plutôt que 70 kg × 1). */ top?: { w: number; r: number } }
export interface FriendRecord { id: string; name: string; line: string; date: string }
export interface Stats {
  muscuGoal: number;
  cardioGoal: number;
  /** Jour de création du compte (AAAA-MM-JJ) : le classement ne compte personne avant son arrivée. */
  joined?: string;
  /** Icône et couleur de profil choisies (visibles par les amis). */
  icon?: string;
  iconColor?: string;
  sessions: number;
  tonnage: number;
  distanceKm: number;
  /** `t` : heure de fin, pour départager une égalité. */
  done: { d: string; k: Kind; t?: number; /** Activité (Vélo, Tapis…), pour l'icône du cardio. */ a?: string }[];
  /** Séances prévues à partir d'aujourd'hui : le jour et le type seulement. Absent si la personne les masque. */
  planned?: { d: string; k: Kind; a?: string }[];
  /** Retirées le 31/12/2026. Toujours envoyé, vide : une app pas encore à jour lit cette liste. */
  pins: unknown[];
  program?: FriendProgram;
  /** Séries par muscle sur 30 jours, et le sexe du corps dessiné. */
  muscles?: Record<string, number>;
  female?: boolean;
  /** Affiché dans « Qui est le plus fort ? ». Absent : pas renseigné, ou app pas à jour. */
  gender?: 'F' | 'H';
  /** Les trois derniers records, le plus récent d'abord. */
  records?: FriendRecord[];
  lifts?: Lift[];
}
/** Question ou conseil sur un programme : lisible par nous deux seulement, une réponse au plus. */
export interface ProgramNote { id: string; from: string; to: string; text: string; at: number; reply?: { text: string; at: number } }

export type Relation = 'me' | 'friend' | 'incoming' | 'sent' | 'none';
export interface Person { id: string; name: string; /** Mon pseudo, quand je suis la personne (le nom affiché est « Moi »). */ pseudo?: string; friendCount: number; relation: Relation; stats?: Stats; /** Icône de profil (comptes d'essai pour l'instant). */ icon?: string; iconColor?: string }
export interface Comment { id?: string; userId: string; text: string; at: number; /** Personnes qui aiment ce commentaire. */ likedBy?: string[]; likedAt?: Record<string, number> }
export interface Post { userId: string; id: string; date: string; data: PostData; likedBy: string[]; likedAt?: Record<string, number>; comments: Comment[] }
export interface Note {
  id: string; userId: string; text: string; at: number; answered?: boolean;
  /** Pour une réponse : mon message d'origine, et s'il portait sur son programme. */
  original?: { text: string; program?: boolean; at?: number };
  /** Ma réponse, quand j'ai répondu. */
  answer?: { text: string; at: number };
  kind: 'friend' | 'motivation' | 'program' | 'bravo' | 'reply' | 'like' | 'commentLike' | 'comment' | 'request';
  /** Séance concernée (« auteur/id ») pour un j'aime (séance ou commentaire) ou un commentaire. */
  post?: string;
}
export interface SocialModel { me: string; people: Person[]; posts: Post[]; notes: Note[]; programNotes?: ProgramNote[]; /** Records déjà félicités par moi (« ami/record »). */ cheered?: string[]; /** Amis dont je veux être averti des séances. */ bells?: string[]; /** Types de notifications que je veux recevoir (gardés sur mon compte). */ prefs?: Record<'requests' | 'likes' | 'comments' | 'motivation', boolean> }

/** Message de l'erreur quand la base refuse : trop de recherches dans l'heure. */
export const TOO_MANY = 'too_many_searches';

export interface SocialActions {
  ask(userId: string): Promise<void>;
  accept(userId: string): Promise<void>;
  remove(userId: string): Promise<void>;
  like(post: Post): Promise<void>;
  comment(post: Post, text: string): Promise<void>;
  /** Retirer un commentaire : le sien, ou n'importe lequel sous sa propre séance. */
  removeComment?(post: Post, comment: Comment): Promise<void>;
  /** Aimer un commentaire, ou retirer son j'aime. */
  likeComment?(post: Post, comment: Comment): Promise<void>;
  motivate(userId: string, text: string, replyTo?: string): Promise<void>;
  /** Question ou conseil sur le programme d'un ami. */
  askProgram?(userId: string, text: string): Promise<void>;
  /** Félicite un record, sans réponse possible. */
  cheer?(userId: string, record: FriendRecord): Promise<void>;
  /** Annule des félicitations envoyées par erreur. */
  uncheer?(userId: string, record: FriendRecord): Promise<void>;
  /** Écart en % à gabarit égal, par exercice : positif, je suis devant ; négatif, l'autre ; 0, égalité. `WEIGHT_KEY` : positif, je suis plus lourd. `CLASS_KEY` : sa tranche de poids. */
  compare?(userId: string): Promise<Record<string, number>>;
  friendsOf(userId: string): Promise<string[]>;
  /** Les séances d'un ami, la plus récente d'abord, à partir de la `from`-ième. */
  postsOf?(userId: string, from: number, count: number): Promise<Post[]>;
  /** Mon lien d'invitation : qui crée son compte avec devient mon ami tout de suite. */
  invite?(): Promise<string>;
  /** Cherche par pseudo, du plus proche au moins proche. */
  search?(query: string): Promise<Person[]>;
  /** Change mon pseudo ; l'erreur porte la phrase à afficher. */
  rename?(pseudo: string): Promise<void>;
  /** `null` : la base n'a pas répondu. */
  pseudoFree?(pseudo: string): Promise<boolean | null>;
  bell?(userId: string, on: boolean): Promise<void>;
  /** Choisit de recevoir ou non un type de notification (le serveur le respecte). */
  notifPref?(kind: 'requests' | 'likes' | 'comments' | 'motivation', on: boolean): Promise<void>;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export type Period = 'week' | 'last' | 'month' | 'lastMonth' | { unit: 'week' | 'month'; ago: number };

const asUnit = (period: Period): { unit: 'week' | 'month'; ago: number } =>
  typeof period === 'object' ? period : { unit: period === 'month' || period === 'lastMonth' ? 'month' : 'week', ago: period === 'last' || period === 'lastMonth' ? 1 : 0 };

/** Bornes (incluses) d'une semaine (lundi à dimanche) ou d'un mois, `ago` périodes avant la période en cours. */
export function periodRange(period: Period, now = new Date()): [string, string] {
  const { unit, ago } = asUnit(period);
  const y = now.getFullYear(), m = now.getMonth();
  if (unit === 'month') return [iso(new Date(y, m - ago, 1)), iso(new Date(y, m - ago + 1, 0))];
  const monday = now.getDate() - ((now.getDay() + 6) % 7) - 7 * ago;
  return [iso(new Date(y, m, monday)), iso(new Date(y, m, monday + 6))];
}

/** Jusqu'où on peut reculer : la période de mon arrivée, jamais avant, même si mes amis y ont des séances. */
export function periodsBack(model: SocialModel, unit: 'week' | 'month', now = new Date()): number {
  const mine = model.people.find((p) => p.relation === 'me')?.stats;
  const first = ((mine && firstDay(mine)) ?? iso(now)).slice(0, 10);
  for (let ago = 0; ago < 520; ago++) if (periodRange({ unit, ago }, now)[0] <= first) return ago;
  return 520;
}
/** Premier jour connu de quelqu'un : sa plus ancienne séance ou la création de son compte, le plus ancien des deux. */
export function firstDay(stats: Stats): string | null {
  const days = [stats.joined, ...stats.done.map((x) => x.d)].filter((d): d is string => !!d).sort();
  return days[0] ?? null;
}
/** Vrai si la personne était déjà là à la fin de la période (inconnu : on la garde). */
const arrivedBy = (stats: Stats, to: string) => { const first = firstDay(stats); return !first || first.slice(0, 10) <= to; };

/** Moi et mes amis, avec leurs séances sur la période. Un mois compte quatre fois l'objectif hebdo. */
export function periodEntries(model: SocialModel, period: Period, now = new Date()): (PeriodEntry & { id: string })[] {
  const [from, to] = periodRange(period, now);
  const times = asUnit(period).unit === 'month' ? 4 : 1;
  return model.people.filter((p) => p.stats && (p.relation === 'me' || p.relation === 'friend') && arrivedBy(p.stats, to)).map((p) => {
    const done = p.stats!.done.filter((x) => x.d >= from && x.d <= to)
      // Sans heure connue, la séance compte comme faite en fin de journée.
      .map((x) => ({ k: x.k, t: x.t ?? Date.parse(`${x.d}T23:59:59`) }))
      .sort((a, b) => a.t - b.t);
    return {
      id: p.id,
      name: p.name,
      muscuGoal: p.stats!.muscuGoal * times,
      cardioGoal: p.stats!.cardioGoal * times,
      done: done.map((x) => x.k),
      since: done[done.length - 1]?.t,
    };
  });
}

/** Jours depuis la dernière séance ; null si aucune n'est connue. */
export function daysSinceLast(p: Person, now = new Date()): number | null {
  const last = p.stats?.done.reduce((a, b) => (b.d > a ? b.d : a), '');
  if (!last) return null;
  return Math.max(0, Math.round((Date.parse(iso(now)) - Date.parse(last)) / 86400000));
}

/** Tout ce qui me concerne, le plus récent d'abord : motivations, réponses, j'aime et commentaires sur mes séances, j'aime sur mes commentaires, demandes. */
export function notifications(model: SocialModel): Note[] {
  const mine = model.posts.filter((p) => p.userId === model.me);
  const social: Note[] = mine.flatMap((p) => {
    const key = `${p.userId}/${p.id}`;
    return [
      ...p.likedBy.filter((u) => u !== model.me).map((u): Note => ({ id: `l-${key}-${u}`, userId: u, kind: 'like', post: key, text: p.data.title, at: p.likedAt?.[u] ?? Date.parse(p.date) })),
      ...p.comments.filter((c) => c.userId !== model.me).map((c, i): Note => ({ id: `c-${key}-${i}`, userId: c.userId, kind: 'comment', post: key, text: c.text, at: c.at })),
    ];
  });
  // Mes commentaires, sous n'importe quelle séance.
  const loved: Note[] = model.posts.flatMap((p) => p.comments.filter((c) => c.userId === model.me).flatMap((c) =>
    (c.likedBy ?? []).filter((u) => u !== model.me).map((u): Note => ({
      id: `cl-${p.userId}/${p.id}-${c.id ?? c.at}-${u}`, userId: u, kind: 'commentLike', post: `${p.userId}/${p.id}`, text: c.text, at: c.likedAt?.[u] ?? c.at,
    }))));
  return [...model.notes, ...social, ...loved].sort((a, b) => b.at - a.at);
}

/** Objectif du mois d'une personne, calculé comme dans son Calendrier : séances du mois (muscu + cardio)
 *  sur l'objectif du mois tiré de ses objectifs de la semaine. `null` quand aucun objectif n'est connu. */
export function monthProgress(stats: Stats, now = new Date()): { done: number; goal: number; percent: number } | null {
  const y = now.getFullYear(), m = now.getMonth();
  const goal = monthGoal(stats.muscuGoal || 0, stats.cardioGoal || 0, y, m);
  if (!(goal > 0)) return null;
  const key = `${y}-${String(m + 1).padStart(2, '0')}`;
  const done = stats.done.filter((x) => x.d.startsWith(key)).length;
  return { done, goal, percent: Math.floor((done / goal) * 100) };
}
