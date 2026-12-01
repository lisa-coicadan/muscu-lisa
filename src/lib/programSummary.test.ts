import { describe, it, expect } from 'vitest';
import { summarizePrograms } from './programSummary';
import { Exercise, WorkoutType } from './types';

const type = (id: string, name: string, ...exercises: Exercise[]): WorkoutType => ({ id, name, color: '0 0% 0%', exercises });
const bench: Exercise = {
  id: 'b', name: 'Développé couché', sets: 3, reps: 5,
  method: { type: '531', trainingMax: 100, currentCycle: 5, currentWeek: 2 },
};
const types = [type('push', 'Push', bench)];
const current = (programs: ReturnType<typeof summarizePrograms>) => programs[0].rows.filter(r => r.current).map(r => r.label);

describe('détail du programme dans l’historique', () => {
  it('montre les quatre semaines du 5/3/1 et situe la semaine en cours', () => {
    const [program] = summarizePrograms(types, 'Développé couché');
    expect(program.title).toBe('5/3/1 · Cycle 5 · Semaine 2');
    expect(program.trainingMax).toBe('100 kg');
    expect(program.facts).toEqual(['+2.5 kg à chaque nouveau cycle']);
    expect(program.rows.map(r => r.label)).toEqual(['Semaine 1', 'Semaine 2', 'Semaine 3', 'Deload']);
    expect(program.rows.map(r => r.blocks!.length)).toEqual([3, 3, 3, 3]);
    expect(program.rows[0].blocks).toEqual([
      { load: '65 kg', reps: '5', percent: '65 %' },
      { load: '75 kg', reps: '5', percent: '75 %' },
      { load: '85 kg', reps: '5+', percent: '85 %' },
    ]);
    expect(program.rows[2].blocks!.map(b => `${b.load} × ${b.reps}`)).toEqual(['75 kg × 5', '85 kg × 3', '95 kg × 1+']);
    expect(current([program])).toEqual(['Semaine 2']);
  });

  it('suit la semaine choisie en séance', () => {
    expect(current(summarizePrograms(types, 'Développé couché', { weekByExerciseId: { b: 3 } }))).toEqual(['Semaine 3']);
  });

  it('annonce le deload en attente sur cette séance', () => {
    const programs = summarizePrograms(types, 'Développé couché', { deloadTypeIds: ['push'] });
    expect(programs[0].title).toBe('5/3/1 · Cycle 5 · Deload');
    expect(current(programs)).toEqual(['Deload']);
  });

  it('détaille un Cluster : mini-séries, charges et repos', () => {
    const ex: Exercise = { id: 'c', name: 'Squat', sets: 4, reps: 2, method: { type: 'cluster', trainingMax: 100 } };
    const [program] = summarizePrograms([type('legs', 'Jambes', ex)], 'Squat');
    expect(program.title).toBe('Cluster · 4 séries de 3 mini-séries');
    expect(program.trainingMax).toBe('100 kg');
    expect(program.facts).toEqual(['Repos : 20 s entre mini-séries, 3 min entre séries']);
    expect(program.rows[0]).toEqual({ label: 'Mini-série 1', values: ['90 kg × 2', '90 % du TM'] });
  });

  it('détaille un EMOM : durée, reps et charge', () => {
    const ex: Exercise = { id: 'e', name: 'Squat', sets: 1, reps: 2, method: { type: 'emom', trainingMax: 100, durationMinutes: 12, repsPerMinute: 3, percentage: 0.6 } };
    const [program] = summarizePrograms([type('legs', 'Jambes', ex)], 'Squat');
    expect(program.title).toBe('EMOM · 12 min');
    expect(program.rows).toEqual([{ label: 'Chaque min', values: ['60 kg × 3', '60 % du TM'] }]);
  });

  it('ne montre rien pour un autre mouvement ou un exercice sans programme', () => {
    expect(summarizePrograms(types, 'Squat')).toEqual([]);
    expect(summarizePrograms([type('push', 'Push', { ...bench, method: undefined })], 'Développé couché')).toEqual([]);
  });
});
