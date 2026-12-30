import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_APP_DATA } from '@/lib/types';
import { todayIso } from '@/lib/today';
import { createSocialService, unversioned, versioned } from './service';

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

describe('réponse reçue', () => {
  it('garde le message auquel on me répond', async () => {
    const row = (id: string, from_user: string, to_user: string, body: string, reply_to: string | null, kind = 'motivation') => ({ id, from_user, to_user, body, reply_to, kind, created_at: '2026-12-20T10:00:00Z', ref: null });
    const rows: Record<string, unknown> = { motivations: [
      row('r1', 'sam', 'moi', 'Deux minutes', 'q1'), row('q1', 'moi', 'sam', 'Combien de repos ?', null, 'program'),
      row('r2', 'sam', 'moi', 'Promis', 'm1'), row('m1', 'moi', 'sam', 'Allez !', null), row('r3', 'sam', 'moi', 'Trop vieux', 'absent'),
    ] };
    const query = (table: string) => {
      const q: Record<string, unknown> = { data: rows[table] ?? [], error: null };
      for (const m of ['select', 'order', 'limit', 'gte', 'maybeSingle', 'eq']) q[m] = () => q;
      return q;
    };
    const client = { auth: { getSession: async () => ({ data: { session: { user: { id: 'moi' } } } }) }, from: query, rpc: async () => ({ data: [], error: null }) } as unknown as Client;
    const { notes } = await createSocialService(async () => client).load();
    expect(notes.map((n) => [n.kind, n.text, n.original])).toEqual([
      ['reply', 'Deux minutes', { text: 'Combien de repos ?', at: Date.parse('2026-12-20T10:00:00Z'), program: true }], ['reply', 'Promis', { text: 'Allez !', at: Date.parse('2026-12-20T10:00:00Z') }], ['reply', 'Trop vieux', undefined],
    ]);
  });
});

it('notes à gabarit égal : jamais mélangées avec celles de l’ancien calcul', () => {
  expect(versioned({ Squat: 6.2 })).toEqual({ '2:Squat': 6.2 });
  expect(unversioned({ '2:Squat': 20, 'Hip thrust': -15 })).toEqual({ Squat: 20 });
});

it('comparaison : le serveur dit qui est le plus lourd, à côté des exercices', async () => {
  const client = { auth: { getSession: async () => ({ data: { session: { user: { id: 'moi' } } } }) }, rpc: async () => ({ data: { '2:Squat': 20, Squat: 5, _poids: -1, _tranche: 80 }, error: null }) } as unknown as Client;
  expect(await createSocialService(async () => client).actions.compare!('sam')).toEqual({ Squat: 20, _poids: -1, _tranche: 80 });
});

describe('recherche par pseudo', () => {
  const withRpc = (answer: { data: unknown; error: unknown }) => {
    const f = fakeClient();
    const rpc = vi.fn(async () => answer);
    return { rpc, service: createSocialService(async () => ({ ...f.client, rpc }) as unknown as Client) };
  };
  it('interroge la base et ne garde que le pseudo et le nombre d’amis', async () => {
    const { rpc, service } = withRpc({ data: [{ user_id: 'z', pseudo: 'Zoé', friend_count: '4' }], error: null });
    expect(await service.actions.search!('zo')).toEqual([{ id: 'z', name: 'Zoé', friendCount: 4, relation: 'none' }]);
    expect(rpc).toHaveBeenCalledWith('search_people', { q: 'zo' });
  });
  it('distingue « trop de recherches » d’une panne', async () => {
    await expect(withRpc({ data: null, error: { message: 'too_many_searches' } }).service.actions.search!('a')).rejects.toThrow('too_many_searches');
    await expect(withRpc({ data: null, error: { message: 'autre' } }).service.actions.search!('a')).rejects.toThrow('search');
  });
});

describe('changer de pseudo', () => {
  const withAnswer = (answer: { data: unknown; error: unknown }) => {
    const sent: unknown[] = [];
    const q = { update: (row: unknown) => { sent.push(row); return q; }, eq: (...a: unknown[]) => { sent.push(a); return q; }, select: async () => answer };
    const client = { auth: { getSession: async () => ({ data: { session: { user: { id: 'moi' } } } }) }, from: () => q } as unknown as Client;
    return { sent, rename: createSocialService(async () => client).actions.rename! };
  };
  it('n’envoie que le pseudo, pour mon compte seulement', async () => {
    const { sent, rename } = withAnswer({ data: [{ pseudo: 'lea' }], error: null });
    await rename(' lea ');
    expect(sent).toEqual([{ pseudo: 'lea' }, ['user_id', 'moi']]);
  });
  it('déjà pris, hors règles, ou rien de changé : toujours une erreur', async () => {
    await expect(withAnswer({ data: null, error: { code: '23505' } }).rename('raph')).rejects.toThrow(/déjà pris/);
    await expect(withAnswer({ data: null, error: { message: 'pseudo_rules' } }).rename('raph')).rejects.toThrow(/règles/);
    await expect(withAnswer({ data: [], error: null }).rename('raph')).rejects.toThrow(/pas été changé/);
  });
});
