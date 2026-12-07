import { describe, it, expect, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { AppData, CardioSession, SessionLog } from '../types';
import { DEFAULT_APP_DATA } from '../types';
import { fingerprint, stableStringify } from './fingerprint';
import { computePlan, canStartAccount, guardTripped, settingsData } from './plan';
import { runSync, createSyncRunner } from './engine';
import { createLocalStorageStateStore, createMemoryStateStore, emptySyncState, parseSyncState, syncStateKeyFor, SYNC_STATE_KEY } from './syncState';
import { createRestTransport } from './restTransport';
import type { CloudTransport } from './types';

const NOW = new Date('2026-12-03T10:00:00.000Z');
const now = () => NOW;

const session = (n: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `s${n}`, date: '2026-11-01', workoutTypeId: 'wt1', workoutTypeName: 'Push', sets: [], startTime: n, ...extra,
});
const cardio = (n: number, extra: Partial<CardioSession> = {}): CardioSession => ({
  id: `c${n}`, date: '2026-11-02', activityType: 'Course à pied', durationMinutes: 30, ...extra,
});
const makeData = (ns = 3, cs = 1): AppData => ({
  ...DEFAULT_APP_DATA,
  setupComplete: true,
  sessions: Array.from({ length: ns }, (_, i) => session(i + 1)),
  cardioSessions: Array.from({ length: cs }, (_, i) => cardio(i + 1)),
  bodyWeightLogs: [{ date: '2026-11-01', weight: 60 }],
});

// Transport factice : enregistre tout, peut tomber en panne à la demande, garde un « cloud » en mémoire.
function fakeTransport(opts: { failOnSessionsCall?: number; failAlways?: boolean; failCount?: boolean } = {}) {
  const cloud = { sessions: new Map<string, { deleted: boolean }>(), cardio: new Map<string, { deleted: boolean }>(), settings: 0 };
  const calls: string[] = [];
  let sessionsCalls = 0;
  const t: CloudTransport = {
    async upsertSessions(rows) {
      calls.push(`upsertSessions:${rows.length}`);
      sessionsCalls++;
      if (opts.failAlways || sessionsCalls === opts.failOnSessionsCall) throw new Error('réseau coupé');
      rows.forEach((r) => cloud.sessions.set(r.id, { deleted: false }));
    },
    async upsertCardio(rows) {
      calls.push(`upsertCardio:${rows.length}`);
      if (opts.failAlways) throw new Error('réseau coupé');
      rows.forEach((r) => cloud.cardio.set(r.id, { deleted: false }));
    },
    async upsertSettings() {
      calls.push('upsertSettings');
      if (opts.failAlways) throw new Error('réseau coupé');
      cloud.settings++;
    },
    async markDeleted(kind, ids) {
      calls.push(`markDeleted:${kind}:${ids.length}`);
      for (const id of ids) { const m = kind === 'sessions' ? cloud.sessions : cloud.cardio; const row = m.get(id); if (row) row.deleted = true; }
    },
    async countRemote() {
      calls.push('countRemote');
      if (opts.failCount) throw new Error('comptage indisponible');
      const live = (m: Map<string, { deleted: boolean }>) => [...m.values()].filter((r) => !r.deleted).length;
      return { sessions: live(cloud.sessions), cardio: live(cloud.cardio) };
    },
  };
  return Object.assign(t, { cloud, calls });
}

describe('fingerprint', () => {
  it('ne dépend pas de l’ordre des clés', () => {
    expect(fingerprint({ a: 1, b: { c: 2, d: 3 } })).toBe(fingerprint({ b: { d: 3, c: 2 }, a: 1 }));
  });
  it('change dès que le contenu change', () => {
    expect(fingerprint({ a: 1 })).not.toBe(fingerprint({ a: 2 }));
    expect(fingerprint({ a: [1, 2] })).not.toBe(fingerprint({ a: [2, 1] }));
  });
  it('ignore les clés indéfinies (comme JSON)', () => {
    expect(fingerprint({ a: 1, b: undefined })).toBe(fingerprint({ a: 1 }));
    expect(stableStringify({ a: undefined })).toBe('{}');
  });
});

