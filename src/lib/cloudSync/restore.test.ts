import { describe, it, expect, vi, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_APP_DATA, type AppData, type SessionLog, type CardioSession } from '../types';
import { createCloudAccountService } from './account';
import { addMissingFromCloud, countOf, planRestore, rebuildAppData, snapshotOf } from './cloudData';
import { createRestReader } from './restReader';
import { settingsData } from './plan';

const sess = (id: string, date: string, extra: Record<string, unknown> = {}) =>
  ({ id, date, workoutTypeId: 't', workoutTypeName: 'Push', sets: [{ exercise: 'Squat', weight: 100, reps: 5 }], startTime: 1, ...extra }) as unknown as SessionLog;
const cardio = (id: string, date: string) => ({ id, date, activityType: 'Course à pied', durationMinutes: 30 }) as unknown as CardioSession;
const phone = (over: Partial<AppData> = {}): AppData => ({
  ...DEFAULT_APP_DATA, setupComplete: true, weeklyGoal: 4,
  workoutTypes: [{ id: 't', name: 'Push', exercises: [] }] as AppData['workoutTypes'],
  sessions: [sess('s1', '2026-11-01'), sess('s2', '2026-11-05')], cardioSessions: [cardio('c1', '2026-11-03')],
  draftSession: { any: 'brouillon' } as unknown as AppData['draftSession'],
  ...over,
});

describe('reconstruction depuis le cloud', () => {
  it('réglages + séances + cardio redonnent exactement les données (sauf le brouillon, jamais envoyé)', () => {
    const d = phone();
    const rebuilt = rebuildAppData(settingsData(d), d.sessions, d.cardioSessions)!;
    const { draftSession, ...expected } = d;
    expect(draftSession).toBeDefined();
    expect(rebuilt).toEqual(expected);
  });
  it('sans réglages en ligne : rien à reconstruire', () => {
    expect(rebuildAppData(null, [], [])).toBeNull();
  });
  it('un instantané contient tout sauf le brouillon', () => {
    const snap = snapshotOf(phone());
    expect('draftSession' in snap).toBe(false);
    expect((snap.sessions as unknown[]).length).toBe(2);
  });
});

describe('règle de restauration : jamais d’écrasement par surprise', () => {
  const cloud = () => { const d = phone(); const { draftSession, ...rest } = d; return rest as AppData; };
  it('téléphone identique à la copie : autorisé', () => {
    expect(planRestore(phone(), cloud())).toMatchObject({ allowed: true, localOnly: 0, modifiedLocally: 0 });
  });
  it('téléphone vide (nouveau téléphone) : autorisé', () => {
    expect(planRestore({ ...DEFAULT_APP_DATA }, cloud()).allowed).toBe(true);
  });
  it('téléphone avec une séance de plus que la copie : bloqué, rien n’est proposé', () => {
    const p = planRestore(phone({ sessions: [...phone().sessions, sess('s3', '2026-12-01')] }), cloud());
    expect(p).toMatchObject({ allowed: false, reason: 'phone-newer', localOnly: 1 });
  });
  it('séance modifiée sur le téléphone depuis la copie : bloqué', () => {
    const p = planRestore(phone({ sessions: [sess('s1', '2026-11-01', { notes: 'modifiée' }), sess('s2', '2026-11-05')] }), cloud());
    expect(p).toMatchObject({ allowed: false, reason: 'phone-newer', modifiedLocally: 1 });
  });
  it('réglages différents alors que le téléphone a des séances : bloqué', () => {
    expect(planRestore(phone({ weeklyGoal: 6 }), cloud())).toMatchObject({ allowed: false, reason: 'phone-newer', settingsDiffer: true });
  });
  it('copie sans aucune séance : bloqué (rien à restaurer)', () => {
    expect(planRestore(phone(), { ...cloud(), sessions: [], cardioSessions: [] })).toMatchObject({ allowed: false, reason: 'cloud-empty' });
  });
  it('un instantané plus ancien que le téléphone ne peut pas l’écraser', () => {
    const oldSnapshot = { ...cloud(), sessions: [sess('s1', '2026-11-01')] };
    expect(planRestore(phone(), oldSnapshot).allowed).toBe(false);
  });
});

