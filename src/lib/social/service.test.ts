import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_APP_DATA } from '@/lib/types';
import { todayIso } from '@/lib/today';
import { createSocialService } from './service';

type Client = Awaited<ReturnType<Parameters<typeof createSocialService>[0]>>;
const settle = () => new Promise((r) => setTimeout(r, 0));

function fakeClient(deletedOnline: string[] = []) {
  const channels: { topic: string; opts: unknown; signal: () => void; status: (s: string) => void }[] = [];
  const removeChannel = vi.fn(async () => 'ok');
  const setAuth = vi.fn(async () => {});
  const deleted: string[][] = [];
  const published: string[] = [];
  const query = (table: string) => {
    const q: Record<string, unknown> = { data: [], error: null };
    let deleting = false;
    for (const m of ['upsert', 'select', 'delete', 'eq']) q[m] = () => q;
    q.delete = () => { deleting = true; return q; };
    q.upsert = (rows: { id: string }[]) => { if (table === 'posts') published.push(...rows.map((r) => r.id)); return q; };
    q.in = (_: string, ids: string[]) => { if (deleting) deleted.push(ids); return q; };
    q.not = () => { q.data = table === 'sessions' ? deletedOnline.map((id) => ({ id })) : []; return q; };
    return q;
  };
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'moi' } } } }) },
    from: query, realtime: { setAuth }, removeChannel,
    channel: (topic: string, opts: unknown) => {
      const entry = { topic, opts, signal: () => {}, status: (_: string) => {} };
      channels.push(entry);
      const ch = {
        on: (_t: string, _f: unknown, cb: () => void) => { entry.signal = cb; return ch; },
        subscribe: (cb: (s: string) => void) => { entry.status = cb; return ch; },
      };
      return ch;
    },
  };
  return { client: client as unknown as Client, channels, removeChannel, setAuth, deleted, published };
}

describe('réception en direct', () => {
  it('écoute mon seul canal privé, et relit à chaque signal et à chaque reconnexion', async () => {
    const f = fakeClient();
    const onChange = vi.fn();
    const stop = createSocialService(async () => f.client).watch(onChange);
    await settle();
    expect(f.setAuth).toHaveBeenCalled();
    expect(f.channels[0]).toMatchObject({ topic: 'amis:moi', opts: { config: { private: true } } });
    f.channels[0].status('SUBSCRIBED');
    f.channels[0].signal();
    f.channels[0].status('CHANNEL_ERROR');
    f.channels[0].status('SUBSCRIBED');
    expect(onChange).toHaveBeenCalledTimes(3);
    stop(); await settle();
    expect(f.removeChannel).toHaveBeenCalledTimes(1);
    f.channels[0].signal();
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('passer d’Amis à Moi : le nouveau canal attend que l’ancien soit fermé', async () => {
    const f = fakeClient();
    let closed = () => {};
    f.removeChannel.mockImplementationOnce(() => new Promise((r) => { closed = () => r('ok'); }));
    const stop1 = createSocialService(async () => f.client).watch(() => {});
    await settle();
    stop1();
    const stop2 = createSocialService(async () => f.client).watch(() => {});
    await settle();
    expect(f.channels).toHaveLength(1);
    closed(); await settle();
    expect(f.channels).toHaveLength(2);
    stop2(); await settle();
  });
});

describe('publier', () => {
  it('retire seulement les séances données, même quand il n’en reste aucune sur le téléphone', async () => {
    const f = fakeClient();
    await createSocialService(async () => f.client).publish(DEFAULT_APP_DATA, [], ['s1']);
    expect(f.deleted).toEqual([['s1']]);
  });

  it('deux publications à la suite : la seconde attend la première', async () => {
    const f = fakeClient();
    let release = () => {};
    const first = createSocialService(() => new Promise((r) => { release = () => r(f.client); })).publish(DEFAULT_APP_DATA, [], ['ancien']);
    const second = createSocialService(async () => f.client).publish(DEFAULT_APP_DATA, [], ['récent']);
    await settle();
    expect(f.deleted).toEqual([]);
    release(); await first; await second;
    expect(f.deleted).toEqual([['ancien'], ['récent']]);
  });

  it('une séance supprimée depuis un autre appareil n’est pas remontrée aux amis', async () => {
    const f = fakeClient(['s1']);
    const s = (id: string) => ({ id, date: todayIso(), workoutTypeId: 'w', workoutTypeName: 'Push', startTime: 1, sets: [{ exerciseId: 'a', exerciseName: 'Squat', setNumber: 1, reps: 5, weight: 50, completed: true }] });
    await createSocialService(async () => f.client).publish({ ...DEFAULT_APP_DATA, sessions: [s('s1'), s('s2')] }, []);
    expect(f.published).toEqual(['s2']);
    expect(f.deleted).toEqual([['s1']]);
  });

  it('ouvrir Amis ne retire jamais une séance publiée depuis un autre appareil', async () => {
    const f = fakeClient();
    await createSocialService(async () => f.client).publish(DEFAULT_APP_DATA, []);
    expect(f.deleted).toEqual([]);
  });
});