describe('plan : ce qui part', () => {
  it('premier envoi : tout part, sans le brouillon ni le « plus tard » du rappel de pesée', () => {
    const data = { ...makeData(), draftSession: { workoutTypeId: 'wt1', sets: [], startTime: 1 }, bodyweightReminderSnoozedUntil: '2026-12-10' } as AppData;
    const plan = computePlan(data, emptySyncState(), NOW.toISOString());
    expect(plan.sessionUpserts).toHaveLength(3);
    expect(plan.cardioUpserts).toHaveLength(1);
    const keys = Object.keys(plan.settingsUpsert!.data as object);
    expect(keys).not.toContain('draftSession');
    expect(keys).not.toContain('bodyweightReminderSnoozedUntil');
    expect(keys).not.toContain('sessions');
    expect(keys).not.toContain('cardioSessions');
    expect(keys).toContain('bodyWeightLogs'); // les pesées partent (tonnage)
    expect(keys).toContain('workoutTypes');
  });
  it('la séance complète est envoyée telle quelle avec ses colonnes de recherche', () => {
    const s = session(1, { programName: 'PPL', notes: 'ok' });
    const plan = computePlan({ ...makeData(0, 0), sessions: [s] }, emptySyncState(), NOW.toISOString());
    expect(plan.sessionUpserts[0]).toMatchObject({ id: 's1', session_date: '2026-11-01', type_name: 'Push', program_name: 'PPL', deleted_at: null });
    expect(plan.sessionUpserts[0].data).toEqual(s);
  });
  it('le cardio « Autre » prend son libellé personnalisé comme nom', () => {
    const plan = computePlan({ ...makeData(0, 0), cardioSessions: [cardio(1, { activityType: 'Autre', customActivityLabel: 'Escalade' })] }, emptySyncState(), NOW.toISOString());
    expect(plan.cardioUpserts[0].type_name).toBe('Escalade');
  });
  it('rien n’est modifié : ni les données ni l’état', () => {
    const data = makeData();
    const state = emptySyncState();
    const dataBefore = JSON.stringify(data);
    computePlan(data, state, NOW.toISOString());
    expect(JSON.stringify(data)).toBe(dataBefore);
    expect(state).toEqual(emptySyncState());
  });
  it('ids en double : seule la première occurrence part, le doublon est signalé', () => {
    const data = { ...makeData(0, 0), sessions: [session(1), session(1, { notes: 'autre' }), session(2)] };
    const plan = computePlan(data, emptySyncState(), NOW.toISOString());
    expect(plan.sessionUpserts.map((r) => r.id)).toEqual(['s1', 's2']);
    expect(plan.duplicates.sessions).toEqual(['s1']);
    expect((plan.sessionUpserts[0].data as SessionLog).notes).toBeUndefined();
  });
  it('entrées sans id exploitable : ignorées et comptées', () => {
    const bad = [{ ...session(9), id: '' }, { ...session(9), id: undefined }, { ...session(9), id: 'x'.repeat(101) }, null] as unknown as SessionLog[];
    const plan = computePlan({ ...makeData(0, 0), sessions: [session(1), ...bad] }, emptySyncState(), NOW.toISOString());
    expect(plan.sessionUpserts).toHaveLength(1);
    expect(plan.invalid.sessions).toBe(4);
  });
  it('données incomplètes (sessions/cardio absents) : pas d’exception', () => {
    expect(() => computePlan({ ...DEFAULT_APP_DATA, sessions: undefined, cardioSessions: undefined } as unknown as AppData, emptySyncState(), NOW.toISOString())).not.toThrow();
  });
  it('settingsData ne touche pas à l’objet d’origine', () => {
    const data = { ...makeData(), draftSession: { workoutTypeId: 'x', sets: [], startTime: 1 } } as AppData;
    settingsData(data);
    expect(data.draftSession).toBeDefined();
    expect(data.sessions).toHaveLength(3);
  });
});

