// Vérifie que les jeux de données de donnees-test/ se chargent dans l'app et provoquent bien
// les situations que docs/archives/SUIVI-TESTS.md demande de contrôler.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fichiersDeTest, jeuAncienFormat, jeuCardioFinDeSeance, jeuCasLimites, jeuComplet, jeuDebut, jeuSeanceEnCours, jeuStatistiques } from '../../donnees-test/jeux';
import { parseBackupFile } from './backupFile';
import { loadData, saveData, clearStoredData } from './storage';
import { getActiveDeload, shouldShowDeloadRecommendation } from './deload';
import { countRecentPain } from './feeling';
import { shouldShowBodyweightReminder } from './bodyweightReminder';
import { getWeekSets } from './531';
import { getFranceRecord, getLevel, StandardMovement } from './strengthStandards';
import { computeBodyweightAdjustedE1RM, resolveBodyWeightAtDate } from './tonnage';
import { resolveSetVariant, splitEquipmentVariant } from './exerciseNormalize';
import { AppData } from './types';
import * as stats from './statsPage';

const stats08 = () => jeuStatistiques(NOW).sessions;
const NOW = new Date('2026-11-30T12:00:00Z');
const fichier = (contenu: string) => ({ text: async () => contenu }) as unknown as File;

// Meilleur 1RM estimé de la variante barre / poids de corps, comme le panneau « niveau ».
function record(data: AppData, mouvement: StandardMovement): number {
  return Math.max(...data.sessions.flatMap(s => s.sets
    .filter(set => {
      const v = resolveSetVariant(set);
      return set.completed && !set.isWarmup && !v.unilateral
        && (v.equipmentLabel === null || v.equipmentLabel === 'Barre')
        && splitEquipmentVariant(set.exerciseName).base === mouvement;
    })
    .map(set => computeBodyweightAdjustedE1RM(set, resolveBodyWeightAtDate(data.bodyWeightLogs, s.date)))));
}

