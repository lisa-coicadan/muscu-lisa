import { describe, it, expect, vi } from 'vitest';
import type { AppData, SessionLog } from '../types';
import { DEFAULT_APP_DATA } from '../types';
import { runSync } from './engine';
import { createMemoryStateStore } from './syncState';
import { pullFromAccount, mergeFromCloud, type PullDeps } from './startupPull';
import type { CloudTransport } from './types';

const session = (n: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `s${n}`, date: '2026-11-01', workoutTypeId: 'wt1', workoutTypeName: 'Push', sets: [], startTime: n, ...extra,
});
const phone = (ids: number[], extra: Partial<AppData> = {}): AppData => ({ ...DEFAULT_APP_DATA, setupComplete: true, sessions: ids.map((i) => session(i)), cardioSessions: [], ...extra });

function setup() {
  const rows = new Map<string, SessionLog>();
  let settings: Record<string, unknown> | null = null;
  let down = false;
  const transport: CloudTransport = {
    async upsertSessions(r) { if (down) throw new Error('coupé'); r.forEach((x) => rows.set(x.id, x.data as SessionLog)); },
    async upsertCardio() { if (down) throw new Error('coupé'); },
    async upsertSettings(r) { if (down) throw new Error('coupé'); settings = r.data as Record<string, unknown>; },
    async markDeleted(_k, ids) { ids.forEach((i) => rows.delete(i)); },
    async countRemote() { return { sessions: rows.size, cardio: 0 }; },
  };
  const store = createMemoryStateStore();
  const copies: AppData[] = [];
  const readLive = vi.fn(async (): Promise<AppData | null> => (settings ? ({ ...(settings as unknown as AppData), sessions: [...rows.values()].reverse(), cardioSessions: [] }) : null));
  const deps = (local: AppData, over: Partial<PullDeps> = {}): PullDeps => ({
    local, store, readLive, sync: (d) => runSync(d, { transport, store }), keepCopy: (d) => { copies.push(d); return true; }, ...over,
  });
  const push = (d: AppData) => runSync(d, { transport, store });
  return { rows, store, deps, push, copies, readLive, setDown: (v: boolean) => { down = v; } };
}

