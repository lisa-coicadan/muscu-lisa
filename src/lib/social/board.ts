// Ce que montrent les cartes de l'onglet Amis : jours de la semaine, corps de face ou de dos, meilleure série,
// notifications regroupées, séances par mois. Aucune dépendance à React.
import type { SetLog } from '@/lib/types';
import type { Kind } from '@/lib/friends';
import { isAssisted } from './profile';
import type { Note, Post, PostData, PostExercise, Stats } from './model';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export interface DayMark { k: Kind; /** Activité cardio, quand elle est connue. */ a?: string }
export interface DayCell { d: string; state: 'done' | 'planned' | 'missed' | 'future'; marks: DayMark[]; today: boolean }

/** Les sept jours d'une semaine, à partir du lundi `from`. Une séance prévue ne s'affiche ni un jour passé, ni un jour où une séance est faite. */
export function weekCells(stats: Pick<Stats, 'done' | 'planned'> | undefined, from: string, now = new Date()): DayCell[] {
  const today = iso(now);
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(`${from}T12:00:00`);
    day.setDate(day.getDate() + i);
    const d = iso(day);
    // La muscu d'abord ; deux séances pareilles le même jour ne font qu'une icône.
    const marks = (list: { d: string; k: Kind; a?: string }[] = []) => list.filter((x) => x.d === d)
      .sort((x, y) => Number(y.k === 'm') - Number(x.k === 'm'))
      .filter((x, n, all) => all.findIndex((y) => y.k === x.k && y.a === x.a) === n)
      .map(({ k, a }): DayMark => ({ k, ...(a ? { a } : {}) }));
    const done = marks(stats?.done);
    if (done.length) return { d, state: 'done', marks: done, today: d === today };
    const planned = d >= today ? marks(stats?.planned) : [];
    if (planned.length) return { d, state: 'planned', marks: planned, today: d === today };
    return { d, state: d > today ? 'future' : 'missed', marks: [], today: d === today };
  });
}

const BACK = ['Dos', 'Lombaires', 'Fessiers', 'Ischios'];
const FRONT = ['Pectoraux', 'Abdos', 'Quadriceps', 'Biceps', 'Adducteurs'];
/** Le côté du corps à montrer : le dos seulement s'il a plus travaillé que la face. */
export function bodySide(muscles: Record<string, number> = {}): 'front' | 'back' {
  const sum = (list: string[]) => list.reduce((n, m) => n + (muscles[m] ?? 0), 0);
  return sum(BACK) > sum(FRONT) ? 'back' : 'front';
}

const LINE = /^(?:(\d+)\s*×\s*)?(\d+)\s+(reps?|sec)(?:\s+à\s+([\d\s.,]+)\s*kg)?$/;
const parse = (line: string) => {
  const m = LINE.exec(line.trim());
  if (!m) return null;
  const kg = m[4] ? Number(m[4].replace(/\s/g, '').replace(',', '.')) : 0;
  return { n: Number(m[2]), sec: m[3] === 'sec', kg, load: m[4]?.trim() };
};
/** « 3 reps à 80 kg » devient « 80 kg × 3 » ; sans charge « 12 reps », « 45 sec ». Une ligne inconnue reste telle quelle. */
export function shortLine(line: string): string {
  const s = parse(line);
  if (!s) return line;
  const work = s.sec ? `${s.n} sec` : String(s.n);
  if (s.load) return `${s.load} kg × ${work}`;
  return s.sec ? work : `${s.n} rep${s.n > 1 ? 's' : ''}`;
}
/** La meilleure série d'un exercice, tirée des lignes publiées (les paliers de dropset ne comptent pas). */
export function bestLine(ex: Pick<PostExercise, 'best' | 'lines'> & { name?: string }): string {
  if (ex.best) return shortLine(ex.best);
  const drop = ex.lines.indexOf('Dropset :');
  const main = drop < 0 ? ex.lines : ex.lines.slice(0, drop);
  // Assisté : la charge aide, la meilleure série est la moins aidée.
  const helped = !!ex.name && isAssisted({ exerciseName: ex.name, weight: 1 } as SetLog);
  const value = (line: string) => { const s = parse(line); return !s ? -1 : helped ? 1000 - s.kg + s.n / 100 : s.kg ? 1000 + s.kg * (1 + (s.sec ? 0 : s.n) / 30) : s.n; };
  const best = main.reduce<string | undefined>((a, b) => (a === undefined || value(b) > value(a) ? b : a), undefined);
  return best === undefined ? '' : shortLine(best);
}
/** Le record à montrer sur la carte : l'exercice, et la série quand elle est connue. */
export function recordOf(data: PostData): { name: string; line: string } | null {
  if (!data.record) return null;
  const ex = data.blocks?.flatMap((b) => b.items).find((x) => x.record && x.name === data.record);
  return { name: data.record, line: ex ? bestLine(ex) : '' };
}

