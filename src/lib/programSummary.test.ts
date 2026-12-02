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

  describe('cycles du 5/3/1', () => {
    const [program] = summarizePrograms(types, 'Développé couché');
    const cycles = program.cycles!;

    it('montre les cycles passés, le cycle en cours et les trois suivants', () => {
      expect(cycles.map(c => `${c.number}:${c.status}`)).toEqual(['1:past', '2:past', '3:past', '4:past', '5:current', '6:future', '7:future', '8:future']);
    });

    it('recalcule le Training Max de chaque cycle avec l\'incrément', () => {
      expect(cycles.map(c => c.trainingMax)).toEqual(['90 kg', '92.5 kg', '95 kg', '97.5 kg', '100 kg', '102.5 kg', '105 kg', '107.5 kg']);
    });

    it('calcule les charges d\'un autre cycle depuis son propre Training Max', () => {
      // TM 97,5 : 65/75/85 % = 63,4 / 73,1 / 82,9, arrondis au pas de 2,5 kg.
      expect(cycles[3].rows[0].blocks!.map(b => b.load)).toEqual(['62.5 kg', '72.5 kg', '82.5 kg']);
      expect(cycles[5].rows[0].blocks![0].reps).toBe('5');
    });

    it('ne marque la semaine en cours que dans le cycle en cours', () => {
      expect(cycles.filter(c => c.rows.some(r => r.current)).map(c => c.number)).toEqual([5]);
      expect(cycles[4].rows.filter(r => r.current).map(r => r.label)).toEqual(['Semaine 2']);
    });

    it('saute un cycle passé dont le Training Max tomberait à zéro ou moins', () => {
      const low: Exercise = { ...bench, method: { type: '531', trainingMax: 5, currentCycle: 4, currentWeek: 1, increment: 2.5 } };
      const [p] = summarizePrograms([type('push', 'Push', low)], 'Développé couché');
      expect(p.cycles!.map(c => c.number)).toEqual([3, 4, 5, 6, 7]);
    });

    it('n\'existe pas pour Cluster et EMOM', () => {
      const ex: Exercise = { id: 'c', name: 'Squat', sets: 4, reps: 2, method: { type: 'cluster', trainingMax: 100 } };
      expect(summarizePrograms([type('legs', 'Jambes', ex)], 'Squat')[0].cycles).toBeUndefined();
    });
  });
});