describe('jeux de données de test', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  const importe = async (nom: string): Promise<AppData> => {
    clearStoredData();
    saveData(await parseBackupFile(fichier(fichiersDeTest(NOW)[nom])));
    return loadData();
  };

  it.each([
    '01-complet.json', '02-seance-en-cours-et-deload.json', '03-cas-limites.json',
    '04-ancien-format.json', '05-debut-sans-historique.json', '08-statistiques.json', '09-cardio-fin-de-seance.json',
  ])('%s s’importe sans perdre une seule séance', async nom => {
    const source = await parseBackupFile(fichier(fichiersDeTest(NOW)[nom]));
    const charge = await importe(nom);
    expect(charge.sessions.map(s => s.id)).toEqual(source.sessions.map(s => s.id));
    expect(charge.sessions.map(s => s.sets)).toEqual(source.sessions.map(s => s.sets));
    expect(charge.cardioSessions).toHaveLength(source.cardioSessions?.length ?? 0);
  });

  it('refuse les deux fichiers volontairement invalides avec le bon message', async () => {
    const f = fichiersDeTest(NOW);
    await expect(parseBackupFile(fichier(f['06-fichier-abime.json']))).rejects.toThrow('Ce fichier est illisible');
    await expect(parseBackupFile(fichier(f['07-mauvais-fichier.json']))).rejects.toThrow('n’est pas une sauvegarde de l’app');
  });

  it('les fichiers déposés dans donnees-test/ sont lisibles', async () => {
    const depose = import.meta.glob('../../donnees-test/0[1-5]*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(depose)).toHaveLength(5);
    for (const contenu of Object.values(depose)) await expect(parseBackupFile(fichier(contenu))).resolves.toBeTruthy();
  });

  it('09 : toutes les machines, des deux côtés des 20 min, et rien ne change pour la force', async () => {
    const data = await importe('09-cardio-fin-de-seance.json');
    const cardio = data.sessions.flatMap(x => x.cardio ?? []);
    expect(new Set(cardio.map(x => x.machine))).toEqual(new Set(['Tapis', 'Escaliers', 'Rameur', 'Vélo', 'Elliptique', 'Autre']));
    expect(cardio.some(x => x.durationMinutes < 20) && cardio.some(x => x.durationMinutes >= 20)).toBe(true);
    expect(data.sessions.some(x => (x.cardio?.length ?? 0) > 1)).toBe(true);
    expect(data.sessions.some(x => !x.cardio)).toBe(true);
    expect(data.workoutTypes.find(t => t.id === 't-squat')!.cardio).toHaveLength(1);
    expect(jeuCardioFinDeSeance(NOW).sessions.map(x => x.sets)).toEqual(stats08().map(x => x.sets));
  });

  it('chaque séance suit l’ordre chronologique et ne tombe jamais dans le futur', () => {
    [jeuComplet(NOW), jeuSeanceEnCours(NOW), jeuCasLimites(NOW), jeuDebut()].forEach(data => {
      const dates = data.sessions.map(s => s.date);
      expect(dates).toEqual([...dates].sort());
      expect(dates.every(d => d < '2026-11-30')).toBe(true);
      expect(new Set(data.sessions.map(s => s.id)).size).toBe(dates.length);
    });
  });

  it('01 : écran Séance — rappel de pesée, deload prévu la semaine suivante, test 1RM prévu, 5/3/1 en semaine 3', async () => {
    const data = await importe('01-complet.json');
    expect(shouldShowBodyweightReminder(data, NOW)).toBe(true);
    const deload = shouldShowDeloadRecommendation(data, NOW);
    // Fatigue dès la 6e semaine, mais la semaine 4 du 5/3/1 est la suivante : l'app l'attend.
    expect(deload.show).toBe(false);
    expect(deload.plan).toMatchObject({ week: 6, aligned: true, date: '2026-12-07' });
    expect(deload.plan.fatigue).toBe(true);
    expect(deload.plan.weakCount).toBe(3);
    expect(countRecentPain([...data.sessions, ...data.cardioSessions!], '2026-11-30')).toBe(3);
    expect(data.plannedSessions!.map(p => p.date)).toEqual(['2026-11-30', '2026-12-02', '2026-12-05', '2026-12-09']);
    expect(data.plannedSessions![0].testMaxMode).toBe(true);
    expect(getWeekSets(80, 3).map(s => s.weight)).toEqual([60, 67.5, 75]);
    const methodes = data.workoutTypes.flatMap(t => t.exercises).filter(e => e.method?.type === '531');
    expect(methodes.map(e => e.method?.type === '531' && e.method.currentWeek)).toEqual([3, 3, 3]);
  });

  it('01 : « Nouveau niveau ! » se déclenche en mettant 35 kg aux dips', () => {
    const data = jeuComplet(NOW);
    const bw = data.bodyWeightLogs.at(-1)!.weight;
    const avant = record(data, 'Dips lestés');
    const apres = computeBodyweightAdjustedE1RM({ exerciseName: 'Dips lestés', weight: 35, reps: 6 }, bw);
    expect(getLevel('F', 'Dips lestés', avant, bw)).toBe('intermediaire');
    expect(getLevel('F', 'Dips lestés', apres, bw)).toBe('elite');
  });

  it('01 : une séance 5/3/1 en historique précède bien la semaine 3 du cycle 5', () => {
    const dernier = jeuComplet(NOW).sessions.filter(s => s.workoutTypeId === 't-squat').at(-1)!;
    const travail = dernier.sets.filter(s => s.exerciseId === 'e-squat' && !s.isWarmup);
    expect(travail.map(s => s.weight)).toEqual(getWeekSets(80, 2).map(s => s.weight));
  });

  it('02 : séance en cours reprenable et deload actif', async () => {
    const data = await importe('02-seance-en-cours-et-deload.json');
    expect(data.draftSession?.workoutTypeId).toBe('t-bench');
    expect(data.draftSession!.sets.filter(s => s.completed).length).toBeGreaterThan(0);
    expect(getActiveDeload(data, NOW)?.expiresAt).toBe('2026-12-05');
    expect(shouldShowDeloadRecommendation(data, NOW).show).toBe(false);
    expect(shouldShowBodyweightReminder(data, NOW)).toBe(false);
  });

  it('03 : catégorie -120 au squat, record dépassé aux dips', () => {
    const data = jeuCasLimites(NOW);
    expect(getFranceRecord('H', 112.5, 'Squat')?.categoryLabel).toBe('-120 kg');
    expect(record(data, 'Dips lestés')).toBeGreaterThan(getFranceRecord('H', 112.5, 'Dips lestés')!.recordKg);
  });

  it('04 : les anciennes données sont converties au rechargement', async () => {
    const data = await importe('04-ancien-format.json');
    expect(data.programs!.map(p => p.name)).toEqual(['Mon programme']);
    expect(data.workoutTypes[0].exercises[0]).toMatchObject({ name: '5/3/1 Squat', method: { trainingMax: 70, currentCycle: 2, currentWeek: 3 } });
    expect(data.sessions.map(s => s.difficulty)).toEqual([2, 4, 6, 8, 10, 6, 8, 10]);
    expect(data.sessions.every(s => s.programName === 'Mon programme')).toBe(true);
    expect(data.forceExerciseSelectionAcknowledged).toBe(false);
    expect(data.plannedSessions).toEqual([]);
    expect(jeuAncienFormat(NOW)).not.toHaveProperty('rpeScaleV2');
  });

  it('08 : chaque case de la page Statistiques a de quoi s’afficher', async () => {
    const data = await importe('08-statistiques.json');
    const today = '2026-11-30';

    expect(stats.weekCounts(data, today)).toEqual({ strength: 1, cardio: 1 });
    expect(stats.newRecords30d(data, today)).toBeGreaterThan(0);

    const prevu = stats.plannedRows(data.sessions, 'month', today);
    expect(prevu.rows.length).toBeGreaterThanOrEqual(4);
    expect(prevu.replaced).toBeGreaterThan(0);
    expect(prevu.skipped).toBeGreaterThan(0);
    expect(prevu.rows.some(r => r.comparison.setsDone === r.comparison.setsPlanned)).toBe(true);
    expect(prevu.rows.some(r => r.comparison.setsDone < r.comparison.setsPlanned)).toBe(true);
    // Les plus anciennes n'ont rien gardé : « données pour X séances sur Y ».
    expect(stats.plannedRows(data.sessions, 'all', today).total).toBeGreaterThan(prevu.total);

    const points = stats.volumeSegments(data).flatMap(s => s.points);
    expect(points.some(p => p.isDeload)).toBe(true);
    expect(points.some(p => p.isTest)).toBe(true);

    const cardio = stats.cardioStats(data.cardioSessions!, null, 'all', today);
    expect(cardio.paceType).toBe('Course à pied');
    expect(cardio.withDistance.length).toBeLessThan(cardio.list.length);
    expect(new Set(cardio.list.map(c => c.activityType)).size).toBe(5);

    expect(stats.programSplit(data, 'month', today).balance).not.toBeNull();
    expect(stats.averageLevel(data.forceExercises!.map(m => stats.movementLevel(data, m)))).not.toBeNull();
    expect(data.trueOneRepMaxes!.length).toBeGreaterThan(0);
  });
});
