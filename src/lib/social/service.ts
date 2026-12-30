import { MESSAGES } from '../cloudSync/account';
import { refreshPseudo } from '../myPseudo';
// Lecture et écriture du partage entre amis. Les droits sont tenus par la base (supabase/migrations/*_amis.sql) :
// rien ici n'est une protection. Ne touche jamais aux données du téléphone.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppData } from '@/lib/types';
import { buildPosts, buildStats } from './publish';
import { CLASS_KEY, weightClass, strengthOf, WEIGHT_KEY } from './profile';
import { resolveBodyWeightAtDate } from '@/lib/tonnage';
import { todayIso } from '@/lib/today';
import { inviteLink } from '@/lib/invite';
import { TOO_MANY, type Note, type Person, type Post, type Relation, type SocialActions, type SocialModel } from './model';
import { trackUsage } from '../usageLog';
import { withTimeout } from './withTimeout';

type Client = Pick<SupabaseClient, 'from' | 'rpc' | 'auth'> & Partial<Pick<SupabaseClient, 'functions' | 'channel' | 'removeChannel' | 'realtime'>>;
const must = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw r.error; return r.data; };

// Un seul canal à la fois pour toute l'app (Amis et Moi) : on finit de fermer l'ancien avant d'ouvrir le nouveau.
let lastChannel: Promise<unknown> = Promise.resolve();
// Une seule publication à la fois, dans l'ordre des demandes : une ancienne ne peut pas réécrire par-dessus une plus récente.
let lastPublish: Promise<unknown> = Promise.resolve();

// Le calcul à gabarit égal a changé (28/12/2026) : un ami dont l'app n'est pas à jour a encore les anciennes notes, d'une
// autre échelle. Le serveur ne compare que des noms identiques : ce préfixe évite de mélanger les deux.
const SCALE = '2:';
export const versioned = (scores: Record<string, number>) => Object.fromEntries(Object.entries(scores).map(([k, v]) => [SCALE + k, v]));
export const unversioned = (gaps: Record<string, number>) => Object.fromEntries(Object.entries(gaps).filter(([k]) => k.startsWith(SCALE)).map(([k, v]) => [k.slice(SCALE.length), v]));

