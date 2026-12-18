import { describe, expect, it } from 'vitest';
import { plan, type Db } from '../../../supabase/functions/notify/logic';

const db: Db = {
  like: async () => true,
  lastComment: async () => ({ id: 'c1', body: 'Bravo' }),
  lastMotivation: async () => null,
  requestPending: async () => true,
  post: async () => ({ post_date: '2026-12-17', visible: true, data: { title: 'Jambes' } }),
  bellListeners: async () => ['ami'],
};
const now = new Date('2026-12-17T20:00:00Z');

describe('notifications : qui prévenir', () => {
  it('prévient l’auteur de la séance aimée ou commentée, jamais moi-même', async () => {
    expect(await plan('moi', 'Sam', { kind: 'like', postUser: 'lui', postId: 's' }, db)).toMatchObject({ to: ['lui'], title: 'Notification', body: 'Sam a aimé ta séance : Jambes', open: 'session:lui/s' });
    expect(await plan('moi', 'Sam', { kind: 'comment', postUser: 'lui', postId: 's' }, db)).toMatchObject({ title: 'Notification', body: 'Sam a commenté ta séance : « Bravo »' });
    expect(await plan('moi', 'Sam', { kind: 'like', postUser: 'moi', postId: 's' }, db)).toBeNull();
  });

  it('n’invente rien : sans la ligne en base, pas d’envoi', async () => {
    expect(await plan('moi', 'Sam', { kind: 'motivation', to: 'lui' }, db)).toBeNull();
  });

  it('nouvelle séance : seulement les cloches activées, et pas pour une vieille séance', async () => {
    expect(await plan('moi', 'Sam', { kind: 'post', postId: 's' }, db, now)).toMatchObject({ to: ['ami'] });
    expect(await plan('moi', 'Sam', { kind: 'post', postId: 's' }, db, new Date('2027-01-05'))).toBeNull();
  });
});