// ───────── Faux serveur : se comporte comme les tables du cloud pour la personne connectée ─────────
function fakeServer() {
  const sessions = new Map<string, { data: SessionLog; deleted_at: string | null; session_date: string }>();
  const cardioT = new Map<string, { data: CardioSession; deleted_at: string | null; session_date: string }>();
  let settings: { data: Record<string, unknown> } | null = null;
  const backups: { created_at: string; data: Record<string, unknown> }[] = [];
  const res = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers });
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url); const path = u.pathname.replace('/rest/v1/', ''); const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const table = path === 'sessions' ? sessions : path === 'cardio_sessions' ? cardioT : null;
    if (method === 'POST' && table) { for (const r of body) table.set(r.id, { data: r.data, deleted_at: r.deleted_at ?? null, session_date: r.session_date ?? '' }); return res(201, null); }
    if (method === 'POST' && path === 'app_settings') { settings = { data: body[0].data }; return res(201, null); }
    if (method === 'POST' && path === 'backups') { backups.push({ created_at: body.created_at, data: body.data }); return res(201, null); }
    if (method === 'PATCH') return res(204, null);
    if (method === 'GET' && table) {
      const live = [...table.entries()].filter(([, v]) => !v.deleted_at).sort((a, b) => (a[1].session_date + a[0]).localeCompare(b[1].session_date + b[0]));
      if (u.searchParams.get('select') === 'id') return res(206, [], { 'content-range': `0-0/${live.length}` });
      const range = headers.Range?.split('-').map(Number) ?? [0, live.length];
      return res(200, live.slice(range[0], range[1] + 1).map(([, v]) => ({ data: v.data })));
    }
    if (method === 'GET' && path === 'app_settings') return res(200, settings ? [settings] : []);
    if (method === 'GET' && path === 'backups') {
      const eq = u.searchParams.get('created_at');
      if (eq) return res(200, backups.filter((b) => b.created_at === eq.replace('eq.', '')).map((b) => ({ data: b.data })));
      const sorted = [...backups].sort((a, b) => b.created_at.localeCompare(a.created_at));
      const lim = Number(u.searchParams.get('limit') ?? sorted.length);
      return res(200, sorted.slice(0, lim).map((b) => ({ created_at: b.created_at })));
    }
    return res(404, { code: 'PGRST' });
  });
  return { fetchMock, backups, sessions };
}