describe('garde-fou « tout est vide »', () => {
  it('seuils : plus de 5 manquantes ET plus de 30 %', () => {
    expect(guardTripped(5, 10)).toBe(false);   // pas plus de 5
    expect(guardTripped(6, 100)).toBe(false);  // moins de 30 %
    expect(guardTripped(6, 10)).toBe(true);
    expect(guardTripped(40, 100)).toBe(true);
    expect(guardTripped(10, 0)).toBe(false);
  });
  it('tout a disparu : bloqué même avec peu d’entrées (« un téléphone vide ne vide jamais le cloud »)', () => {
    expect(guardTripped(1, 1, 0)).toBe(true);
    expect(guardTripped(3, 3, 0)).toBe(true);
    expect(guardTripped(1, 3, 2)).toBe(false); // il reste des entrées : suppression douce normale
  });
  it('téléphone vidé : aucune suppression propagée, garde-fou signalé', () => {
    const state = emptySyncState();
    for (let i = 1; i <= 20; i++) state.sessions[`s${i}`] = 'fp';
    const plan = computePlan({ ...makeData(0, 0) }, state, NOW.toISOString());
    expect(plan.deleteSessionIds).toEqual([]);
    expect(plan.guards).toEqual([{ kind: 'sessions', missing: 20, previouslySynced: 20 }]);
  });
  it('une ou deux séances supprimées à la main : suppression douce normale', () => {
    const state = emptySyncState();
    for (let i = 1; i <= 20; i++) state.sessions[`s${i}`] = 'fp';
    const data = { ...makeData(0, 0), sessions: Array.from({ length: 19 }, (_, i) => session(i + 1)) };
    const plan = computePlan(data, state, NOW.toISOString());
    expect(plan.deleteSessionIds).toEqual(['s20']);
    expect(plan.guards).toEqual([]);
  });
  it('le garde-fou du cardio est indépendant de celui des séances', () => {
    const state = emptySyncState();
    for (let i = 1; i <= 10; i++) state.cardio[`c${i}`] = 'fp';
    const plan = computePlan({ ...makeData(0, 0) }, state, NOW.toISOString());
    expect(plan.guards.map((g) => g.kind)).toEqual(['cardio']);
  });
});

describe('canStartAccount (écran d’inscription)', () => {
  it('téléphone vide : bloqué, sauf « Je commence de zéro »', () => {
    expect(canStartAccount(makeData(0, 0))).toEqual({ allowed: false, reason: 'no-history' });
    expect(canStartAccount(makeData(0, 0), true).allowed).toBe(true);
  });
  it('de l’historique (muscu ou cardio seul) suffit', () => {
    expect(canStartAccount(makeData(1, 0)).allowed).toBe(true);
    expect(canStartAccount(makeData(0, 1)).allowed).toBe(true);
  });
});

