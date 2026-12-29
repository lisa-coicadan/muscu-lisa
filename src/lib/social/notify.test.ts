import { describe, expect, it } from 'vitest';
import { plan, type Db } from '../../../supabase/functions/notify/logic';

const db: Db = {
  like: async () => true,
  lastComment: async () => ({ id: 'c1', body: 'Bravo' }),
  lastMotivation: async () => null,
  motivationBody: async () => 'Allez, on y va jeudi ?',
  requestPending: async () => true,
  joined: async () => true,
  post: async () => ({ post_date: '2026-12-17', visible: true, data: { title: 'Jambes' } }),
  bellListeners: async () => ['ami'],
  muted: async () => [],
};
const now = new Date('2026-12-17T20:00:00Z');

describe('notifications : qui prévenir', () => {
  it('prévient l’auteur de la séance aimée ou commentée, jamais moi-même', async () => {
    expect(await plan('moi', 'Sam', { kind: 'like', postUser: 'lui', postId: 's' }, db)).toMatchObject({ to: ['lui'], title: 'Notification', body: 'Sam a aimé ta séance : Jambes', open: 'session:lui/s' });
    expect(await plan('moi', 'Sam', { kind: 'comment', postUser: 'lui', postId: 's' }, db)).toMatchObject({ title: 'Notification', body: 'Sam a commenté ta séance : « Bravo »' });
    expect(await plan('moi', 'Sam', { kind: 'like', postUser: 'moi', postId: 's' }, db)).toBeNull();
  });

  it('question sur le programme, félicitations et réponse ont chacune leur phrase', async () => {
    const say = async (m: object) => (await plan('moi', 'Sam', { kind: 'motivation', to: 'lui' }, { ...db, lastMotivation: async () => ({ id: 'm', body: 'Texte', reply_to: null, ...m }) }))?.body;
    expect(await say({ kind: 'program' })).toBe('Sam t’a écrit sur ton programme : « Texte »');
    expect(await say({ kind: 'bravo' })).toBe('Sam te félicite pour ton record : Texte');
    expect(await say({ kind: 'motivation', reply_to: 'x' })).toBe('Sam t’a répondu : « Texte »\nTon message : « Allez, on y va jeudi ? »');
  });

  it('féliciter, annuler, féliciter : une seule notification par record', async () => {
    const key = async (id: string, ref: string) => (await plan('moi', 'Sam', { kind: 'motivation', to: 'lui' }, { ...db, lastMotivation: async () => ({ id, body: 'Squat', reply_to: null, kind: 'bravo', ref }) }))?.key;
    expect(await key('m1', 's1:Squat')).toBe(await key('m2', 's1:Squat'));
    expect(await key('m1', 's1:Squat')).not.toBe(await key('m3', 's2:Squat'));
  });

  it('arrivée par mon lien d’invitation : « X est maintenant ton ami », seulement si la base le confirme', async () => {
    expect(await plan('moi', 'Thomas', { kind: 'friend', to: 'lui' }, db)).toMatchObject({ to: ['lui'], body: 'Thomas est maintenant ton ami', open: 'inbox' });
    expect(await plan('moi', 'Thomas', { kind: 'friend', to: 'lui' }, { ...db, joined: async () => false })).toBeNull();
  });

  it('n’invente rien : sans la ligne en base, pas d’envoi', async () => {
    expect(await plan('moi', 'Sam', { kind: 'motivation', to: 'lui' }, db)).toBeNull();
  });

  it('respecte les interrupteurs : type désactivé = pas de notification', async () => {
    const off = (kind: string): Db => ({ ...db, muted: async (users, k) => (k === kind ? users : []) });
    expect(await plan('moi', 'Sam', { kind: 'like', postUser: 'lui', postId: 's' }, off('likes'))).toBeNull();
    expect(await plan('moi', 'Sam', { kind: 'comment', postUser: 'lui', postId: 's' }, off('comments'))).toBeNull();
    expect(await plan('moi', 'Sam', { kind: 'request', to: 'lui' }, off('requests'))).toBeNull();
    expect(await plan('moi', 'Sam', { kind: 'motivation', to: 'lui' }, { ...off('motivation'), lastMotivation: async () => ({ id: 'm', body: 'Allez', reply_to: null }) })).toBeNull();
    // Un autre type désactivé ne change rien.
    expect(await plan('moi', 'Sam', { kind: 'like', postUser: 'lui', postId: 's' }, off('comments'))).toMatchObject({ to: ['lui'] });
  });

  it('les cloches d’un ami ne dépendent pas des interrupteurs', async () => {
    const all: Db = { ...db, muted: async (users) => users };
    expect(await plan('moi', 'Sam', { kind: 'post', postId: 's' }, all, now)).toMatchObject({ to: ['ami'] });
  });

  it('nouvelle séance : seulement les cloches activées, et pas pour une vieille séance', async () => {
    expect(await plan('moi', 'Sam', { kind: 'post', postId: 's' }, db, now)).toMatchObject({ to: ['ami'] });
    expect(await plan('moi', 'Sam', { kind: 'post', postId: 's' }, db, new Date('2027-01-05'))).toBeNull();
  });
});
