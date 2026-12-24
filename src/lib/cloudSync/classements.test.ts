import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type SessionLog } from '../types';
import { keepChoices } from '../keepChoices';
import { unknownExercises } from '../muscles';
import { restoreFromBackup, saveData, loadData } from '../storage';
import { runSync } from './engine';
import { mergeSettings, settingsBaseOf } from './settingsMerge';
import { pullFromAccount } from './startupPull';
import { createMemoryStateStore } from './syncState';
import type { CloudTransport } from './types';

// Lisa devait reclasser les mêmes exercices (Stats > Volume) : le classement disparaissait du compte, puis du téléphone.
const DOS = { p: ['Dos'], s: ['Biceps'] };
const AUCUN = { p: [], s: [] };
const FESSIERS = { p: ['Fessiers'], s: [] };
const serie = (exerciseName: string) => ({ exerciseName, weight: 40, reps: 10, completed: true }) as unknown as SessionLog['sets'][number];
const base: AppData = {
  ...DEFAULT_APP_DATA, setupComplete: true,
  workoutTypes: [{ id: 'pull', name: 'Pull', color: '1 1% 1%', exercises: [] }],
  sessions: [{ id: 's1', date: '2026-12-01', workoutTypeId: 'pull', workoutTypeName: 'Pull', startTime: 1, sets: [serie('machine tirage'), serie('Match')] }],
};
const classe = (muscleChoices: AppData['muscleChoices'], d = base): AppData => ({ ...d, muscleChoices });

function compte() {
  let settings: Record<string, unknown> | null = null;
  let envois = 0;
  const transport: CloudTransport = {
    async upsertSessions() {}, async upsertCardio() {}, async markDeleted() {},
    async upsertSettings(r) { envois += 1; settings = JSON.parse(JSON.stringify(r.data)); },
    async readSettings() { return settings; },
    async countRemote() { return { sessions: 1, cardio: 0 }; },
  };
  const appareil = () => {
    const store = createMemoryStateStore();
    const sync = (d: AppData) => runSync(d, { transport, store });
    const ouvrir = async (local: AppData): Promise<AppData> => {
      const r = await pullFromAccount({ local, store, sync, keepCopy: () => true, readLive: async () => ({ ...(settings as unknown as AppData), sessions: base.sessions, cardioSessions: [] }) });
      if (r.kind !== 'update') return local;
      r.commit();
      return r.data;
    };
    return { sync, ouvrir };
  };
  return {
    appareil, reglages: () => settings, envois: () => envois, enLigne: () => (settings as unknown as AppData).muscleChoices,
    /** Une ancienne version de l'app remplace tous les réglages d'un bloc, sans les classements. */
    ancienneVersion: (d: AppData) => { const { sessions: _s, cardioSessions: _c, ...rest } = d; settings = JSON.parse(JSON.stringify(rest)); },
  };
}