describe('envoi : idempotence, paquets, reprise', () => {
  it('premier envoi puis rien à renvoyer (idempotent, pas de doublon)', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    const first = await runSync(makeData(), { transport: t, store, now });
    expect(first.status).toBe('ok');
    expect(first.sent).toEqual({ sessions: 3, cardio: 1, settings: true });
    const second = await runSync(makeData(), { transport: t, store, now });
    expect(second.sent).toEqual({ sessions: 0, cardio: 0, settings: false });
    expect(t.cloud.sessions.size).toBe(3);
  });
  it('relancé 10 fois : toujours le même cloud', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    for (let i = 0; i < 10; i++) await runSync(makeData(), { transport: t, store, now });
    expect(t.cloud.sessions.size).toBe(3);
    expect(t.cloud.settings).toBe(1);
  });
  it('seule la séance corrigée est renvoyée', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    await runSync(makeData(), { transport: t, store, now });
    const data = makeData(); data.sessions[1] = session(2, { notes: 'corrigée' });
    const r = await runSync(data, { transport: t, store, now });
    expect(r.sent).toEqual({ sessions: 1, cardio: 0, settings: false });
  });
  it('seul un changement de réglages envoie les réglages', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    await runSync(makeData(), { transport: t, store, now });
    const r = await runSync({ ...makeData(), weeklyGoal: 5 }, { transport: t, store, now });
    expect(r.sent).toEqual({ sessions: 0, cardio: 0, settings: true });
  });
  it('un brouillon de séance en cours ne déclenche aucun envoi', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    await runSync(makeData(), { transport: t, store, now });
    const r = await runSync({ ...makeData(), draftSession: { workoutTypeId: 'wt1', sets: [], startTime: 5 } }, { transport: t, store, now });
    expect(r.sent).toEqual({ sessions: 0, cardio: 0, settings: false });
  });
  it('paquets de 100 : 250 séances = 3 envois', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    const r = await runSync(makeData(250, 0), { transport: t, store, now });
    expect(t.calls.filter((c) => c.startsWith('upsertSessions'))).toEqual(['upsertSessions:100', 'upsertSessions:100', 'upsertSessions:50']);
    expect(r.sent.sessions).toBe(250);
    expect(r.verification).toMatchObject({ match: true });
  });
  it('coupure au 2e paquet : les 100 premières sont gardées, la reprise n’envoie que le reste', async () => {
    const t1 = fakeTransport({ failOnSessionsCall: 2 }); const store = createMemoryStateStore();
    const r1 = await runSync(makeData(250, 0), { transport: t1, store, now });
    expect(r1.status).toBe('error');
    expect(r1.sent.sessions).toBe(100);
    expect(Object.keys(store.current.sessions)).toHaveLength(100);
    const t2 = fakeTransport();
    const r2 = await runSync(makeData(250, 0), { transport: t2, store, now });
    expect(r2.status).toBe('ok');
    expect(r2.sent.sessions).toBe(150);
  });
  it('séance supprimée sur le téléphone : suppression douce côté cloud, état nettoyé', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    await runSync(makeData(), { transport: t, store, now });
    const data = makeData(); data.sessions.pop();
    const r = await runSync(data, { transport: t, store, now });
    expect(r.deleted.sessions).toBe(1);
    expect(t.cloud.sessions.get('s3')).toEqual({ deleted: true }); // la ligne reste
    expect(store.current.sessions.s3).toBeUndefined();
    expect(r.verification?.match).toBe(true);
  });
  it('séance supprimée puis recréée avec le même id : renvoyée et de nouveau vivante', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    await runSync(makeData(), { transport: t, store, now });
    const without = makeData(); without.sessions.pop();
    await runSync(without, { transport: t, store, now });
    await runSync(makeData(), { transport: t, store, now });
    expect(t.cloud.sessions.get('s3')).toEqual({ deleted: false });
  });
  it('téléphone vidé : le cloud ne se vide JAMAIS, statut blocked-guard', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    await runSync(makeData(30, 5), { transport: t, store, now });
    const r = await runSync({ ...DEFAULT_APP_DATA }, { transport: t, store, now });
    expect(r.status).toBe('blocked-guard');
    expect(r.deleted).toEqual({ sessions: 0, cardio: 0 });
    expect(t.calls.some((c) => c.startsWith('markDeleted'))).toBe(false);
    expect([...t.cloud.sessions.values()].every((s) => !s.deleted)).toBe(true);
    expect(r.verification?.match).toBe(false); // l'écran ne dira donc pas « sauvegardé ✓ »
  });
  it('« vérifié » seulement si les comptes concordent', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    const r = await runSync(makeData(142, 0), { transport: t, store, now });
    expect(r.verification).toEqual({ local: { sessions: 142, cardio: 0 }, remote: { sessions: 142, cardio: 0 }, match: true });
  });
  it('comptage indisponible : l’envoi reste réussi, sans verification', async () => {
    const t = fakeTransport({ failCount: true }); const store = createMemoryStateStore();
    const r = await runSync(makeData(), { transport: t, store, now });
    expect(r.status).toBe('ok');
    expect(r.verification).toBeUndefined();
  });
  it('progression : 0 au départ puis après chaque paquet, jusqu’au total', async () => {
    const seen: string[] = [];
    await runSync(makeData(250, 10), { transport: fakeTransport(), store: createMemoryStateStore(), now, onProgress: (p) => seen.push(`${p.sent}/${p.total}`) });
    expect(seen).toEqual(['0/260', '100/260', '200/260', '250/260', '260/260']);
  });
  it('une erreur dans l’affichage de la progression n’interrompt pas l’envoi', async () => {
    const r = await runSync(makeData(), { transport: fakeTransport(), store: createMemoryStateStore(), now, onProgress: () => { throw new Error('écran fermé'); } });
    expect(r.status).toBe('ok');
  });
  it('date de dernier envoi réussi enregistrée', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    await runSync(makeData(), { transport: t, store, now });
    expect(store.current.lastSuccessAt).toBe(NOW.toISOString());
  });
});