describe('à l’ouverture, le compte met le téléphone à jour', () => {
  it('rien de nouveau : on ne touche à rien (même si le compte rend les séances dans un autre ordre)', async () => {
    const { push, deps } = setup();
    const d = phone([1, 2, 3]);
    await push(d);
    expect(await pullFromAccount(deps(d))).toEqual({ kind: 'skipped', reason: 'identical' });
  });

  it('le compte a une séance de plus et une séance corrigée : le téléphone les reçoit, sans rien renvoyer ensuite', async () => {
    const { push, deps, rows, store, copies } = setup();
    const d = phone([1, 2]);
    await push(d);
    rows.set('s1', session(1, { notes: 'corrigée ailleurs' }));
    rows.set('s3', session(3));
    const r = await pullFromAccount(deps(d));
    if (r.kind !== 'update') throw new Error('mise à jour attendue');
    expect(r.data.sessions.map((s) => s.id)).toEqual(['s1', 's2', 's3']);
    expect(r.data.sessions[0].notes).toBe('corrigée ailleurs');
    expect(r.commit()).toBe(true);
    expect(copies).toEqual([d]);
    const after = await runSync(r.data, { transport: { upsertSessions: vi.fn(), upsertCardio: vi.fn(), upsertSettings: vi.fn(), markDeleted: vi.fn(), countRemote: async () => ({ sessions: 3, cardio: 0 }) }, store });
    expect(after.sent).toEqual({ sessions: 0, cardio: 0, settings: false });
    expect(after.deleted).toEqual({ sessions: 0, cardio: 0 });
  });

  it('une séance non envoyée part AVANT la lecture et n’est jamais perdue', async () => {
    const { push, deps, rows } = setup();
    await push(phone([1]));
    const local = phone([1, 2]);
    const r = await pullFromAccount(deps(local));
    expect(rows.has('s2')).toBe(true);
    expect(r).toEqual({ kind: 'skipped', reason: 'identical' });
  });

  it('séance non envoyée et réseau coupé : le compte n’est même pas lu', async () => {
    const { push, deps, readLive, setDown } = setup();
    await push(phone([1]));
    setDown(true);
    expect(await pullFromAccount(deps(phone([1, 2])))).toEqual({ kind: 'skipped', reason: 'unsent' });
    expect(readLive).not.toHaveBeenCalled();
  });

  it('lecture impossible ou compte vide : rien', async () => {
    const { push, deps } = setup();
    const d = phone([1]);
    await push(d);
    expect(await pullFromAccount(deps(d, { readLive: async () => { throw new Error('x'); } }))).toEqual({ kind: 'skipped', reason: 'read-failed' });
    expect(await pullFromAccount(deps(d, { readLive: async () => null }))).toEqual({ kind: 'skipped', reason: 'cloud-empty' });
    expect(await pullFromAccount(deps(d, { readLive: async () => phone([]) }))).toEqual({ kind: 'skipped', reason: 'cloud-empty' });
  });

  it('le compte a beaucoup moins de séances que le téléphone : refusé', async () => {
    const { push, deps } = setup();
    const d = phone([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    await push(d);
    expect(await pullFromAccount(deps(d, { readLive: async () => phone([1]) }))).toEqual({ kind: 'skipped', reason: 'would-lose' });
  });

  it('le compte sans aucun programme ne vide jamais les programmes du téléphone', async () => {
    const { push, deps } = setup();
    const d = phone([1], { workoutTypes: [{ id: 'wt1', name: 'Push', exercises: [] }] as unknown as AppData['workoutTypes'] });
    await push(d);
    expect(await pullFromAccount(deps(d, { readLive: async () => phone([1, 2], { workoutTypes: [] }) }))).toEqual({ kind: 'skipped', reason: 'would-lose' });
  });

  it('garde-fou d’envoi (séances disparues du téléphone) : on ne tranche pas à sa place', async () => {
    const { push, deps, readLive } = setup();
    await push(phone([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
    expect(await pullFromAccount(deps(phone([1])))).toEqual({ kind: 'skipped', reason: 'unsent' });
    expect(readLive).not.toHaveBeenCalled();
  });

  it('copie de sécurité impossible : la mise à jour est refusée', async () => {
    const { push, deps, rows } = setup();
    const d = phone([1]);
    await push(d);
    rows.set('s2', session(2));
    const r = await pullFromAccount(deps(d, { keepCopy: () => false }));
    expect(r.kind === 'update' && r.commit()).toBe(false);
  });

  it('lignes sans identifiant dans le compte : ignorées', async () => {
    const { push, deps } = setup();
    const d = phone([1]);
    await push(d);
    const junk = { ...phone([1]), sessions: [session(1), { i: 1 } as unknown as SessionLog] };
    expect(await pullFromAccount(deps(d, { readLive: async () => junk }))).toEqual({ kind: 'skipped', reason: 'identical' });
  });

  it('deux séances avec le même identifiant sur le téléphone : jamais de remplacement', async () => {
    const { push, deps } = setup();
    const d = phone([1], { sessions: [session(1), session(1, { notes: 'autre' })] });
    await push(d);
    expect(await pullFromAccount(deps(d))).toEqual({ kind: 'skipped', reason: 'would-lose' });
  });

  it('la séance en cours et le rappel de pesée restent ceux du téléphone', () => {
    const local = phone([1], { draftSession: { x: 1 } as unknown as AppData['draftSession'], bodyweightReminderSnoozedUntil: '2026-12-30' });
    const merged = mergeFromCloud(local, phone([1, 2]));
    expect(merged.draftSession).toEqual({ x: 1 });
    expect(merged.bodyweightReminderSnoozedUntil).toBe('2026-12-30');
    expect(merged.sessions).toHaveLength(2);
  });
});
