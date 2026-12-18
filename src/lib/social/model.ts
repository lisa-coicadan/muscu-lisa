// Ce que les écrans Amis affichent, qu'il vienne des vrais comptes ou des personnes inventées.
import type { Kind, PeriodEntry } from '@/lib/friends';

export interface PostExercise {
  name: string;
  equipment?: string;
  unilateral?: boolean;
  method?: string;
  record?: boolean;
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
  tonnage?: number;
  distanceKm?: number;
  record?: string | null;
  compare?: { verdict: 'better' | 'similar' | 'below'; volume: number; rm: number } | null;
  blocks?: { superset?: boolean; items: PostExercise[] }[];
  /** Exercices prévus non faits : les amis n'en reçoivent que le nombre. */
  skipped?: number;
}
export type Pin = [title: string, value: string, record?: boolean];
export interface Stats {
  muscuGoal: number;
  cardioGoal: number;
  sessions: number;
  tonnage: number;
  distanceKm: number;
  /** `t` : heure de fin, pour départager une égalité. */
  done: { d: string; k: Kind; t?: number }[];
  pins: Pin[];
}

export type Relation = 'me' | 'friend' | 'incoming' | 'sent' | 'none';
export interface Person { id: string; name: string; friendCount: number; relation: Relation; stats?: Stats }
export interface Comment { userId: string; text: string; at: number }
export interface Post { userId: string; id: string; date: string; data: PostData; likedBy: string[]; likedAt?: Record<string, number>; comments: Comment[] }
export interface Note {
  id: string; userId: string; text: string; at: number; answered?: boolean;
  kind: 'motivation' | 'reply' | 'like' | 'comment' | 'request';
  /** Séance concernée (« auteur/id ») pour un j'aime ou un commentaire. */
  post?: string;
}
export interface SocialModel { me: string; people: Person[]; posts: Post[]; notes: Note[]; /** Amis dont je veux être averti des séances. */ bells?: string[] }

export interface SocialActions {
  ask(userId: string): Promise<void>;
  accept(userId: string): Promise<void>;
  remove(userId: string): Promise<void>;
  like(post: Post): Promise<void>;
  comment(post: Post, text: string): Promise<void>;
  motivate(userId: string, text: string, replyTo?: string): Promise<void>;
  friendsOf(userId: string): Promise<string[]>;
  bell?(userId: string, on: boolean): Promise<void>;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export type Period = 'week' | 'last' | 'month' | 'lastMonth';

/** Bornes (incluses) de la semaine en cours, de la semaine passée (lundi à dimanche), du mois ou du mois passé. */
export function periodRange(period: Period, now = new Date()): [string, string] {
  const y = now.getFullYear(), m = now.getMonth();
  if (period === 'month') return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
  if (period === 'lastMonth') return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
  const monday = now.getDate() - ((now.getDay() + 6) % 7) - (period === 'last' ? 7 : 0);
  return [iso(new Date(y, m, monday)), iso(new Date(y, m, monday + 6))];
}

/** Moi et mes amis, avec leurs séances sur la période. Un mois compte quatre fois l'objectif hebdo. */
export function periodEntries(model: SocialModel, period: Period, now = new Date()): (PeriodEntry & { id: string })[] {
  const [from, to] = periodRange(period, now);
  const times = period === 'month' || period === 'lastMonth' ? 4 : 1;
  return model.people.filter((p) => p.stats && (p.relation === 'me' || p.relation === 'friend')).map((p) => {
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

/** Tout ce qui me concerne, le plus récent d'abord : motivations, réponses, j'aime et commentaires sur mes séances, demandes. */
export function notifications(model: SocialModel): Note[] {
  const mine = model.posts.filter((p) => p.userId === model.me);
  const social: Note[] = mine.flatMap((p) => {
    const key = `${p.userId}/${p.id}`;
    return [
      ...p.likedBy.filter((u) => u !== model.me).map((u): Note => ({ id: `l-${key}-${u}`, userId: u, kind: 'like', post: key, text: p.data.title, at: p.likedAt?.[u] ?? Date.parse(p.date) })),
      ...p.comments.filter((c) => c.userId !== model.me).map((c, i): Note => ({ id: `c-${key}-${i}`, userId: c.userId, kind: 'comment', post: key, text: c.text, at: c.at })),
    ];
  });
  return [...model.notes, ...social].sort((a, b) => b.at - a.at);
}
