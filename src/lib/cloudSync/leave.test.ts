import { describe, it, expect, vi } from 'vitest';
import type { AppData, SessionLog } from '../types';
import { DEFAULT_APP_DATA } from '../types';
import { checkAllSent } from './leave';
import type { SyncResult } from './engine';

const session = (n: number, extra: Partial<SessionLog> = {}): SessionLog => ({ id: `s${n}`, date: '2026-11-01', workoutTypeId: 't', workoutTypeName: 'Push', sets: [], startTime: n, ...extra });
const local: AppData = { ...DEFAULT_APP_DATA, setupComplete: true, sessions: [session(1), session(2)], cardioSessions: [] };
const copy = (d: AppData): AppData => JSON.parse(JSON.stringify(d));
const result = (status: SyncResult['status']) => async () => ({ status } as SyncResult);

describe('avant d’effacer le téléphone', () => {
  it('tout est relu identique dans le compte (avec des séances en plus côté compte) : autorisé', async () => {
    const cloud = copy(local); cloud.sessions.push(session(3));
    expect(await checkAllSent({ local, sync: result('ok'), readLive: async () => cloud })).toEqual({ ok: true });
  });
  it.each([
    ['envoi en échec', result('error'), async () => copy(local)],
    ['garde-fou', result('blocked-guard'), async () => copy(local)],
    ['lecture impossible', result('ok'), async () => { throw new Error('x'); }],
    ['compte vide', result('ok'), async () => null],
    ['une séance manque', result('ok'), async () => ({ ...copy(local), sessions: [session(1)] })],
    ['une séance diffère', result('ok'), async () => ({ ...copy(local), sessions: [session(1), session(2, { notes: 'vieux' })] })],
    ['un réglage diffère', result('ok'), async () => ({ ...copy(local), bodyWeightLogs: [{ date: '2026-01-01', weight: 1 }] })],
  ])('%s : refusé', async (_n, sync, readLive) => {
    const r = await checkAllSent({ local, sync, readLive: readLive as () => Promise<AppData | null> });
    expect(r.ok).toBe(false);
  });
  it('séance en cours : refusé sans rien envoyer', async () => {
    const sync = vi.fn();
    const r = await checkAllSent({ local: { ...local, draftSession: {} as AppData['draftSession'] }, sync, readLive: async () => local });
    expect(r).toEqual({ ok: false, message: expect.stringContaining('séance est en cours') });
    expect(sync).not.toHaveBeenCalled();
  });
  it('séances en double sur le téléphone : refusé', async () => {
    const d = { ...local, sessions: [session(1), session(1, { notes: 'b' })] };
    expect((await checkAllSent({ local: d, sync: result('ok'), readLive: async () => d })).ok).toBe(false);
  });
});
