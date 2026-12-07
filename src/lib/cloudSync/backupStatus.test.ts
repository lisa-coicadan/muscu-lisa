import { describe, it, expect } from 'vitest';
import { backupStatusFrom } from './backupStatus';
import { computePlan } from './plan';
import { emptySyncState } from './syncState';
import { DEFAULT_APP_DATA, type AppData } from '../types';

const data = (ids: string[]): AppData => ({ ...DEFAULT_APP_DATA, sessions: ids.map((id) => ({ id, date: '2026-01-01' })) as unknown as AppData['sessions'], cardioSessions: [] });
const sent = (d: AppData) => {
  const p = computePlan(d, emptySyncState(), '');
  const s = emptySyncState();
  p.sessionUpserts.forEach((r) => { s.sessions[r.id] = r.fingerprint; });
  s.settings = JSON.stringify(null);
  return s;
};

describe('état de sauvegarde', () => {
  it('rien n’a jamais été envoyé : pas à jour', () => {
    expect(backupStatusFrom(data(['a']), emptySyncState())).toEqual({ upToDate: false, pendingSessions: 1 });
  });
  it('une séance ajoutée ou supprimée depuis le dernier envoi est comptée', () => {
    expect(backupStatusFrom(data(['a', 'b']), sent(data(['a']))).pendingSessions).toBe(1);
    expect(backupStatusFrom(data(['a']), sent(data(['a', 'b']))).pendingSessions).toBe(1);
  });
  it('à jour seulement quand séances ET réglages sont partis', async () => {
    const { fingerprint } = await import('./fingerprint');
    const { settingsData } = await import('./plan');
    const d = data(['a']);
    const state = sent(d);
    expect(backupStatusFrom(d, state).upToDate).toBe(false);
    state.settings = fingerprint(settingsData(d));
    expect(backupStatusFrom(d, state)).toEqual({ upToDate: true, pendingSessions: 0 });
  });
});