describe('envoi : mode démo, hors ligne, données protégées', () => {
  it('mode démo : aucun appel au cloud, aucun état écrit', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore(); const save = vi.spyOn(store, 'save');
    const r = await runSync(makeData(), { transport: t, store, now, isDemo: true });
    expect(r.status).toBe('skipped-demo');
    expect(t.calls).toEqual([]);
    expect(save).not.toHaveBeenCalled();
  });
  it('cloud injoignable : pas d’exception, statut error, état inchangé', async () => {
    const t = fakeTransport({ failAlways: true }); const store = createMemoryStateStore();
    const r = await runSync(makeData(), { transport: t, store, now });
    expect(r.status).toBe('error');
    expect(r.error).toContain('réseau coupé');
    expect(store.current).toEqual(emptySyncState());
  });
  it('un message d’erreur très long est tronqué', async () => {
    const t = fakeTransport(); t.upsertSessions = async () => { throw new Error('x'.repeat(5000)); };
    const r = await runSync(makeData(), { transport: t, store: createMemoryStateStore(), now });
    expect(r.error!.length).toBeLessThanOrEqual(200);
  });
  it('les données de l’app ne sont jamais modifiées (même gelées en profondeur)', async () => {
    const deepFreeze = <T,>(o: T): T => { if (o && typeof o === 'object') { Object.values(o as object).forEach(deepFreeze); Object.freeze(o); } return o; };
    const data = deepFreeze(makeData(5, 2));
    const before = JSON.stringify(data);
    const r = await runSync(data, { transport: fakeTransport(), store: createMemoryStateStore(), now });
    expect(r.status).toBe('ok');
    expect(JSON.stringify(data)).toBe(before);
  });
  it('un seul envoi à la fois : un déclencheur pendant un envoi reprend le même résultat', async () => {
    const t = fakeTransport(); const store = createMemoryStateStore();
    const runner = createSyncRunner({ transport: t, store, now });
    const a = runner.run(makeData()); const b = runner.run(makeData());
    expect(a).toBe(b);
    expect(runner.isRunning()).toBe(true);
    await a;
    expect(runner.isRunning()).toBe(false);
    expect(t.cloud.sessions.size).toBe(3);
  });
});

describe('état d’envoi : clé séparée', () => {
  it('lecture tolérante : contenu illisible ou d’une autre version → état vide', () => {
    expect(parseSyncState(null)).toEqual(emptySyncState());
    expect(parseSyncState('pas du json')).toEqual(emptySyncState());
    expect(parseSyncState(JSON.stringify({ version: 2, sessions: {}, cardio: {} }))).toEqual(emptySyncState());
    expect(parseSyncState(JSON.stringify({ version: 1, sessions: { a: 1 }, cardio: {} }))).toEqual(emptySyncState());
  });
  it('n’écrit que dans sa propre clé, jamais dans fitness-tracker-data', async () => {
    const backing = new Map<string, string>([['fitness-tracker-data', '{"intact":true}']]);
    const storage = { getItem: (k: string) => backing.get(k) ?? null, setItem: vi.fn((k: string, v: string) => { backing.set(k, v); }) };
    await runSync(makeData(), { transport: fakeTransport(), store: createLocalStorageStateStore(storage), now });
    expect(storage.setItem.mock.calls.every(([k]) => k === SYNC_STATE_KEY)).toBe(true);
    expect(backing.get('fitness-tracker-data')).toBe('{"intact":true}');
    expect(SYNC_STATE_KEY).toBe('fitness-tracker-cloud-sync');
  });
  it('un échec d’écriture (stockage plein) n’interrompt pas l’envoi', async () => {
    const storage = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    const r = await runSync(makeData(), { transport: fakeTransport(), store: createLocalStorageStateStore(storage), now });
    expect(r.status).toBe('ok');
  });
  it('un état par compte : un autre compte sur le même téléphone repart de zéro', async () => {
    const backing = new Map<string, string>();
    const storage = { getItem: (k: string) => backing.get(k) ?? null, setItem: (k: string, v: string) => { backing.set(k, v); } };
    const t = fakeTransport();
    await runSync(makeData(), { transport: t, store: createLocalStorageStateStore(storage, syncStateKeyFor('A')), now });
    const rB = await runSync(makeData(), { transport: t, store: createLocalStorageStateStore(storage, syncStateKeyFor('B')), now });
    expect(rB.sent.sessions).toBe(3);
    expect([...backing.keys()].sort()).toEqual([syncStateKeyFor('A'), syncStateKeyFor('B')]);
  });
  it('relit son état entre deux lancements de l’app', async () => {
    const backing = new Map<string, string>();
    const storage = { getItem: (k: string) => backing.get(k) ?? null, setItem: (k: string, v: string) => { backing.set(k, v); } };
    const t = fakeTransport();
    await runSync(makeData(), { transport: t, store: createLocalStorageStateStore(storage), now });
    const r = await runSync(makeData(), { transport: t, store: createLocalStorageStateStore(storage), now });
    expect(r.sent).toEqual({ sessions: 0, cardio: 0, settings: false });
  });
});

