// Qui prévenir, avec quel texte. Aucun accès réseau ici : tout ce qui est affirmé par l'appelant est relu dans la base.
export type Event =
  | { kind: 'like' | 'comment'; postUser: string; postId: string }
  | { kind: 'motivation' | 'request' | 'friend'; to: string }
  | { kind: 'post'; postId: string };

export interface Db {
  like(user: string, postUser: string, postId: string): Promise<boolean>;
  lastComment(user: string, postUser: string, postId: string): Promise<{ id: string; body: string } | null>;
  lastMotivation(from: string, to: string): Promise<{ id: string; body: string; reply_to: string | null; kind?: string; ref?: string | null } | null>;
  /** Le message auquel une réponse répond. */
  motivationBody(id: string): Promise<string | null>;
  requestPending(from: string, to: string): Promise<boolean>;
  /** `guest` est devenu ami avec `host` par son lien d'invitation. */
  joined(host: string, guest: string): Promise<boolean>;
  post(user: string, postId: string): Promise<{ post_date: string; visible: boolean; data?: { title?: string } } | null>;
  bellListeners(friend: string): Promise<string[]>;
  /** Parmi ces personnes, celles qui ont désactivé ce type de notification. */
  muted(users: string[], kind: PrefKind): Promise<string[]>;
}
export type PrefKind = 'requests' | 'likes' | 'comments' | 'motivation';
// Titre neutre (choix de Lisa) et phrase complète dans le texte. L'iPhone ajoute lui-même « from <nom de l'app> » entre les deux.
export interface Push { to: string[]; key: string; title: string; body: string; /** Écran à ouvrir au toucher (voir src/lib/notifOpen.ts). */ open: string }

const quote = (text: string) => `« ${text.slice(0, 120)} »`;

const TITLE = 'Notification';
const detail = (text?: string) => (text ? ` : ${text}` : '');

const PREF: Partial<Record<Event['kind'], PrefKind>> = { like: 'likes', comment: 'comments', motivation: 'motivation', request: 'requests', friend: 'requests' };

// Qui prévenir, en retirant ceux qui ont désactivé ce type dans « Moi > Notifications ».
export async function plan(me: string, name: string, e: Event, db: Db, now = new Date()): Promise<Push | null> {
  const push = await planAll(me, name, e, db, now);
  const kind = PREF[e.kind];
  if (!push || !kind) return push;
  const off = await db.muted(push.to, kind);
  const to = push.to.filter((u) => !off.includes(u));
  return to.length ? { ...push, to } : null;
}

async function planAll(me: string, name: string, e: Event, db: Db, now: Date): Promise<Push | null> {
  switch (e.kind) {
    case 'like':
      if (e.postUser === me || !(await db.like(me, e.postUser, e.postId))) return null;
      return { to: [e.postUser], key: `like:${me}:${e.postUser}:${e.postId}`, open: `session:${e.postUser}/${e.postId}`, title: TITLE, body: `${name} a aimé ta séance${detail((await db.post(e.postUser, e.postId))?.data?.title)}` };
    case 'comment': {
      const c = e.postUser === me ? null : await db.lastComment(me, e.postUser, e.postId);
      return c && { to: [e.postUser], key: `comment:${c.id}`, open: `session:${e.postUser}/${e.postId}`, title: TITLE, body: `${name} a commenté ta séance : ${quote(c.body)}` };
    }
    case 'motivation': {
      const m = await db.lastMotivation(me, e.to);
      const original = m?.reply_to ? await db.motivationBody(m.reply_to) : null;
      // Annuler puis féliciter à nouveau le même record ne renvoie pas la notification.
      return m && { to: [e.to], key: m.kind === 'bravo' && m.ref ? `bravo:${me}:${e.to}:${m.ref}` : `motivation:${m.id}`, open: 'inbox', title: TITLE, body: m.kind === 'bravo' ? `${name} te félicite pour ton record : ${m.body}`
        : `${name} ${m.reply_to ? 't’a répondu' : m.kind === 'program' ? 't’a écrit sur ton programme' : 'te motive'} : ${quote(m.body)}${original ? `\nTon message : ${quote(original)}` : ''}` };
    }
    case 'request':
      if (!(await db.requestPending(me, e.to))) return null;
      return { to: [e.to], key: `request:${me}:${e.to}`, open: 'requests', title: TITLE, body: `${name} veut devenir ton ami` };
    case 'friend':
      if (!(await db.joined(e.to, me))) return null;
      return { to: [e.to], key: `friend:${me}:${e.to}`, open: 'inbox', title: TITLE, body: `${name} est maintenant ton ami` };
    case 'post': {
      const p = await db.post(me, e.postId);
      // Une vieille séance republiée n'est pas une nouvelle.
      if (!p?.visible || now.getTime() - Date.parse(p.post_date) > 2 * 86400000) return null;
      const to = await db.bellListeners(me);
      return to.length ? { to, key: `post:${me}:${e.postId}`, open: `session:${me}/${e.postId}`, title: TITLE, body: `${name} a fait une séance${detail(p.data?.title)}` } : null;
    }
    default:
      return null;
  }
}