const fakeClient = () => ({
  auth: { getSession: async () => ({ data: { session: { access_token: 'jwt', user: { id: 'u1', email: 'a@b.fr' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }) },
} as unknown as SupabaseClient);
const makeSvc = (now: Date) => createCloudAccountService({ getClient: async () => fakeClient(), url: 'https://p.supabase.co', publishableKey: 'k', now: () => now, storage: { getItem: () => null, setItem: () => {} } });

afterEach(() => vi.unstubAllGlobals());

describe('lecture paginée', () => {
  it('lit plus d’une page de séances sans en perdre', async () => {
    const srv = fakeServer();
    for (let i = 0; i < 1200; i++) srv.sessions.set(`s${i}`, { data: sess(`s${i}`, '2026-01-01'), deleted_at: null, session_date: '2026-01-01' });
    const reader = createRestReader({ url: 'https://p.supabase.co', publishableKey: 'k', userId: 'u1', getAccessToken: async () => 'jwt', fetchImpl: srv.fetchMock as unknown as typeof fetch, pageSize: 500 });
    await reader.insertSnapshot({}, '2026-12-01T00:00:00Z'); // juste pour vérifier que l'ajout fonctionne
    const settingsPost = await srv.fetchMock('https://p.supabase.co/rest/v1/app_settings', { method: 'POST', body: JSON.stringify([{ data: { setupComplete: true } }]) });
    expect(settingsPost.status).toBe(201);
    const live = await reader.readLive();
    expect(live!.sessions.length).toBe(1200);
  });
});

describe('sauvegarde → instantané → récupération (sur un faux serveur)', () => {
  it('la sauvegarde crée un instantané, qui permet de retrouver exactement les données d’origine', async () => {
    const srv = fakeServer(); vi.stubGlobal('fetch', srv.fetchMock);
    const d = phone();
    const svc = makeSvc(new Date('2026-12-03T10:00:00Z'));
    const r = await svc.sync(d);
    expect(r.status).toBe('ok');
    expect(srv.backups.length).toBe(1);
    // « nouveau téléphone » : on relit l'instantané et la copie actuelle
    const snaps = await svc.listSnapshots();
    expect(snaps).toEqual({ ok: true, value: ['2026-12-03T10:00:00.000Z'] });
    const fromSnap = await svc.readCloud({ kind: 'snapshot', createdAt: '2026-12-03T10:00:00.000Z' });
    const fromLive = await svc.readCloud({ kind: 'live' });
    const { draftSession, ...expected } = d;
    expect(draftSession).toBeDefined();
    expect((fromSnap as { value: AppData }).value).toEqual(expected);
    expect((fromLive as { value: AppData }).value).toEqual(expected);
    expect(countOf((fromSnap as { value: AppData }).value)).toBe(3);
    expect(planRestore({ ...DEFAULT_APP_DATA }, (fromSnap as { value: AppData }).value).allowed).toBe(true);
  });

  it('un instantané au plus par semaine ; un nouveau après 7 jours', async () => {
    const srv = fakeServer(); vi.stubGlobal('fetch', srv.fetchMock);
    await makeSvc(new Date('2026-12-03T10:00:00Z')).sync(phone());
    await makeSvc(new Date('2026-12-05T10:00:00Z')).sync(phone({ sessions: [...phone().sessions, sess('s3', '2026-12-04')] }));
    expect(srv.backups.length).toBe(1);
    await makeSvc(new Date('2026-12-11T10:00:01Z')).sync(phone({ sessions: [...phone().sessions, sess('s3', '2026-12-04')] }));
    expect(srv.backups.length).toBe(2);
  });

  it('l’instantané garde l’état de son jour : la restauration d’un ancien instantané est bloquée si le téléphone a avancé', async () => {
    const srv = fakeServer(); vi.stubGlobal('fetch', srv.fetchMock);
    const old = phone();
    await makeSvc(new Date('2026-12-03T10:00:00Z')).sync(old);
    const newer = phone({ sessions: [...old.sessions, sess('s3', '2026-12-04')] });
    const snap = (await makeSvc(new Date('2026-12-04T10:00:00Z')).readCloud({ kind: 'snapshot', createdAt: '2026-12-03T10:00:00.000Z' })) as { value: AppData };
    expect(snap.value.sessions.length).toBe(2);
    expect(planRestore(newer, snap.value)).toMatchObject({ allowed: false, reason: 'phone-newer', localOnly: 1 });
  });

  it('téléphone vide ou mode démo : aucun instantané', async () => {
    const srv = fakeServer(); vi.stubGlobal('fetch', srv.fetchMock);
    await makeSvc(new Date('2026-12-03T10:00:00Z')).sync({ ...DEFAULT_APP_DATA });
    await makeSvc(new Date('2026-12-03T10:00:00Z')).sync(phone(), { isDemo: true });
    expect(srv.backups.length).toBe(0);
  });

  it('l’échec de l’instantané ne fait pas échouer la sauvegarde', async () => {
    const srv = fakeServer();
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (String(url).includes('/backups') && init?.method === 'POST' ? new Response(null, { status: 500 }) : srv.fetchMock(url, init))));
    const r = await makeSvc(new Date('2026-12-03T10:00:00Z')).sync(phone());
    expect(r.status).toBe('ok');
  });

  it('lecture sans session : erreur claire, aucun accès réseau', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const noSession = { auth: { getSession: async () => ({ data: { session: null } }) } } as unknown as SupabaseClient;
    const svc = createCloudAccountService({ getClient: async () => noSession, url: 'https://p.supabase.co', publishableKey: 'k' });
    expect((await svc.readCloud({ kind: 'live' })).ok).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('récupérer les séances manquantes', () => {
  it('ajoute ce que seul le compte a, sans toucher au téléphone', () => {
    const local = phone({ sessions: [sess('s1', '2026-11-01', { note: 'modifiée ici' }), sess('s9', '2026-12-01')] });
    const merged = addMissingFromCloud(local, phone());
    expect(merged.sessions.map((s) => s.id)).toEqual(['s1', 's9', 's2']);
    expect(merged.sessions[0]).toBe(local.sessions[0]);
    expect(merged.workoutTypes).toBe(local.workoutTypes);
    expect(merged.cardioSessions).toHaveLength(1);
  });
});

describe('effacement confirmé : photo de la copie d’abord', () => {
  it('une photo de la copie en ligne est prise avant d’effacer', async () => {
    const srv = fakeServer(); vi.stubGlobal('fetch', srv.fetchMock);
    const svc = makeSvc(new Date('2026-12-03T10:00:00Z'));
    await svc.sync(phone());
    await makeSvc(new Date('2026-12-04T10:00:00Z')).sync(phone({ sessions: [sess('s1', '2026-11-01')] }), { confirmDeletions: true });
    expect(srv.backups).toHaveLength(2);
    expect((srv.backups[1].data.sessions as unknown[]).length).toBe(2);
  });
  it('si la photo échoue, rien n’est envoyé ni effacé', async () => {
    const srv = fakeServer(); vi.stubGlobal('fetch', srv.fetchMock);
    await makeSvc(new Date('2026-12-03T10:00:00Z')).sync(phone());
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method !== 'GET') calls.push(`${method} ${new URL(url).pathname}`);
      if (method === 'POST' && url.includes('/backups')) return new Response('{}', { status: 500 });
      return srv.fetchMock(url, init);
    }));
    const r = await makeSvc(new Date('2026-12-04T10:00:00Z')).sync(phone({ sessions: [] }), { confirmDeletions: true });
    expect(r.status).toBe('error');
    expect(calls).toEqual(['POST /rest/v1/backups']);
  });
});