describe('transport REST (fetch simulé)', () => {
  const mkFetch = (handler: (url: string, init: RequestInit) => Response | Promise<Response>) => vi.fn(async (url: string, init: RequestInit) => handler(url, init));
  const opts = (fetchImpl: typeof fetch) => ({ url: 'https://p.supabase.co/', publishableKey: 'sb_publishable_x', getAccessToken: async () => 'jwt', userId: 'u1', fetchImpl });

  it('upsert : bonne adresse, clé publique + jeton, user_id ajouté, fusion des doublons', async () => {
    const f = mkFetch(() => new Response(null, { status: 201 }));
    const t = createRestTransport(opts(f as unknown as typeof fetch));
    await t.upsertSessions(computePlan(makeData(2, 0), emptySyncState(), NOW.toISOString()).sessionUpserts);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://p.supabase.co/rest/v1/sessions?on_conflict=user_id,id');
    const h = init.headers as Record<string, string>;
    expect(h.apikey).toBe('sb_publishable_x');
    expect(h.Authorization).toBe('Bearer jwt');
    expect(h.Prefer).toContain('resolution=merge-duplicates');
    const body = JSON.parse(init.body as string);
    expect(body).toHaveLength(2);
    expect(body.every((r: { user_id: string }) => r.user_id === 'u1')).toBe(true);
  });
  it('liste vide : aucun appel réseau', async () => {
    const f = mkFetch(() => new Response(null, { status: 201 }));
    const t = createRestTransport(opts(f as unknown as typeof fetch));
    await t.upsertSessions([]); await t.upsertCardio([]);
    expect(f).not.toHaveBeenCalled();
  });
  it('suppression douce : PATCH filtré sur le compte, ids cités et échappés, par lots de 100', async () => {
    const f = mkFetch(() => new Response(null, { status: 204 }));
    const t = createRestTransport(opts(f as unknown as typeof fetch));
    const ids = Array.from({ length: 150 }, (_, i) => `s${i}`); ids[0] = 'a"b,c)';
    await t.markDeleted('sessions', ids, NOW.toISOString());
    expect(f).toHaveBeenCalledTimes(2);
    const [url, init] = f.mock.calls[0];
    expect(init.method).toBe('PATCH');
    expect(url).toContain('sessions?user_id=eq.u1&id=in.');
    expect(decodeURIComponent((url as string).split('id=in.')[1]).startsWith('("a\\"b,c)",')).toBe(true);
    expect(JSON.parse(init.body as string)).toEqual({ deleted_at: NOW.toISOString(), updated_at: NOW.toISOString() });
    expect(Object.keys(JSON.parse(init.body as string))).not.toContain('data'); // jamais d'effacement du contenu
  });
  it('n’émet jamais de DELETE', async () => {
    const f = mkFetch(() => new Response('[]', { status: 200, headers: { 'content-range': '*/0' } }));
    const t = createRestTransport(opts(f as unknown as typeof fetch));
    await t.upsertSessions(computePlan(makeData(1, 0), emptySyncState(), NOW.toISOString()).sessionUpserts);
    await t.upsertCardio(computePlan(makeData(0, 1), emptySyncState(), NOW.toISOString()).cardioUpserts);
    await t.upsertSettings({ data: {}, updated_at: NOW.toISOString() });
    await t.markDeleted('cardio', ['c1'], NOW.toISOString());
    await t.countRemote();
    expect(f.mock.calls.map((c) => c[1].method)).not.toContain('DELETE');
  });
  it('comptage : lit content-range, filtre les lignes supprimées', async () => {
    const f = mkFetch((url) => new Response('[]', { status: 206, headers: { 'content-range': url.includes('cardio') ? '0-0/4' : '0-0/142' } }));
    const t = createRestTransport(opts(f as unknown as typeof fetch));
    expect(await t.countRemote()).toEqual({ sessions: 142, cardio: 4 });
    expect(f.mock.calls[0][0]).toContain('deleted_at=is.null');
  });
  it('comptage vide (« */0 ») et illisible', async () => {
    const t0 = createRestTransport(opts(mkFetch(() => new Response('[]', { status: 200, headers: { 'content-range': '*/0' } })) as unknown as typeof fetch));
    expect(await t0.countRemote()).toEqual({ sessions: 0, cardio: 0 });
    const tx = createRestTransport(opts(mkFetch(() => new Response('[]', { status: 200 })) as unknown as typeof fetch));
    await expect(tx.countRemote()).rejects.toThrow('illisible');
  });
  it('refus du cloud : erreur courte avec le code, sans secret', async () => {
    const f = mkFetch(() => new Response(JSON.stringify({ code: '42501', message: 'permission denied' }), { status: 403 }));
    const t = createRestTransport(opts(f as unknown as typeof fetch));
    const err = (await t.upsertSettings({ data: {}, updated_at: 'x' }).then(() => new Error('aucune erreur'), (e: unknown) => e)) as Error;
    expect(err.message).toBe('Cloud : refus HTTP 403 (42501)');
    expect(err.message).not.toContain('jwt');
  });
  it('coupure réseau : l’erreur remonte (le moteur la transforme en statut error)', async () => {
    const f = mkFetch(() => { throw new TypeError('Failed to fetch'); });
    const t = createRestTransport(opts(f as unknown as typeof fetch));
    const r = await runSync(makeData(), { transport: t, store: createMemoryStateStore(), now });
    expect(r.status).toBe('error');
  });
  it('délai dépassé', async () => {
    const f = mkFetch((_u, init) => new Promise<Response>((_res, rej) => { init.signal!.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))); }));
    const t = createRestTransport({ ...opts(f as unknown as typeof fetch), timeoutMs: 20 });
    await expect(t.upsertSettings({ data: {}, updated_at: 'x' })).rejects.toThrow('délai dépassé');
  });
});