export interface GroupedNote extends Note { /** Toutes les personnes, la plus récente d'abord. */ users: string[] }
/** Les j'aime d'une même séance ne font qu'une notification, à l'heure du dernier. */
export function groupLikes(notes: Note[]): GroupedNote[] {
  const out: GroupedNote[] = [];
  const byPost = new Map<string, GroupedNote>();
  for (const n of [...notes].sort((a, b) => b.at - a.at)) {
    const first = n.kind === 'like' && n.post ? byPost.get(n.post) : undefined;
    if (first) { if (!first.users.includes(n.userId)) first.users.push(n.userId); continue; }
    const g = { ...n, users: [n.userId] };
    if (n.kind === 'like' && n.post) byPost.set(n.post, g);
    out.push(g);
  }
  return out;
}

/** « Aujourd’hui », « Hier », puis « Plus tôt ». */
export function byDay<T extends { at: number }>(notes: T[], now = new Date()): [string, T[]][] {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  const groups: [string, T[]][] = [
    ['Aujourd’hui', notes.filter((n) => n.at >= midnight)],
    ['Hier', notes.filter((n) => n.at < midnight && n.at >= yesterday)],
    ['Plus tôt', notes.filter((n) => n.at < yesterday)],
  ];
  return groups.filter(([, list]) => list.length);
}

/** Séances rangées par mois, la plus récente d'abord ; l'année n'est écrite que si ce n'est pas celle-ci. */
export function byMonth(posts: Post[], now = new Date()): [string, Post[]][] {
  const out: [string, Post[]][] = [];
  let key = '';
  for (const p of [...posts].sort((a, b) => b.date.localeCompare(a.date) || (b.data.at ?? 0) - (a.data.at ?? 0))) {
    if (p.date.slice(0, 7) !== key) {
      key = p.date.slice(0, 7);
      const day = new Date(`${p.date}T12:00:00`);
      const label = day.toLocaleDateString('fr-FR', day.getFullYear() === now.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' });
      out.push([label[0].toUpperCase() + label.slice(1), []]);
    }
    out[out.length - 1][1].push(p);
  }
  return out;
}

/** « Raph », « Raph et Léa », « Raph, Léa et 2 autres ». */
export function nameList(names: string[]): string {
  if (names.length < 3) return names.join(' et ');
  if (names.length === 3) return `${names[0]}, ${names[1]} et ${names[2]}`;
  return `${names[0]}, ${names[1]} et ${names.length - 2} autres`;
}

/** Réunit deux lectures des séances d'une personne, sans double : la seconde l'emporte. */
export const mergePosts = (a: Post[] = [], b: Post[] = []): Post[] =>
  [...new Map([...a, ...b].map((p) => [`${p.userId}/${p.id}`, p])).values()].sort((x, y) => y.date.localeCompare(x.date) || (x.id < y.id ? -1 : 1));
