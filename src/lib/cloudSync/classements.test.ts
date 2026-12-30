import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type SessionLog } from '../types';
import { goalForWeek } from '../goalHistory';
import { keepChoices, keepOnImport, NEVER_REMOVED, noteRemovals } from '../keepChoices';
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

// Lisa, 24/12 : « corrige tout ». Chaque réglage facultatif, effacé du compte par une ancienne version.
describe('autres réglages : jamais perdus', () => {
  const REGLAGES: Partial<AppData> = {
    gender: 'F', rpeLevel: 'all', forceRestDuration: 180, autoRest: false, timerCorner: 'top-left', profilePins: ['Total SBD'],
    weeklyGoalHistory: [{ from: '', goal: 5 }], experienceMode: 'simple', deload: { lastDeloadCompletedAt: '2026-12-01' },
    methodsBackup: { ex1: { type: '531', trainingMax: 80, currentCycle: 1, currentWeek: 2 } },
    profileIcon: 'bot', profileColor: 'cyan', muscleChoices: { match: AUCUN }, muscleGoals: { Dos: 'priority' }, hidePlanned: true,
  };
  it('la liste testée est celle des réglages protégés', () => {
    expect(Object.keys(REGLAGES).sort()).toEqual([...NEVER_REMOVED].sort());
  });

  it.each(Object.keys(REGLAGES))('%s : le téléphone le garde et le remet dans le compte, une seule fois', async (k) => {
    const c = compte(); const a = c.appareil();
    const surA = { ...base, ...REGLAGES };
    await a.sync(surA);
    const { [k as keyof AppData]: _perdu, ...reste } = surA;
    c.ancienneVersion({ ...reste, weeklyGoal: 5 } as AppData);
    const apres = await a.ouvrir(surA);
    expect(apres).toEqual({ ...surA, weeklyGoal: 5 });
    await a.sync(apres);
    expect(c.reglages()).toMatchObject({ ...REGLAGES, weeklyGoal: 5 });
    const envois = c.envois();
    expect(await a.ouvrir(apres)).toBe(apres);
    expect(c.envois()).toBe(envois);
  });

  it.each(Object.keys(REGLAGES))('%s : effacé du compte pendant qu’un autre réglage part, il y revient', async (k) => {
    const c = compte(); const a = c.appareil();
    const surA = { ...base, weeklyGoal: 5, ...REGLAGES };
    await a.sync(surA);
    const { [k as keyof AppData]: _perdu, ...reste } = surA;
    c.ancienneVersion(reste as AppData);
    await a.sync({ ...surA, restDuration: 150 });
    expect(c.reglages()).toMatchObject({ ...REGLAGES, restDuration: 150 });
  });

  it('un retrait voulu suit sur l’autre appareil (sexe, deload annulé, retour en Complet)', async () => {
    const c = compte(); const a = c.appareil(), b = c.appareil();
    const avant = { ...base, weeklyGoal: 5, ...REGLAGES };
    await a.sync(avant);
    const surB = await b.ouvrir({ ...base, weeklyGoal: 5 });
    expect(surB).toMatchObject(REGLAGES);
    await a.sync({ ...avant, gender: null, deload: {}, experienceMode: 'complete', methodsBackup: {} });
    expect(await b.ouvrir(surB)).toMatchObject({ gender: null, deload: {}, experienceMode: 'complete', methodsBackup: {} });
  });

  it('repassé en Complet depuis une ancienne version (méthodes effacées du compte) : elles ne reviennent pas', async () => {
    const c = compte(); const a = c.appareil();
    const surA = { ...base, ...REGLAGES };
    await a.sync(surA);
    const { methodsBackup: _, ...reste } = surA;
    c.ancienneVersion({ ...reste, experienceMode: 'complete' });
    const apres = await a.ouvrir(surA);
    expect(apres.experienceMode).toBe('complete');
    expect(apres.methodsBackup).toBeUndefined();
  });

  it('même chose si un autre réglage part avant l’ouverture', async () => {
    const c = compte(); const a = c.appareil();
    const surA = { ...base, ...REGLAGES };
    await a.sync(surA);
    const { methodsBackup: _, ...reste } = surA;
    c.ancienneVersion({ ...reste, experienceMode: 'complete' });
    await a.sync({ ...surA, restDuration: 150 });
    expect(c.reglages()).not.toHaveProperty('methodsBackup');
  });

  it('fichier plus ancien : choix personnels gardés ; mode, méthodes, objectifs passés et deload sont ceux du fichier', () => {
    const apres = keepOnImport(base, { ...base, ...REGLAGES });
    expect(apres).toMatchObject({ gender: 'F', rpeLevel: 'all', forceRestDuration: 180, autoRest: false, timerCorner: 'top-left', profilePins: ['Total SBD'] });
    expect(apres).toMatchObject({ experienceMode: 'complete', methodsBackup: {}, weeklyGoalHistory: [], deload: {} });
  });

  it('fichier importé sur un appareil : l’autre le suit, sans remettre l’ancien mode ni l’ancien deload', async () => {
    const c = compte(); const a = c.appareil(), b = c.appareil();
    const avant = { ...base, ...REGLAGES };
    await a.sync(avant);
    const surB = await b.ouvrir(base);
    await a.sync(keepOnImport({ ...base, weeklyGoal: 6 }, avant));
    const apres = await b.ouvrir(surB);
    expect(apres).toMatchObject({ weeklyGoal: 6, experienceMode: 'complete', methodsBackup: {}, weeklyGoalHistory: [], deload: {}, profileIcon: 'bot' });
    await b.sync(apres);
    expect(c.reglages()).toMatchObject({ experienceMode: 'complete', methodsBackup: {}, weeklyGoalHistory: [], deload: {} });
  });

  it('historique d’objectifs perdu avec un nouvel objectif : la semaine en cours suit le nouveau, les anciennes non', async () => {
    const c = compte(); const a = c.appareil();
    const surA: AppData = { ...base, weeklyGoal: 3, weeklyGoalHistory: [{ from: '', goal: 2 }, { from: '2026-01-05', goal: 3 }] };
    await a.sync(surA);
    c.ancienneVersion({ ...base, weeklyGoal: 5 });
    const apres = await a.ouvrir(surA);
    expect([goalForWeek(apres, '2099-01-05'), goalForWeek(apres, '2026-01-12'), goalForWeek(apres, '2025-12-29')]).toEqual([5, 3, 2]);
    // Même chose si un autre réglage part avant l’ouverture.
    const d = compte(); const b = d.appareil();
    await b.sync(surA);
    d.ancienneVersion({ ...base, weeklyGoal: 5 });
    await b.sync({ ...surA, restDuration: 150 });
    expect(goalForWeek(d.reglages() as unknown as AppData, '2099-01-05')).toBe(5);
  });
});