describe('règles absolues : lues dans le code lui-même', () => {
  const files = readdirSync(__dirname).filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts'));
  const src = (n: string) => readFileSync(path.join(__dirname, n), 'utf8');
  it('aucun fichier n’importe storage.ts ni ne nomme la clé des données', () => {
    for (const n of files) {
      expect(src(n), n).not.toMatch(/from ['"]\.\.\/storage['"]/);
      expect(src(n), n).not.toContain('fitness-tracker-data');
    }
  });
  it('rien n’émet de DELETE ni n’utilise de clé secrète', () => {
    for (const n of files) {
      expect(src(n), n).not.toMatch(/method:\s*['"]DELETE['"]/);
      expect(src(n), n).not.toMatch(/service_role|sb_secret/);
    }
  });
  it('seul syncState.ts touche au localStorage', () => {
    for (const n of files.filter((f) => f !== 'syncState.ts')) expect(src(n), n).not.toMatch(/localStorage/);
  });
});

describe('suppressions confirmées par la personne', () => {
  const synced = () => {
    const p = computePlan(makeData(20, 0), emptySyncState(), NOW.toISOString());
    return { ...emptySyncState(), sessions: Object.fromEntries(p.sessionUpserts.map((r) => [r.id, r.fingerprint])) };
  };
  it('sans confirmation : bloquées ; avec : seules les absentes sont effacées', () => {
    const local = makeData(5, 0);
    expect(computePlan(local, synced(), NOW.toISOString()).deleteSessionIds).toHaveLength(0);
    const plan = computePlan(local, synced(), NOW.toISOString(), { confirmDeletions: true });
    expect(plan.deleteSessionIds).toHaveLength(15);
    expect(plan.deleteSessionIds).not.toContain(local.sessions[0].id);
    expect(plan.guards).toHaveLength(0);
  });
  it('un téléphone vide ne peut jamais vider le compte, même confirmé', () => {
    const plan = computePlan(makeData(0, 0), synced(), NOW.toISOString(), { confirmDeletions: true });
    expect(plan.deleteSessionIds).toHaveLength(0);
    expect(plan.guards).toHaveLength(1);
  });
});
