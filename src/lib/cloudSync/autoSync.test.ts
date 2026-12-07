import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AppData, SessionLog } from '../types';
import { DEFAULT_APP_DATA } from '../types';
import { runSync } from './engine';
import { createMemoryStateStore } from './syncState';
import { createAutoSync, type AutoSyncService, type AutoSyncState } from './autoSync';
import type { CloudTransport } from './types';

const session = (n: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `s${n}`, date: '2026-11-01', workoutTypeId: 'wt1', workoutTypeName: 'Push', sets: [], startTime: n, ...extra,
});
const dataOf = (n: number, extra: Partial<SessionLog> = {}): AppData => ({
  ...DEFAULT_APP_DATA, setupComplete: true, sessions: Array.from({ length: n }, (_, i) => session(i + 1, i === n - 1 ? extra : {})),
});

// Faux cloud : garde les lignes (clé = id), compte chaque écriture, peut tomber en panne.
function makeCloud() {
  const rows = new Map<string, string>();
  let writes = 0;
  let down = false;
  const transport: CloudTransport = {
    async upsertSessions(r) { if (down) throw new Error('réseau coupé'); writes += r.length; r.forEach((x) => rows.set(x.id, x.fingerprint)); },
    async upsertCardio() { if (down) throw new Error('réseau coupé'); },
    async upsertSettings() { if (down) throw new Error('réseau coupé'); },
    async markDeleted() { if (down) throw new Error('réseau coupé'); },
    async countRemote() { if (down) throw new Error('réseau coupé'); return { sessions: rows.size, cardio: 0 }; },
  };
  return { rows, transport, setDown: (v: boolean) => { down = v; }, writes: () => writes };
}

