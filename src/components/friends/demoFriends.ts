// Personnes et séances INVENTÉES, gardées en mémoire : pour essayer les écrans sans compte.
import { useMemo, useState } from 'react';
import type { Kind } from '@/lib/friends';
import type { AppData } from '@/lib/types';
import { buildPosts, buildStats } from '@/lib/social/publish';
import { periodRange, type Person, type Pin, type Post, type PostData, type Relation, type SocialActions, type SocialModel, type Stats } from '@/lib/social/model';

export const DEMO_PINS: Pin[] = [
  ['Meilleur 1RM estimé', 'Squat · 122 kg'],
  ['Dernier record', 'Couché · 80 kg × 3', true],
  ['Exercice favori', 'Développé couché · 9 fois en 30 jours'],
  ['Semaines d’objectif d’affilée', '12 semaines'],
  ['Charge la plus lourde', 'Soulevé de terre · 140 kg'],
  ['Records battus ce mois-ci', '4 records', true],
  ['Progression sur 3 mois', 'Couché · +7,5 kg', true],
  ['Total SBD', '342 kg'],
  ['Programme en cours', 'Full body · semaine 6'],
  ['Plus longue sortie', 'Course · 12,4 km'],
  ['Meilleure allure', '5:12 / km sur 5 km'],
  ['Distance ce mois-ci', 'Course · 34 km'],
];

const SESSION: PostData = {
  kind: 'm', title: 'Full body', caption: 'Enfin les 80 au couché', duration: 58, reps: 264, sets: 22, tonnage: 10848,
  record: 'Développé couché', skipped: 1, muscles: { Pectoraux: 5, Triceps: 2.5, Épaules: 2.5, Quadriceps: 3, Dos: 1.5 }, female: false, compare: { verdict: 'better', volume: 6, rm: 2 },
  blocks: [
    { items: [{ name: 'Développé couché', equipment: 'Barre', method: '5/3/1', record: true, lines: ['5 reps à 60 kg', '3 reps à 70 kg', '3 reps à 80 kg'], pct: 4 }] },
    { items: [{ name: 'Développé militaire', equipment: 'Barre', method: 'Cluster', lines: ['1 rep à 55 kg', '2 reps à 52,5 kg', '3 reps à 50 kg'] }] },
    { items: [{ name: 'Rowing', equipment: 'Haltères', unilateral: true, lines: ['2 × 10 reps à 26 kg'], pct: 5, missed: 1 }] },
    { superset: true, items: [
      { name: 'Élévations latérales', equipment: 'Haltères', lines: ['3 × 15 reps à 10 kg'] },
      { name: 'Triceps', equipment: 'Poulie', lines: ['3 × 12 reps à 25 kg'] },
    ] },
    { items: [{ name: 'Curl biceps', equipment: 'Poulie', method: 'Dropset', lines: ['3 × 8 reps à 30 kg', 'Dropset :', '↳ 6 reps à 22 kg'] }] },
  ],
};

/** Une séance ordinaire, sans record : la base des séances d'amis qui finissent par du cardio. */
const PLAIN: PostData = { ...SESSION, caption: undefined, record: null, skipped: undefined, compare: null, blocks: SESSION.blocks!.slice(2, 4) };

/** n séances réparties depuis le début d'une période. */
const spread = (now: Date, period: 'week' | 'last', kinds: string) => {
  const start = new Date(`${periodRange(period, now)[0]}T12:00:00`);
  return [...kinds].map((k, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + Math.min(i, period === 'week' ? (now.getDay() + 6) % 7 : 6));
    return { d: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, k: k as Kind, ...(k === 'c' ? { a: i % 2 ? 'Course à pied' : 'Vélo' } : {}) };
  });
};
/** Séances prévues dans les jours qui viennent. */
const ahead = (now: Date, days: number[]) => days.map((n, i) => {
  const d = new Date(now); d.setDate(d.getDate() + n);
  return { d: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, ...(i ? { k: 'c' as const, a: 'Course à pied' } : { k: 'm' as const }) };
});