export function createSocialService(getClient: () => Promise<Client>) {
  const me = async () => {
    const c = await getClient();
    const id = (await c.auth.getSession()).data.session?.user.id;
    return { c, id };
  };
  const mine = async () => {
    const { c, id } = await me();
    if (!id) throw new Error('not signed in');
    return { c, id };
  };

  // La notification est un plus : son échec ne doit jamais faire échouer l'action.
  const notify = async (c: Client, body: object) => { try { await c.functions?.invoke('notify', { body }); } catch { /* fonction absente ou hors ligne */ } };

  /**
   * Direct : la base m'envoie un signal vide sur mon canal privé dès qu'une séance, un commentaire ou un j'aime
   * change chez moi ou mes amis. `onChange` relit alors tout, avec les règles d'accès habituelles. Appelé aussi à
   * chaque (re)connexion, pour rattraper ce qui est passé pendant une coupure. Rend la fonction qui arrête.
   */
  function watch(onChange: () => void): () => void {
    let stopped = false;
    const opened = lastChannel.then(async () => {
      if (stopped) return undefined;
      const { c, id } = await mine();
      if (stopped || !c.channel || !c.realtime) return undefined;
      await c.realtime.setAuth();
      if (stopped) return undefined;
      const channel = c.channel(`amis:${id}`, { config: { private: true } });
      channel.on('broadcast', { event: 'change' }, () => { if (!stopped) onChange(); })
        .subscribe((status) => { if (status === 'SUBSCRIBED' && !stopped) onChange(); });
      return () => c.removeChannel!(channel);
    }).catch(() => undefined);
    let done: () => void = () => {};
    lastChannel = new Promise<void>((r) => { done = r; });
    return () => {
      if (stopped) return;
      stopped = true;
      void opened.then((close) => close?.()).catch(() => {}).then(done);
    };
  }

  /**
   * Met à jour ce que mes amis voient : publie les séances récentes, retire celles que j'ai effacées (`removed`),
   * et seulement celles-là : un autre téléphone a pu publier une séance que celui-ci ne connaît pas.
   */
  function publish(data: AppData, pins?: string[], removed?: string[]): Promise<void> {
    const mine = lastPublish.then(() => withTimeout(publishNow(data, pins, removed)));
    lastPublish = mine.catch(() => {});
    return mine;
  }
  async function publishNow(data: AppData, pins?: string[], removed?: string[]): Promise<void> {
    const { c, id } = await mine();
    const created = (await c.auth.getSession()).data.session?.user.created_at;
    let posts = buildPosts(data);
    // Un téléphone vide (réinstallation) ne doit rien effacer ni écraser de ce qui est déjà publié.
    must(await c.from('friend_stats').upsert({ user_id: id, data: buildStats(
      // Sans séance, la ligne n'est écrite qu'une fois : des séances prévues y resteraient, même masquées ensuite.
      posts.length ? data : { ...data, plannedSessions: [] }, pins, created?.slice(0, 10)) }, { onConflict: 'user_id', ignoreDuplicates: !posts.length }));
    // Calculé avec mon poids : une table à part, que moi seule peux lire. Un échec ici ne bloque pas le partage.
    await c.from('friend_strength').upsert({ user_id: id, data: { ...versioned(strengthOf(data).scores), ...weightClass(resolveBodyWeightAtDate(data.bodyWeightLogs, todayIso())) } }, { onConflict: 'user_id', ignoreDuplicates: !posts.length });
    if (removed?.length) must(await c.from('posts').delete().eq('user_id', id).in('id', removed));
    if (!posts.length) return;
    // Supprimée depuis un autre appareil, mais encore sur celui-ci : on ne la remontre pas aux amis.
    const ids = posts.map((p) => p.id);
    const gone = new Set((await Promise.all((['sessions', 'cardio_sessions'] as const).map(async (t) =>
      (must(await c.from(t).select('id').eq('user_id', id).in('id', ids).not('deleted_at', 'is', null)) ?? []) as { id: string }[]))).flat().map((r) => r.id));
    if (gone.size) must(await c.from('posts').delete().eq('user_id', id).in('id', [...gone]));
    posts = posts.filter((p) => !gone.has(p.id));
    if (!posts.length) return;
    must(await c.from('posts').upsert(posts.map((p) => ({ user_id: id, ...p })), { onConflict: 'user_id,id' }));
    // Toutes celles du dernier jour : il peut y en avoir deux. Le serveur ne prévient qu'une fois par séance.
    const lastDay = posts.reduce((a, p) => (p.post_date > a ? p.post_date : a), '');
    if (Date.now() - Date.parse(lastDay) < 2 * 86400000) for (const p of posts) if (p.post_date === lastDay) void notify(c, { kind: 'post', postId: p.id });
  }

  type Link = { user_a: string; user_b: string; accepted: boolean };
  type PersonRow = { user_id: string; pseudo: string; friend_count: number };
  type Ref = { post_user: string; post_id: string; user_id: string };
  type LikeRow = Ref & { created_at: string };
  type CommentRow = Ref & { id: string; body: string; created_at: string };
  type CommentLikeRow = { comment_id: string; user_id: string; created_at: string };
  type NoteRow = { id: string; from_user: string; to_user: string; body: string; reply_to: string | null; created_at: string; kind: 'motivation' | 'program' | 'bravo'; ref: string | null };
  type StatsRow = { user_id: string; data: Person['stats'] };
  type PostRow = { user_id: string; id: string; post_date: string; data: Post['data'] };

  const toPosts = (posts: PostRow[], likes: LikeRow[], comments: CommentRow[], commentLikes: CommentLikeRow[]): Post[] => {
    const same = (post: PostRow) => (x: Ref) => x.post_user === post.user_id && x.post_id === post.id;
    return posts.map((p) => {
      const hearts = likes.filter(same(p));
      return {
        userId: p.user_id, id: p.id, date: p.post_date, data: p.data,
        likedBy: hearts.map((h) => h.user_id),
        likedAt: Object.fromEntries(hearts.map((h) => [h.user_id, Date.parse(h.created_at)])),
        comments: comments.filter(same(p)).map((x) => {
          const loves = commentLikes.filter((l) => l.comment_id === x.id);
          return {
            id: x.id, userId: x.user_id, text: x.body, at: Date.parse(x.created_at),
            likedBy: loves.map((l) => l.user_id),
            likedAt: Object.fromEntries(loves.map((l) => [l.user_id, Date.parse(l.created_at)])),
          };
        }),
      };
    });
  };

  async function load(): Promise<SocialModel> {
    const { c, id } = await mine();
    // Les j'aime et commentaires plus vieux que ce qu'on affiche ne servent à rien : on ne les télécharge pas.
    const recent = new Date(Date.now() - 90 * 86400000).toISOString();
    const [people, links, stats, posts, likes, comments, notes, bellRows, prefRes, commentLikes, invited] = await Promise.all([
      c.rpc('people'),
      c.from('friendships').select('user_a,user_b,accepted'),
      c.from('friend_stats').select('user_id,data'),
      c.from('posts').select('user_id,id,post_date,data').order('post_date', { ascending: false }).limit(60),
      c.from('likes').select('post_user,post_id,user_id,created_at').gte('created_at', recent),
      c.from('comments').select('id,post_user,post_id,user_id,body,created_at').gte('created_at', recent).order('created_at'),
      c.from('motivations').select('id,from_user,to_user,body,reply_to,created_at,kind,ref').order('created_at', { ascending: false }).limit(200),
      c.from('bells').select('friend_id'),
      // Pas encore de ligne (ou table pas encore créée) : tout est activé.
      c.from('notif_prefs').select('requests,likes,comments,motivation').maybeSingle(),
      // Table pas encore créée : aucun j'aime sur les commentaires, le reste s'affiche.
      c.from('comment_likes').select('comment_id,user_id,created_at').gte('created_at', recent),
      // Personnes arrivées avec mon lien. Colonne pas encore créée : rien, le reste s'affiche.
      c.from('friendships').select('user_b,created_at').eq('user_a', id).eq('via_invite', true).eq('accepted', true),
    ]).then((all) => all.map((r, i) => (i >= 7 ? (r as { data: unknown }).data ?? [] : must(r as { data: unknown; error: unknown }) ?? []))) as [PersonRow[], Link[], StatsRow[], PostRow[], LikeRow[], CommentRow[], NoteRow[], { friend_id: string }[], SocialModel['prefs'] | never[], CommentLikeRow[], { user_b: string; created_at: string }[]];

    const relation = (other: string): Relation => {
      if (other === id) return 'me';
      const l = links.find((x) => x.user_a === other || x.user_b === other);
      if (!l) return 'none';
      return l.accepted ? 'friend' : l.user_a === other ? 'incoming' : 'sent';
    };
    const persons: Person[] = people.map((p) => ({
      id: p.user_id, name: p.user_id === id ? 'Moi' : p.pseudo, pseudo: p.user_id === id ? p.pseudo : undefined, friendCount: Number(p.friend_count), relation: relation(p.user_id),
      stats: stats.find((s) => s.user_id === p.user_id)?.data,
    })).map((p) => (p.stats?.icon ? { ...p, icon: p.stats.icon, iconColor: p.stats.iconColor } : p));
    const feed = toPosts(posts, likes, comments, commentLikes);
    const answered = new Set(notes.filter((n) => n.reply_to).map((n) => n.reply_to));
    const originalOf = (n: NoteRow): Pick<Note, 'original'> => {
      const o = n.reply_to ? notes.find((x) => x.id === n.reply_to) : undefined;
      return o ? { original: { text: o.body, at: Date.parse(o.created_at), ...(o.kind === 'program' ? { program: true } : {}) } } : {};
    };
    const answerOf = (n: NoteRow): Pick<Note, 'answer'> => {
      const r = notes.find((x) => x.reply_to === n.id);
      return r ? { answer: { text: r.body, at: Date.parse(r.created_at) } } : {};
    };
    const received: Note[] = notes.filter((n) => n.to_user === id).map((n) => ({
      ...originalOf(n), id: n.id, userId: n.from_user, text: n.body, at: Date.parse(n.created_at),
      kind: n.reply_to ? 'reply' : n.kind, answered: answered.has(n.id), ...answerOf(n),
    }));
    received.push(...invited.map((f): Note => ({ id: `f-${f.user_b}`, userId: f.user_b, kind: 'friend', text: '', at: Date.parse(f.created_at) })));
    const programNotes = notes.filter((n) => n.kind === 'program' && !n.reply_to).map((n) => {
      const r = notes.find((x) => x.reply_to === n.id);
      return { id: n.id, from: n.from_user, to: n.to_user, text: n.body, at: Date.parse(n.created_at), ...(r ? { reply: { text: r.body, at: Date.parse(r.created_at) } } : {}) };
    });
    const cheered = notes.filter((n) => n.kind === 'bravo' && n.from_user === id).map((n) => `${n.to_user}/${n.ref}`);
    return { me: id, people: persons, posts: feed, programNotes, cheered, notes: received, bells: bellRows.map((b) => b.friend_id), prefs: Array.isArray(prefRes) ? undefined : prefRes };
  }

  const actions: SocialActions = {
    async ask(userId) { const { c, id } = await mine(); must(await c.from('friendships').insert({ user_a: id, user_b: userId })); void notify(c, { kind: 'request', to: userId }); trackUsage('feature_use', 'friend_request'); },
    async accept(userId) { const { c, id } = await mine(); must(await c.from('friendships').update({ accepted: true }).eq('user_a', userId).eq('user_b', id)); },
    // Refuser, annuler ou retirer : la ligne disparaît, quel que soit le sens.
    async remove(userId) {
      const { c, id } = await mine();
      must(await c.from('friendships').delete().eq('user_a', id).eq('user_b', userId));
      must(await c.from('friendships').delete().eq('user_a', userId).eq('user_b', id));
    },
    async like(post) {
      const { c, id } = await mine();
      const row = { post_user: post.userId, post_id: post.id, user_id: id };
      if (post.likedBy.includes(id)) { must(await c.from('likes').delete().match(row)); return; }
      must(await c.from('likes').insert(row));
      void notify(c, { kind: 'like', postUser: post.userId, postId: post.id });
      trackUsage('feature_use', 'friend_like');
    },
    async comment(post, text) {
      const { c, id } = await mine();
      must(await c.from('comments').insert({ post_user: post.userId, post_id: post.id, user_id: id, body: text.slice(0, 500) }));
      void notify(c, { kind: 'comment', postUser: post.userId, postId: post.id });
      trackUsage('feature_use', 'friend_comment');
    },
    async removeComment(_post, comment) {
      const { c } = await mine();
      if (comment.id) must(await c.from('comments').delete().eq('id', comment.id));
    },
    async likeComment(_post, comment) {
      if (!comment.id) return;
      const { c, id } = await mine();
      const row = { comment_id: comment.id, user_id: id };
      must(comment.likedBy?.includes(id) ? await c.from('comment_likes').delete().match(row) : await c.from('comment_likes').insert(row));
    },
    async motivate(userId, text, replyTo) {
      const { c, id } = await mine();
      must(await c.from('motivations').insert({ from_user: id, to_user: userId, body: text.slice(0, 300), reply_to: replyTo ?? null }));
      void notify(c, { kind: 'motivation', to: userId });
      trackUsage('feature_use', 'friend_motivate');
    },
    async askProgram(userId, text) {
      const { c, id } = await mine();
      must(await c.from('motivations').insert({ from_user: id, to_user: userId, body: text.slice(0, 300), kind: 'program' }));
      void notify(c, { kind: 'motivation', to: userId });
    },
    async cheer(userId, record) {
      const { c, id } = await mine();
      must(await c.from('motivations').insert({ from_user: id, to_user: userId, body: `${record.name}, ${record.line}`.slice(0, 300), kind: 'bravo', ref: record.id }));
      void notify(c, { kind: 'motivation', to: userId });
    },
    async uncheer(userId, record) {
      const { c, id } = await mine();
      must(await c.from('motivations').delete().match({ from_user: id, to_user: userId, kind: 'bravo', ref: record.id }));
    },
    async compare(userId) {
      const { c } = await mine();
      const gaps = (must(await c.rpc('compare_strength', { who: userId })) ?? {}) as Record<string, number>;
      return { ...unversioned(gaps), ...Object.fromEntries([WEIGHT_KEY, CLASS_KEY].filter((k) => k in gaps).map((k) => [k, gaps[k]])) };
    },
    async bell(userId, on) {
      const { c, id } = await mine();
      must(on ? await c.from('bells').insert({ user_id: id, friend_id: userId }) : await c.from('bells').delete().eq('user_id', id).eq('friend_id', userId));
    },
    async notifPref(kind, on) {
      const { c, id } = await mine();
      must(await c.from('notif_prefs').upsert({ user_id: id, [kind]: on }, { onConflict: 'user_id' }));
    },
    async search(query) {
      const { c } = await mine();
      const { data, error } = await c.rpc('search_people', { q: query });
      if (error) throw new Error(error.message?.includes(TOO_MANY) ? TOO_MANY : 'search');
      return ((data ?? []) as PersonRow[]).map((p) => ({ id: p.user_id, name: p.pseudo, friendCount: Number(p.friend_count), relation: 'none' }));
    },
    async postsOf(userId, from, count) {
      const { c } = await mine();
      const list = c.from('posts').select('user_id,id,post_date,data').eq('user_id', userId).order('post_date', { ascending: false }).order('id');
      // Première page : une simple limite, sans décalage.
      const posts = (must(await (from ? list.range(from, from + count - 1) : list.limit(count))) ?? []) as PostRow[];
      if (!posts.length) return [];
      const ids = posts.map((p) => p.id);
      const [likes, comments] = await Promise.all([
        c.from('likes').select('post_user,post_id,user_id,created_at').eq('post_user', userId).in('post_id', ids),
        c.from('comments').select('id,post_user,post_id,user_id,body,created_at').eq('post_user', userId).in('post_id', ids).order('created_at'),
      ]).then((all) => all.map((r) => must(r as { data: unknown; error: unknown }) ?? [])) as [LikeRow[], CommentRow[]];
      const loves = comments.length ? ((await c.from('comment_likes').select('comment_id,user_id,created_at').in('comment_id', comments.map((x) => x.id))).data ?? []) as CommentLikeRow[] : [];
      return toPosts(posts, likes, comments, loves);
    },
    async rename(pseudo) {
      const { c, id } = await mine();
      const { data, error } = await c.from('profiles').update({ pseudo: pseudo.trim() }).eq('user_id', id).select('pseudo');
      // Aucune ligne touchée : rien n'a changé, ne pas faire croire le contraire.
      if (error || !data?.length) {
        throw new Error(error?.code === '23505' ? MESSAGES.pseudoTaken.title : error?.message?.includes('pseudo_rules') ? MESSAGES.pseudoRules.title : 'Ton pseudo n’a pas été changé. Réessaie.');
      }
      void refreshPseudo();
    },
    async pseudoFree(pseudo) {
      try {
        const { data, error } = await (await mine()).c.rpc('pseudo_available', { p: pseudo.trim() });
        return !error && typeof data === 'boolean' ? data : null;
      } catch { return null; }
    },
    async invite() {
      const { c } = await mine();
      return inviteLink(must(await c.rpc('my_invite')) as string);
    },
    async friendsOf(userId) {
      const { c } = await mine();
      return ((must(await c.rpc('friends_of', { who: userId })) ?? []) as { user_id: string }[]).map((r) => r.user_id);
    },
  };

  return { publish, watch, load, actions, client: getClient, signedIn: async () => !!(await me()).id };
}
export type SocialService = ReturnType<typeof createSocialService>;