function setup(opts: { signedIn?: boolean; online?: boolean } = {}) {
  const cloud = makeCloud();
  const store = createMemoryStateStore();
  const env = { signedIn: opts.signedIn ?? true, online: opts.online ?? true, syncs: 0, demoFlags: [] as boolean[] };
  const service: AutoSyncService = {
    async getSession() { return env.signedIn ? { userId: 'u1' } : null; },
    async sync(data, o) { env.syncs++; env.demoFlags.push(!!o?.isDemo); return runSync(data, { transport: cloud.transport, store, isDemo: o?.isDemo }); },
  };
  const states: AutoSyncState[] = [];
  const getService = vi.fn(async () => (env.signedIn ? service : null));
  const auto = createAutoSync({ getService, isOnline: () => env.online, onState: (s) => states.push(s), debounceMs: 1000, retryDelaysMs: [10_000, 20_000] });
  return { cloud, env, auto, states, getService, store };
}

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('envoi automatique', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('n’envoie rien avant la fin du délai, puis envoie la séance et annonce « sauvegardé »', async () => {
    const { cloud, auto, states } = setup();
    auto.notify(dataOf(2));
    await tick(500);
    expect(cloud.rows.size).toBe(0); // l'enregistrement local n'attend rien : l'envoi vient après
    await tick(600);
    expect(cloud.rows.size).toBe(2);
    expect(states).toEqual(['syncing', 'saved']);
  });

  it('plusieurs changements rapprochés = un seul envoi', async () => {
    const { env, auto } = setup();
    auto.notify(dataOf(1)); await tick(400);
    auto.notify(dataOf(2)); await tick(400);
    auto.notify(dataOf(3)); await tick(1100);
    expect(env.syncs).toBe(1);
  });

  it('une séance modifiée repart, sans doublon', async () => {
    const { cloud, auto } = setup();
    auto.notify(dataOf(2)); await tick(1100);
    expect(cloud.rows.size).toBe(2);
    const before = cloud.rows.get('s2');
    auto.notify(dataOf(2, { notes: 'plus lourd' })); await tick(1100);
    expect(cloud.rows.size).toBe(2);
    expect(cloud.rows.get('s2')).not.toBe(before);
  });

  it('un envoi répété sans changement n’écrit rien de plus', async () => {
    const { cloud, auto, states } = setup();
    const d = dataOf(3);
    auto.notify(d); await tick(1100);
    const w = cloud.writes();
    auto.notify(d); await tick(1100);
    auto.notify(d); await tick(1100);
    expect(cloud.writes()).toBe(w);
    expect(cloud.rows.size).toBe(3);
    expect(states.at(-1)).toBe('idle');
  });

  it('hors ligne : rien n’est tenté, « en attente » ; retour du réseau : envoi sans doublon', async () => {
    const { cloud, env, auto, states } = setup({ online: false });
    auto.notify(dataOf(2)); await tick(1100);
    expect(env.syncs).toBe(0);
    expect(states.at(-1)).toBe('waiting');
    env.online = true;
    auto.retryNow(); await tick(10);
    expect(cloud.rows.size).toBe(2);
    expect(states.at(-1)).toBe('saved');
    auto.retryNow(); await tick(10);
    expect(cloud.writes()).toBe(2);
  });

  it('réseau annoncé mais envoi refusé : en attente, réessai automatique avec délai croissant, puis sauvegardé', async () => {
    const { cloud, env, auto, states } = setup();
    cloud.setDown(true);
    auto.notify(dataOf(2)); await tick(1100);
    expect(states.at(-1)).toBe('waiting');
    expect(env.syncs).toBe(1);
    await tick(10_000);
    expect(env.syncs).toBe(2);
    await tick(20_000);
    expect(env.syncs).toBe(3);
    cloud.setDown(false);
    await tick(20_000);
    expect(cloud.rows.size).toBe(2);
    expect(states.at(-1)).toBe('saved');
    expect(cloud.writes()).toBe(2); // jamais écrit deux fois
  });

  it('sans compte actif : aucun envoi, aucun affichage, rien de chargé de plus', async () => {
    const { cloud, env, auto, states } = setup({ signedIn: false });
    auto.notify(dataOf(2)); await tick(1100);
    expect(env.syncs).toBe(0);
    expect(cloud.rows.size).toBe(0);
    expect(states.every((s) => s === 'off')).toBe(true);
  });

  it('mode démo : jamais d’envoi', async () => {
    const { env, getService, auto } = setup();
    auto.notify(dataOf(2), { isDemo: true }); await tick(5000);
    expect(env.syncs).toBe(0);
    expect(getService).not.toHaveBeenCalled();
    expect(auto.getState()).toBe('off');
  });

  it('passer en démo annule un envoi programmé', async () => {
    const { env, auto } = setup();
    auto.notify(dataOf(2)); await tick(500);
    auto.notify(dataOf(2), { isDemo: true }); await tick(5000);
    expect(env.syncs).toBe(0);
  });

  it('téléphone vide : jamais d’envoi automatique', async () => {
    const { env, auto } = setup();
    auto.notify({ ...DEFAULT_APP_DATA, setupComplete: true, sessions: [] }); await tick(5000);
    expect(env.syncs).toBe(0);
    expect(auto.getState()).toBe('off');
  });

  it('une séance ajoutée pendant un envoi part juste après', async () => {
    const { cloud, auto } = setup();
    auto.notify(dataOf(1));
    await tick(1000); // l'envoi démarre
    auto.notify(dataOf(2)); // arrive pendant/juste après
    await tick(3000);
    expect(cloud.rows.size).toBe(2);
  });

  it('garde-fou : séances disparues du téléphone → « à vérifier », la copie en ligne reste, pas de boucle', async () => {
    const { cloud, env, auto, states } = setup();
    auto.notify(dataOf(10)); await tick(1100);
    expect(cloud.rows.size).toBe(10);
    auto.notify(dataOf(1)); await tick(1100);
    expect(states.at(-1)).toBe('attention');
    expect(cloud.rows.size).toBe(10);
    const n = env.syncs;
    await tick(120_000);
    expect(env.syncs).toBe(n);
  });

  it('stop() annule tout', async () => {
    const { env, auto } = setup();
    auto.notify(dataOf(2)); auto.stop(); await tick(5000);
    expect(env.syncs).toBe(0);
  });
});

describe('connexion perdue', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const make = (o: { service: AutoSyncService | null; online?: boolean; stored?: boolean; was?: boolean }) => createAutoSync({
    getService: async () => o.service, isOnline: () => o.online ?? true, hasStoredSession: () => !!o.stored, wasConnected: () => o.was ?? true, debounceMs: 10,
  });
  const noSession = (): AutoSyncService => ({ getSession: vi.fn(async () => null), sync: vi.fn() });
  const run = async (a: ReturnType<typeof createAutoSync>) => { a.notify(dataOf(1)); await vi.advanceTimersByTimeAsync(20); return a.getState(); };

  it('plus de connexion alors que le téléphone sauvegardait : « reconnecte-toi »', async () => {
    expect(await run(make({ service: null }))).toBe('signed-out');
    expect(await run(make({ service: noSession() }))).toBe('signed-out');
  });
  it('jamais eu de compte : rien', async () => {
    expect(await run(make({ service: null, was: false }))).toBe('off');
  });
  it('longue coupure (connexion gardée, impossible à renouveler) : « en attente », pas « reconnecte-toi »', async () => {
    const s = noSession();
    expect(await run(make({ service: s, online: false, stored: true }))).toBe('waiting');
    expect(s.getSession).not.toHaveBeenCalled();
    expect(await run(make({ service: noSession(), online: true, stored: true }))).toBe('waiting');
  });
});