describe('épingles, chrono automatique et place du chrono : du téléphone vers le compte', () => {
  beforeEach(() => localStorage.clear());
  const anciens = () => {
    localStorage.setItem('friends-pins', '["Total SBD"]');
    localStorage.setItem('fitness-tracker-auto-rest', 'off');
    localStorage.setItem('fitness-tracker-timer-corner', 'top-left');
  };
  it('les choix déjà faits sur ce téléphone rejoignent les données puis le compte à l’ouverture', async () => {
    const c = compte(); const a = c.appareil();
    await a.sync(base); anciens();
    const apres = await a.ouvrir(base);
    expect(apres).toMatchObject({ profilePins: ['Total SBD'], autoRest: false, timerCorner: 'top-left' });
    await a.sync(apres);
    expect(c.reglages()).toMatchObject({ profilePins: ['Total SBD'], autoRest: false, timerCorner: 'top-left' });
    const envois = c.envois();
    expect(await a.ouvrir(apres)).toBe(apres);
    expect(c.envois()).toBe(envois);
  });
  it('une vieille valeur du téléphone ne passe jamais devant celle du compte', async () => {
    const c = compte(); const a = c.appareil(), b = c.appareil();
    await b.sync(base);
    await a.sync({ ...base, profilePins: ['Dernier record'], autoRest: true, timerCorner: 'bottom-left' });
    saveData(base); anciens();
    const surB = await b.ouvrir(loadData());
    const attendu = { profilePins: ['Dernier record'], autoRest: true, timerCorner: 'bottom-left' };
    expect(surB).toMatchObject(attendu);
    await b.sync(surB);
    expect(c.reglages()).toMatchObject(attendu);
  });
  it('rien de choisi, ou valeur illisible : rien n’est ajouté', async () => {
    const c = compte(); const a = c.appareil();
    await a.sync(base);
    localStorage.setItem('friends-pins', '{abîmé'); localStorage.setItem('fitness-tracker-timer-corner', 'milieu');
    expect(await a.ouvrir(base)).toBe(base);
  });
  it('téléphone neuf : tout revient du compte', async () => {
    const c = compte();
    await c.appareil().sync({ ...base, profilePins: ['Total SBD'], autoRest: false, timerCorner: 'top-left' });
    expect(await c.appareil().ouvrir(base)).toMatchObject({ profilePins: ['Total SBD'], autoRest: false, timerCorner: 'top-left' });
  });
});

it('deload annulé : noté comme annulé, le compte ne remet pas l’ancien état ; la remise à zéro n’est pas touchée', async () => {
  const c = compte(); const a = c.appareil();
  const reporte: AppData = { ...base, deload: { dismissedUntil: '2026-12-30' } };
  await a.sync(reporte);
  const annule = { ...reporte, ...noteRemovals({ deload: undefined }) };
  expect((await a.ouvrir(annule)).deload).toEqual({});
  expect(c.reglages()).toMatchObject({ deload: {} });
  expect(noteRemovals({ deload: undefined, sessions: [] }).deload).toBeUndefined();
});

describe('buts par muscle : réunis muscle par muscle', () => {
  it('deux téléphones changent deux muscles différents : les deux buts restent', () => {
    const avant = settingsBaseOf({ muscleGoals: { Dos: 'grow' } });
    expect(mergeSettings({ muscleGoals: { Dos: 'grow', Abdos: 'maintain' } }, { muscleGoals: { Dos: 'priority' } }, avant))
      .toEqual({ muscleGoals: { Dos: 'priority', Abdos: 'maintain' } });
  });
  it('sauvegarde plus ancienne : ses buts comptent, ceux qu’elle n’a pas restent', () => {
    expect(keepChoices({ ...base, muscleGoals: { Dos: 'maintain' } }, { muscleGoals: { Dos: 'priority', Abdos: 'grow' } }).muscleGoals)
      .toEqual({ Dos: 'maintain', Abdos: 'grow' });
  });
});
