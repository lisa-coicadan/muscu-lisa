import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type SessionLog } from '../types';
import { runSync } from './engine';
import { checkAllSent } from './leave';
import { mergeSettings, settingsBaseOf } from './settingsMerge';
import { pullFromAccount } from './startupPull';
import { belongsToAnotherAccount, createMemoryStateStore } from './syncState';
import type { CloudTransport } from './types';

const seance = (id: string): SessionLog => ({ id, date: '2026-12-01', workoutTypeId: 'push', workoutTypeName: 'Push', sets: [], startTime: 1 });
const seancePush = (name: string) => ({ id: 'push', name, color: '1 1% 1%', exercises: [] });
const base: AppData = {
  ...DEFAULT_APP_DATA, setupComplete: true, sessions: [seance('s1')], workoutTypes: [seancePush('Push')],
  bodyWeightLogs: [{ date: '2026-12-01', weight: 60 }], plannedSessions: [{ id: 'vieux', date: '2026-12-02', workoutTypeId: 'push' }],
};

function compte() {
  const rows = new Map<string, SessionLog>();
  let settings: Record<string, unknown> | null = null;
  const transport: CloudTransport = {
    async upsertSessions(r) { r.forEach((x) => rows.set(x.id, x.data as SessionLog)); },
    async upsertCardio() {},
    async upsertSettings(r) { settings = JSON.parse(JSON.stringify(r.data)); },
    async readSettings() { return settings; },
    async markDeleted(_k, ids) { ids.forEach((i) => rows.delete(i)); },
    async countRemote() { return { sessions: rows.size, cardio: 0 }; },
  };
  const appareil = () => {
    const store = createMemoryStateStore();
    const sync = (d: AppData) => runSync(d, { transport, store });
    const ouvrir = async (local: AppData): Promise<AppData> => {
      const r = await pullFromAccount({ local, store, sync, keepCopy: () => true, readLive: async () => ({ ...(settings as unknown as AppData), sessions: [...rows.values()], cardioSessions: [] }) });
      if (r.kind !== 'update') return local;
      r.commit();
      return r.data;
    };
    return { sync, ouvrir, store };
  };
  return { appareil, settings: () => settings as unknown as AppData };
}

describe('un compte sur deux appareils', () => {
  it('l’appareil en retard n’écrase ni la pesée, ni le programme, ni l’objectif changés sur l’autre', async () => {
    const c = compte();
    const a = c.appareil(), b = c.appareil();
    await a.sync(base);
    const surB = await b.ouvrir(base);
    await b.sync(surB);
    // A : pesée, programme renommé, nouvel objectif.
    await a.sync({ ...base, weeklyGoal: 5, workoutTypes: [seancePush('Push lourd')], bodyWeightLogs: [...base.bodyWeightLogs!, { date: '2026-12-20', weight: 61 }] });
    // B, en retard : sa séance prévue est périmée (réglage changé tout seul) et une autre durée de repos.
    const apres = await b.ouvrir({ ...surB, plannedSessions: [], restDuration: 120 });
    expect(apres).toMatchObject({ weeklyGoal: 5, restDuration: 120, plannedSessions: [] });
    expect(apres.workoutTypes[0].name).toBe('Push lourd');
    expect(apres.bodyWeightLogs).toEqual([{ date: '2026-12-01', weight: 60 }, { date: '2026-12-20', weight: 61 }]);
    expect(c.settings().weeklyGoal).toBe(5);
  });

  it('B reste ouvert et envoie deux fois : le changement de A tient toujours', async () => {
    const c = compte();
    const a = c.appareil(), b = c.appareil();
    await a.sync(base); await b.sync(base);
    await a.sync({ ...base, weeklyGoal: 5 });
    await b.sync({ ...base, restDuration: 120 });
    await b.sync({ ...base, restDuration: 150 });
    expect(c.settings()).toMatchObject({ weeklyGoal: 5, restDuration: 150 });
  });

  it.each(['à l’ouverture', 'au premier envoi'])('premier passage après la mise à jour de l’app (%s) : l’autre appareil n’est pas écrasé', async (quand) => {
    const c = compte();
    const a = c.appareil(), b = c.appareil();
    await a.sync(base); await b.sync(base);
    const { settingsBase: _, ...ancien } = a.store.load();
    a.store.save(ancien); // mémoire laissée par l'ancienne version
    if (quand === 'à l’ouverture') await a.ouvrir(base); else await a.sync(base);
    await b.sync({ ...base, weeklyGoal: 5, plannedSessions: [] });
    await a.sync({ ...base, restDuration: 150 });
    expect(c.settings()).toMatchObject({ weeklyGoal: 5, restDuration: 150, plannedSessions: [] });
  });

  it('deux pesées le même jour sur deux appareils : la dernière envoyée compte', () => {
    const p = (weight: number) => ({ date: '2026-12-22', weight });
    expect(mergeSettings({ bodyWeightLogs: [p(61)] }, { bodyWeightLogs: [p(60)] }, settingsBaseOf({ bodyWeightLogs: [] })))
      .toEqual({ bodyWeightLogs: [p(60), p(61)] });
  });

  it('se déconnecter reste possible après une réunion avec l’autre appareil', async () => {
    const c = compte();
    const a = c.appareil(), b = c.appareil();
    await a.sync(base); await b.sync(base);
    await a.sync({ ...base, weeklyGoal: 5 });
    const surB = { ...base, restDuration: 120 };
    const partir = () => checkAllSent({ local: surB, sync: b.sync, readLive: async () => ({ ...c.settings(), sessions: base.sessions, cardioSessions: [] }) });
    expect(await partir()).toEqual({ ok: true });
    expect(await partir()).toEqual({ ok: true });
  });

  it('une pesée ajoutée de chaque côté : les deux restent ; une suppression reste une suppression', () => {
    const avant = settingsBaseOf({ bodyWeightLogs: [{ date: 'a', weight: 1 }, { date: 'b', weight: 2 }] });
    expect(mergeSettings(
      { bodyWeightLogs: [{ date: 'b', weight: 2 }, { date: 'c', weight: 3 }] },
      { bodyWeightLogs: [{ date: 'a', weight: 1 }, { date: 'b', weight: 2 }, { date: 'd', weight: 4 }] }, avant,
    )).toEqual({ bodyWeightLogs: [{ date: 'b', weight: 2 }, { date: 'd', weight: 4 }, { date: 'c', weight: 3 }] });
  });

  it('téléphone passé d’une ancienne version (rien en mémoire) : rien n’est retiré du compte', () => {
    expect(mergeSettings({ workoutTypes: [{ id: 'x' }], weeklyGoal: 3 }, { workoutTypes: [{ id: 'y' }], gender: 'F', weeklyGoal: 4 }))
      .toEqual({ workoutTypes: [{ id: 'x' }, { id: 'y' }], weeklyGoal: 3, gender: 'F' });
  });
});

describe('téléphone avec les séances de quelqu’un d’autre', () => {
  beforeEach(() => localStorage.clear());
  const envoye = (id: string) => localStorage.setItem(`fitness-tracker-cloud-sync-${id}`, JSON.stringify({ version: 1, sessions: {}, cardio: {}, lastSuccessAt: '2026-12-01' }));
  it('un autre compte y a envoyé, pas celui-ci : reconnu', () => { envoye('lea'); expect(belongsToAnotherAccount('tom')).toBe(true); });
  it('mon propre compte, ou un téléphone neuf : rien à signaler', () => {
    expect(belongsToAnotherAccount('tom')).toBe(false);
    envoye('tom'); envoye('lea');
    expect(belongsToAnotherAccount('tom')).toBe(false);
  });
});