const DEMO_ICONS: Record<string, { icon: string; iconColor: string }> = {
  Raph: { icon: 'barbell', iconColor: 'cyan' }, Léa: { icon: 'bike', iconColor: 'magenta' },
  Alice: { icon: 'flame', iconColor: 'amber' }, Jessica: { icon: 'cat', iconColor: 'violet' },
};

const DEMO_LIFTS: Stats['lifts'] = [
  { key: 'Squat', w: 105, r: 5, level: 'intermediaire', note: 60 }, { key: 'Développé couché', w: 80, r: 3, level: 'intermediaire', note: 60 },
  { key: 'Soulevé de terre', w: 130, r: 2, level: 'intermediaire', note: 60 }, { key: 'Hip thrust Barre', w: 100, r: 8 }, { key: 'Curl biceps haltères', w: 14, r: 10 },
];
const MY_LIFTS: Stats['lifts'] = [
  { key: 'Squat', w: 72.5, r: 5, level: 'avance', note: 75 }, { key: 'Développé couché', w: 42.5, r: 4, level: 'avance', note: 75 },
  { key: 'Soulevé de terre', w: 92.5, r: 3, level: 'avance', note: 75 }, { key: 'Hip thrust Barre', w: 110, r: 8 }, { key: 'Curl biceps haltères', w: 6, r: 12 },
];
const DEMO_PROGRAM: Stats['program'] = { name: 'Force hiver', week: 6, sessions: [
  { name: 'Haut du corps', exercises: [{ name: 'Développé couché', plan: '4 × (2+2+2)', method: 'Cluster', equipment: 'Barre' }, { name: 'Rowing haltère', plan: '4 × 10', unilateral: true, equipment: 'Haltères' }, { name: 'Curl biceps', plan: '3 × 12', superset: 2, equipment: 'Poulie' }, { name: 'Extension triceps', plan: '3 × 15', superset: 2, dropset: true, equipment: 'Poulie' }] },
  { name: 'Jambes', exercises: [{ name: 'Squat', plan: '5 / 3 / 1+', method: '5/3/1', equipment: 'Barre' }, { name: 'Hip thrust', plan: '4 × 8' }, { name: 'Gainage', plan: '3 × 45 sec' }] },
] };

