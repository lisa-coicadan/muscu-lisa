import { describe, it, expect } from 'vitest';
import { historyWeight, lastPerformance, propagateEdit, reweightExercise, setToCopy, withWarmups } from './prefill';
import { getDropSetConfig } from './dropset';
import { SessionLog, SetLog } from './types';

const set = (weight: number, more: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: 'a', exerciseName: 'A', setNumber: 1, reps: 10, weight, completed: false, ...more });

describe('setToCopy', () => {
  it('ignore les drop sets et les échauffements', () => {
    expect(setToCopy([set(20, { isWarmup: true }), set(50), set(42.5, { dropSetStage: 1 })])?.weight).toBe(50);
  });
  it('à défaut de série de travail, prend la dernière ligne', () => {
    expect(setToCopy([set(20, { isWarmup: true })])?.weight).toBe(20);
  });
});

const rule = { config: getDropSetConfig(undefined) };
const weights = (sets: SetLog[]) => sets.map(s => s.weight);
const session = (date: string, sets: SetLog[], type = 't'): SessionLog =>
  ({ id: date, date, workoutTypeId: type, workoutTypeName: type, startTime: 0, sets });
const done = (weight: number, more: Partial<SetLog> = {}) => set(weight, { completed: true, ...more });

describe('lastPerformance', () => {
  it('signale une reprise de séance de deload (charges déjà allégées), pas une séance ordinaire', () => {
    expect(lastPerformance([{ ...session('2026-01-01', [done(18)]), isDeload: true }], 't', 'A')?.deload).toBe(true);
    expect(lastPerformance([session('2026-01-01', [done(18)])], 't', 'A')?.deload).toBeUndefined();
  });
  it('rend la charge de chaque série, même ratée ou non validée, et le signale', () => {
    const history = lastPerformance([session('2026-01-01', [done(50), done(60, { failed: true, reps: 6 }), set(70)])], 't', 'A');
    expect([0, 1, 2, 3].map(i => historyWeight(history, i))).toEqual([50, 60, 70, 70]);
    expect(history?.notes).toEqual([undefined, 'ratée (6 reps)', 'non validée']);
  });
  it('compte comme ratée une série validée avec moins de reps que prévu', () => {
    const made = { ...session('2026-01-01', [done(50, { reps: 8 }), done(50, { reps: 6 })]), plan: [{ exerciseId: 'a', name: 'A', reps: [8, 8] }] };
    expect(lastPerformance([made], 't', 'A')?.notes).toEqual([undefined, 'ratée (6 reps sur 8)']);
  });
  it('ignore les charges d’un deload, sauf s’il n’y a qu’elles', () => {
    const light = { ...session('2026-01-08', [done(40)]), isDeload: true };
    expect(lastPerformance([session('2026-01-01', [done(60)]), light], 't', 'A')?.weights).toEqual([60]);
    expect(lastPerformance([light], 't', 'A')?.weights).toEqual([40]);
  });
  it('préfère le même type de séance et reprend baisse et échauffements', () => {
    const history = lastPerformance([
      session('2026-01-01', [done(20, { isWarmup: true }), done(100), done(70, { dropSetStage: 1 })]),
      session('2026-01-05', [done(40)], 'autre'),
    ], 't', 'A');
    expect(history).toEqual({ date: '2026-01-01', notes: [undefined], weights: [100], dropRatios: [0.3], warmups: [{ weight: 20, reps: 10 }] });
  });
  it('ne rend rien sans série réussie', () => {
    expect(lastPerformance([session('2026-01-01', [set(80)])], 't', 'A')).toBeUndefined();
  });
});

describe('propagateEdit', () => {
  it('donne la même charge aux suivantes qui avaient la même, et recalcule leurs drops', () => {
    const sets = [set(50), set(65), set(52.5, { dropSetStage: 1 }), set(60), set(70)];
    expect(weights(propagateEdit(sets, 1, 'weight', 60, rule))).toEqual([50, 65, 52.5, 65, 70]);
  });
  it('laisse une pyramide intacte', () => {
    expect(weights(propagateEdit([set(65), set(70), set(80)], 0, 'weight', 60, rule))).toEqual([65, 70, 80]);
  });
  it('laisse les séries validées ou personnalisées, et fonctionne pour les reps', () => {
    const sets = [set(0, { reps: 8 }), set(0, { completed: true }), set(0, { manualReps: true }), set(0)];
    expect(propagateEdit(sets, 0, 'reps', 10, rule).map(s => s.reps)).toEqual([8, 10, 10, 8]);
  });
});

describe('reweightExercise et withWarmups', () => {
  it('applique les charges, recalcule les drops et épargne les séries validées', () => {
    const sets = [done(80), set(0), set(0, { dropSetStage: 1 }), set(30, { exerciseId: 'b' })];
    expect(weights(reweightExercise(sets, 'a', () => 40, { rule, barbell: false }))).toEqual([80, 40, 32, 30]);
  });
  it('commence à la barre vide, sauf sans charge connue', () => {
    const sets = [set(30, { isWarmup: true }), set(80)];
    expect(weights(reweightExercise(sets, 'a', () => 60, { rule, barbell: true }))).toEqual([20, 60]);
    expect(weights(reweightExercise(sets, 'a', () => 0, { rule, barbell: true }))).toEqual([0, 0]);
  });
  it('remplace les échauffements par ceux de la dernière fois', () => {
    expect(weights(withWarmups([set(30, { isWarmup: true }), set(80)], 'a', [{ weight: 25, reps: 8 }, { weight: 50, reps: 3 }]))).toEqual([25, 50, 80]);
  });
});

describe('échauffements non cochés', () => {
  it('reviennent quand même la fois suivante, sauf les lignes vides', () => {
    const row = (weight: number, completed: boolean, isWarmup = false) =>
      ({ exerciseId: 'a', exerciseName: 'Squat', setNumber: 1, reps: 5, weight, completed, isWarmup });
    const session = { id: 's', date: '2026-09-01', workoutTypeId: 't', workoutTypeName: 'T', startTime: 1,
      sets: [row(20, true, true), row(40, false, true), row(0, false, true), row(60, true)] };
    expect(lastPerformance([session], 't', 'Squat')?.warmups.map(w => w.weight)).toEqual([20, 40]);
  });
});