describe('classement des exercices : jamais perdu', () => {
  beforeEach(() => localStorage.clear());

  it('effacé du compte par un autre appareil : le téléphone le garde et le remet dans le compte', async () => {
    const c = compte(); const a = c.appareil();
    const surA = classe({ 'machine tirage': DOS, match: AUCUN });
    await a.sync(surA);
    c.ancienneVersion({ ...base, weeklyGoal: 5 });
    const apres = await a.ouvrir(surA);
    expect(apres.weeklyGoal).toBe(5);
    expect(unknownExercises(apres)).toEqual([]);
    await a.sync(apres);
    expect(c.enLigne()).toEqual(surA.muscleChoices);
    // Remis une fois pour toutes : rouvrir n'envoie plus rien et ne change plus rien.
    const envois = c.envois();
    expect(await a.ouvrir(apres)).toBe(apres);
    expect(await a.ouvrir(apres)).toBe(apres);
    expect(c.envois()).toBe(envois);
  });

  it('une pesée ajoutée juste après l’ouverture part avec les classements remis', async () => {
    const c = compte(); const a = c.appareil();
    const surA = classe({ match: AUCUN });
    await a.sync(surA);
    c.ancienneVersion({ ...base, weeklyGoal: 5 });
    const apres = await a.ouvrir(surA);
    await a.sync({ ...apres, bodyWeightLogs: [{ date: '2026-12-24', weight: 60 }] });
    expect(c.reglages()).toMatchObject({ weeklyGoal: 5, muscleChoices: surA.muscleChoices, bodyWeightLogs: [{ date: '2026-12-24', weight: 60 }] });
  });

  it('effacé du compte sans autre changement : remis dans le compte à l’ouverture suivante', async () => {
    const c = compte(); const a = c.appareil();
    const surA = classe({ match: AUCUN });
    await a.sync(surA);
    c.ancienneVersion(base);
    expect(await a.ouvrir(surA)).toEqual(surA);
    expect(await a.ouvrir(surA)).toEqual(surA);
    expect(c.enLigne()).toEqual(surA.muscleChoices);
  });

  it('un exercice classé sur chaque appareil : les deux restent', async () => {
    const c = compte(); const a = c.appareil(), b = c.appareil();
    await a.sync(base); await b.sync(base);
    await a.sync(classe({ 'machine tirage': DOS }));
    await b.sync(classe({ match: AUCUN }));
    expect(c.enLigne()).toEqual({ 'machine tirage': DOS, match: AUCUN });
    expect(await a.ouvrir(classe({ 'machine tirage': DOS }))).toMatchObject({ muscleChoices: { 'machine tirage': DOS, match: AUCUN } });
  });

  it('même exercice : le choix fait depuis le dernier envoi compte', () => {
    const avant = settingsBaseOf({ muscleChoices: { x: DOS, y: DOS } });
    expect(mergeSettings({ muscleChoices: { x: FESSIERS, y: DOS } }, { muscleChoices: { x: DOS, y: AUCUN } }, avant))
      .toEqual({ muscleChoices: { x: FESSIERS, y: AUCUN } });
  });

  it('repère laissé par la version précédente (sans détail par nom) : rien n’est perdu', () => {
    const { items: _, ...ancien } = settingsBaseOf({ muscleChoices: { x: DOS } }).muscleChoices;
    expect(mergeSettings({ muscleChoices: { x: DOS, y: AUCUN } }, { muscleChoices: { x: DOS, z: FESSIERS } }, { muscleChoices: ancien }))
      .toEqual({ muscleChoices: { x: DOS, y: AUCUN, z: FESSIERS } });
  });

  it('fichier ou copie de secours sans classement : ceux du téléphone restent', () => {
    expect(keepChoices(base, classe({ match: AUCUN })).muscleChoices).toEqual({ match: AUCUN });
    expect(keepChoices(classe({ match: DOS }), classe({ match: AUCUN })).muscleChoices).toEqual({ match: DOS });
    expect(keepChoices(base, base)).toBe(base);
    saveData(base);
    saveData(classe({ match: AUCUN }));
    restoreFromBackup();
    expect(loadData().muscleChoices).toEqual({ match: AUCUN });
  });
});

// Même défaut pour l'icône de profil : elle disparaissait parfois (Lisa, 24/12).
describe('icône de profil : jamais perdue', () => {
  const icone = (profileIcon: string, d = base): AppData => ({ ...d, profileIcon, profileColor: 'cyan' });

  it('effacée du compte par une ancienne version : le téléphone la garde et la remet dans le compte', async () => {
    const c = compte(); const a = c.appareil();
    await a.sync(icone('bot'));
    c.ancienneVersion({ ...base, weeklyGoal: 5 });
    const apres = await a.ouvrir(icone('bot'));
    expect(apres).toMatchObject({ weeklyGoal: 5, profileIcon: 'bot', profileColor: 'cyan' });
    await a.sync(apres);
    expect(c.reglages()).toMatchObject({ weeklyGoal: 5, profileIcon: 'bot', profileColor: 'cyan' });
  });

  it('effacée du compte pendant qu’un autre réglage part : elle y revient', async () => {
    const c = compte(); const a = c.appareil();
    await a.sync(icone('bot'));
    c.ancienneVersion(base);
    await a.sync({ ...icone('bot'), restDuration: 150 });
    expect(c.reglages()).toMatchObject({ profileIcon: 'bot', restDuration: 150 });
  });

  it('retour voulu à l’initiale, ou autre icône : suivi sur l’autre appareil', async () => {
    const c = compte(); const a = c.appareil(), b = c.appareil();
    await a.sync(icone('bot'));
    let surB = await b.ouvrir(base);
    expect(surB.profileIcon).toBe('bot');
    await a.sync(icone('bear'));
    surB = await b.ouvrir(surB);
    expect(surB.profileIcon).toBe('bear');
    await a.sync(icone(''));
    surB = await b.ouvrir(surB);
    expect(surB.profileIcon).toBe('');
  });

  it('fichier sans icône : celle du téléphone reste ; avec une icône : celle du fichier', () => {
    expect(keepChoices(base, icone('bot'))).toMatchObject({ profileIcon: 'bot', profileColor: 'cyan' });
    expect(keepChoices(icone('bear'), icone('bot')).profileIcon).toBe('bear');
  });
});