function initial(now: Date): SocialModel {
  const today = periodRange('week', now)[0];
  const before = (days: number) => { const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() - days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const person = (name: string, relation: Relation, friendCount: number, muscuGoal: number, cardioGoal: number, week: string, last: string, next: number[] = []): Person => ({
    id: name, name, relation, friendCount, ...DEMO_ICONS[name],
    stats: {
      muscuGoal, cardioGoal, sessions: 127, tonnage: 412000, distanceKm: 86,
      done: [...spread(now, 'week', week), ...spread(now, 'last', last)],
      planned: ahead(now, next),
      pins: DEMO_PINS.slice(0, 3),
      program: DEMO_PROGRAM, lifts: relation === 'me' ? MY_LIFTS : DEMO_LIFTS,
      muscles: { Dos: 12, Quadriceps: 10, Pectoraux: 9, Épaules: 6, Triceps: 5, Fessiers: 5, Biceps: 4 },
      records: [{ id: 'r1', name: 'Développé couché', line: '3 reps à 80 kg', date: today }, { id: 'r2', name: 'Squat', line: '5 reps à 105 kg', date: before(6) }],
    },
  });
  return {
    me: 'Moi',
    people: [
      person('Moi', 'me', 4, 3, 1, 'mcm', 'mmcm', [1, 3]),
      person('Raph', 'friend', 7, 4, 2, 'mcmmcm', 'mmcmm', [2]),
      person('Léa', 'friend', 5, 2, 2, 'cm', 'ccmm', [1, 2]),
      person('Alice', 'friend', 4, 3, 0, 'mmm', 'mm'),
      person('Jessica', 'friend', 3, 2, 1, '', 'm', [1]),
      { id: 'Thomas', name: 'Thomas', relation: 'incoming', friendCount: 2, icon: 'ghost', iconColor: 'green' },
      { id: 'Basile', name: 'Basile', relation: 'none', friendCount: 3, icon: 'pizza', iconColor: 'red' },
      { id: 'Romain', name: 'Romain', relation: 'none', friendCount: 1, icon: 'rocket', iconColor: 'blue' },
    ],
    posts: [
      { userId: 'Raph', id: 's', date: today, data: { ...SESSION, at: now.getTime() - 65 * 60000 }, likedBy: ['Alice', 'Léa', 'Jessica'], comments: [
        { userId: 'Jessica', text: 'Tu me motives à y retourner.', at: now.getTime() - 50 * 60000, likedBy: ['Raph', 'Alice'] },
        { userId: 'Léa', text: 'Les 80, enfin 🔥', at: now.getTime() - 30 * 60000 },
        { userId: 'Alice', text: 'Le développé couché monte bien !', at: now.getTime() - 12 * 60000 },
      ] },
      { userId: 'Léa', id: 'n', date: today, data: { kind: 'c', title: 'Course à pied', caption: 'Petit footing du soir', duration: 31 + 1 / 3, distanceKm: 5.2 }, likedBy: ['Raph', 'Alice'], comments: [] },
      // Cardio en fin de séance : une distance, deux machines, et un nom libre.
      { userId: 'Alice', id: 'a', date: today, data: { ...PLAIN, title: 'Haut du corps', duration: 74, deload: true, cardio: [{ machine: 'Rameur', durationMinutes: 8, distanceKm: 2 }] }, likedBy: ['Raph'], comments: [{ userId: 'Raph', text: 'Le rameur après, chapeau.', at: now.getTime() - 70 * 60000 }] },
      { userId: 'Léa', id: 'n2', date: before(1), data: { ...PLAIN, title: 'Jambes', duration: 81, cardio: [{ machine: 'Tapis', durationMinutes: 15, distanceKm: 1.9 }, { machine: 'Escaliers', durationMinutes: 10, level: 5 }] }, likedBy: [], comments: [] },
      { userId: 'Jessica', id: 'l', date: before(6), data: { ...PLAIN, title: 'Reprise', duration: 40, cardio: [{ machine: 'Autre', customLabel: 'Corde à sauter', durationMinutes: 5 }] }, likedBy: ['Léa'], comments: [] },
      { userId: 'Moi', id: 't', date: today, data: { kind: 'm', title: 'Jambes', duration: 52, reps: 180, sets: 16, tonnage: 7400, cardio: [{ machine: 'Escaliers', durationMinutes: 10, level: 7 }], compare: { verdict: 'below', volume: -8, rm: -2 } }, likedBy: ['Raph', 'Léa'], likedAt: { Raph: now.getTime() - 40 * 60000, Léa: now.getTime() - 3 * 3600000 }, comments: [{ userId: 'Léa', text: 'Ça reste solide !', at: now.getTime() - 2 * 3600000 }, { userId: 'Moi', text: 'Merci Léa !', at: now.getTime() - 90 * 60000, likedBy: ['Léa'], likedAt: { Léa: now.getTime() - 45 * 60000 } }] },
    ],
    notes: [
      { id: '1', userId: 'Raph', text: 'Allez, on y va jeudi ?', at: now.getTime() - 25 * 60000, kind: 'motivation' },
      { id: '2', userId: 'Jessica', text: 'Promis, demain j’y retourne.', at: now.getTime() - 26 * 3600000, kind: 'reply', original: { text: 'Une petite séance cette semaine ?', at: now.getTime() - 50 * 3600000 } },
    ],
  };
}

/** `data` : mes vraies séances et mes vrais chiffres. Seuls les amis sont inventés, jamais mon profil. */
export function useDemoSocial(data?: AppData, pins?: string[], all = false): { model: SocialModel; actions: SocialActions } {
  const [invented, setModel] = useState(() => initial(new Date()));
  const actions = useMemo<SocialActions>(() => {
    const relation = (id: string, to: Relation) => setModel((m) => ({ ...m, people: m.people.map((p) => (p.id === id ? { ...p, relation: to } : p)) }));
    const same = (a: Post, b: Post) => a.id === b.id && a.userId === b.userId;
    // Une de mes vraies séances n'est pas dans l'exemple : elle y entre au premier j'aime ou commentaire.
    const change = (post: Post, fn: (p: Post) => Post) => setModel((m) => ({ ...m, posts: m.posts.some((p) => same(p, post)) ? m.posts.map((p) => (same(p, post) ? fn(p) : p)) : [...m.posts, fn(post)] }));
    return {
      async ask(id) { relation(id, 'sent'); },
      async accept(id) { relation(id, 'friend'); },
      async remove(id) { relation(id, 'none'); },
      async like(post) { change(post, (p) => ({ ...p, likedBy: p.likedBy.includes('Moi') ? p.likedBy.filter((u) => u !== 'Moi') : [...p.likedBy, 'Moi'] })); },
      async comment(post, text) { change(post, (p) => ({ ...p, comments: [...p.comments, { userId: 'Moi', text, at: Date.now() }] })); },
      async removeComment(post, c) { change(post, (p) => ({ ...p, comments: p.comments.filter((x) => !(x.userId === c.userId && x.at === c.at)) })); },
      async likeComment(post, c) {
        const likedBy = c.likedBy?.includes('Moi') ? c.likedBy.filter((u) => u !== 'Moi') : [...(c.likedBy ?? []), 'Moi'];
        change(post, (p) => ({ ...p, comments: p.comments.map((x) => (x.userId === c.userId && x.at === c.at ? { ...x, likedBy } : x)) }));
      },
      async motivate(_to, text, replyTo) { if (replyTo) setModel((m) => ({ ...m, notes: m.notes.map((n) => (n.id === replyTo ? { ...n, answered: true, answer: { text, at: Date.now() } } : n)) })); },
      async askProgram(id, text) { setModel((m) => ({ ...m, programNotes: [{ id: String(Date.now()), from: 'Moi', to: id, text, at: Date.now() }, ...(m.programNotes ?? [])] })); },
      async cheer(id, r) { setModel((m) => ({ ...m, cheered: [...(m.cheered ?? []), `${id}/${r.id}`] })); },
      async uncheer(id, r) { setModel((m) => ({ ...m, cheered: m.cheered?.filter((k) => k !== `${id}/${r.id}`) })); },
      async compare() { return { Squat: 40, 'Développé couché': 25, 'Soulevé de terre': 30, 'Hip thrust': 100, 'Hip thrust Barre': 100, 'Curl biceps haltères': -5 }; },
      async search(q) {
        const key = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f\s]/g, '').toLowerCase();
        return initial(new Date()).people.filter((p) => p.relation !== 'me' && key(p.name).startsWith(key(q)));
      },
      async invite() { return 'https://muscu-lisa.fr/invitation/exemple'; },
      async friendsOf(id) { return ['Moi', 'Raph', 'Léa', 'Alice', 'Jessica', 'Basile'].filter((n) => n !== id); },
    };
  }, []);
  const mine = useMemo(() => data && {
    stats: buildStats(data, pins),
    posts: buildPosts(data, all ? Infinity : undefined).map((p): Post => ({ userId: 'Moi', id: p.id, date: p.post_date, data: p.data, likedBy: [], comments: [] })),
  }, [data, pins, all]);
  const model = useMemo<SocialModel>(() => {
    if (!mine) return invented;
    const touched = new Map(invented.posts.filter((p) => p.userId === 'Moi').map((p) => [p.id, p]));
    return {
      ...invented,
      people: invented.people.map((p) => (p.relation === 'me' ? { ...p, stats: mine.stats } : p)),
      posts: [
        ...invented.posts.filter((p) => p.userId !== 'Moi'),
        ...mine.posts.map((p) => ({ ...p, likedBy: touched.get(p.id)?.likedBy ?? [], comments: touched.get(p.id)?.comments ?? [] })),
      ].sort((a, b) => b.date.localeCompare(a.date)),
    };
  }, [invented, mine]);
  return { model, actions };
}
