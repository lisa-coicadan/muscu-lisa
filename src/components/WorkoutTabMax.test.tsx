import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise, SetLog, TrueOneRepMax } from '@/lib/types';

const start = (exercises: Exercise[], extra: Partial<AppData> = {}) => {
  const data: AppData = {
    ...DEFAULT_APP_DATA, forceExercises: [...FORCE_ELIGIBLE_MOVEMENTS],
    workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises }],
    bodyWeightLogs: [{ date: '2026-08-01', weight: 61.5 }],
    ...extra,
  };
  const onUpdateData = vi.fn();
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdateData} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
  return onUpdateData;
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const ex = (name: string, more: Partial<Exercise> = {}): Exercise => ({ id: name, name, sets: 1, reps: 5, ...more });
const vrai = (exerciseName: string, weight: number): TrueOneRepMax => ({ id: exerciseName, date: '2026-09-01', exerciseName, weight });

describe('Jour de test — charge cible proposée', () => {
  // Les champs suivent l'ordre des exercices cochés.
  const cibles = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[type=number]')).map(i => i.value);

  it('propose le poids ajouté, pas le total avec le poids du corps', () => {
    start([ex('Dips lestés'), ex('Tractions lestées'), ex('Squat')], {
      trueOneRepMaxes: [vrai('Dips lestés', 84.3), vrai('Tractions lestées', 72.7), vrai('Squat', 87.5)],
    });
    click('Jour de test — tester un 1RM');
    expect(cibles()).toEqual(['22.8', '11.2', '87.5']);
  });

  it('laisse le champ vide quand il n’y a rien de sûr à proposer', () => {
    // Exercice assisté sans historique : le 1RM lesté ne s'y applique pas.
    start([ex('Tractions assistées'), ex('Dips lestés', { equipment: 'machine' })], {
      trueOneRepMaxes: [vrai('Tractions lestées', 72.7), vrai('Dips lestés', 84.3)],
    });
    click('Jour de test — tester un 1RM');
    expect(cibles()).toEqual(['', '']);
  });

  it('ne propose pas le 1RM à la barre pour des haltères ou une Smith', () => {
    start([ex('Développé couché', { equipment: 'halteres' }), ex('Squat Smith'), ex('Soulevé de terre', { equipment: 'barre' })], {
      trueOneRepMaxes: [vrai('Développé couché', 90), vrai('Squat', 110), vrai('Soulevé de terre', 130)],
    });
    click('Jour de test — tester un 1RM');
    expect(cibles()).toEqual(['', '', '130']);
  });
});

describe('Jour de test — charge assistée', () => {
  const champ = (name: string) => screen.getByLabelText(`Charge cible, ${name} (kg)`) as HTMLInputElement;
  const assistee = (name: string) => screen.queryByRole('button', { name: `Charge cible de ${name} assistée — repasser en lestée` });
  const palier = (label: string, name: string) => screen.getByLabelText(`Poids ${label}, ${name} (kg)`);
  const serie = (weight: number, failed?: boolean): SetLog =>
    ({ exerciseId: 'Tractions assistées', exerciseName: 'Tractions assistées', setNumber: 1, reps: 3, weight, completed: true, failed });

  it('reprend un vrai 1RM assisté, en mode assisté', () => {
    // 51,5 kg soulevés pour 61,5 kg de poids du corps : 10 kg d'assistance.
    start([ex('Muscle up')], { trueOneRepMaxes: [vrai('Muscle up', 51.5)] });
    click('Jour de test — tester un 1RM');
    expect(champ('Muscle up').value).toBe('10');
    expect(assistee('Muscle up')).toBeInTheDocument();
  });

  it('à défaut, reprend la plus faible assistance réussie sur l’exercice assisté', () => {
    start([ex('Tractions assistées')], {
      sessions: [{ id: 's1', date: '2026-09-01', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1788278400000, sets: [serie(-20), serie(-15), serie(-5, true)] }],
    });
    click('Jour de test — tester un 1RM');
    expect(champ('Tractions assistées').value).toBe('15');
    expect(assistee('Tractions assistées')).toBeInTheDocument();
  });

  it('lance un test avec une charge assistée', () => {
    start([ex('Tractions assistées')]);
    click('Jour de test — tester un 1RM');
    click('Charge cible de Tractions assistées lestée — passer en assistée');
    fireEvent.change(champ('Tractions assistées'), { target: { value: '10' } });
    click('🎯 Lancer le test');
    expect(palier('Mobilisation', 'Tractions assistées')).toHaveValue('-42.5');
    expect(palier('Le PR', 'Tractions assistées')).toHaveValue('-10');
  });

  it('lance aussi un test au poids du corps strict', () => {
    start([ex('Dips lestés')]);
    click('Jour de test — tester un 1RM');
    fireEvent.change(champ('Dips lestés'), { target: { value: '0' } });
    click('🎯 Lancer le test');
    expect(palier('Le PR', 'Dips lestés')).toHaveValue('0');
  });

  it('refuse toujours une charge nulle ou vide à la barre, sans bouton +/−', () => {
    start([ex('Squat')]);
    click('Jour de test — tester un 1RM');
    expect(screen.queryByRole('button', { name: /Charge cible de Squat/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '🎯 Lancer le test' })).toBeDisabled();
    fireEvent.change(champ('Squat'), { target: { value: '0' } });
    expect(screen.getByRole('button', { name: '🎯 Lancer le test' })).toBeDisabled();
  });
});

describe('Jour de test — Training Max après un vrai 1RM au poids du corps', () => {
  it('le calcule sur le poids ajouté', () => {
    start([ex('Tractions lestées', { method: { type: 'emom', trainingMax: 15 } })], {
      trueOneRepMaxes: [vrai('Tractions lestées', 81.5)],
    });
    click('Jour de test — tester un 1RM');
    click('🎯 Lancer le test');
    click('Le PR réussie');
    click('1RM ?');
    fireEvent.click(screen.getByRole('checkbox', { name: /RPE 9-10/ }));
    click('Confirmer');
    // Rampe lancée à +20 kg : TM = 90 % de 20, et non de 81,5.
    expect(screen.getByRole('dialog', { name: 'Mettre à jour le TM ?' })).toHaveTextContent('Training Max de 18 kg');
  });
});

describe('charge préremplie', () => {
  const dips = (weight: number, failed?: boolean): SetLog =>
    ({ exerciseId: 'Dips lestés', exerciseName: 'Dips lestés', setNumber: 1, reps: 3, weight, completed: true, failed });
  const seance = (id: string, workoutTypeId: string, sets: SetLog[]) =>
    ({ id, date: '2026-09-01', workoutTypeId, workoutTypeName: 'Push', startTime: 1788278400000, sets });
  const champ = () => screen.getByLabelText('Poids Série 1, Dips lestés (kg)');

  it('reprend la dernière série réussie, pas la tentative ratée', () => {
    start([ex('Dips lestés')], { sessions: [seance('s1', 'wt1', [dips(20), dips(30, true)])] });
    expect(champ()).toHaveValue('20');
  });

  it('ne reprend pas la charge d’un test 1RM, même réussi', () => {
    const maximum: SetLog = { ...dips(40), isTestMax: true };
    start([ex('Dips lestés')], { sessions: [seance('s1', 'wt1', [dips(20)]), { ...seance('s2', 'wt1', [maximum]), date: '2026-09-08' }] });
    expect(champ()).toHaveValue('20');
  });

  it('fait de même quand l’historique vient d’un autre type de séance', () => {
    start([ex('Dips lestés')], { sessions: [seance('s1', 'autre', [dips(20), dips(30, true)])] });
    expect(champ()).toHaveValue('20');
  });
});

describe('« 1RM ? » seulement pour la barre et le poids du corps', () => {
  const bouton = (name: string) => screen.queryByRole('button', { name: `Valider cette série comme vrai 1RM pour ${name}` });
  const unRep = (name: string, more: Partial<Exercise> = {}) => ex(name, { reps: 1, ...more });

  it('en séance : proposé à la barre ou sans matériel précisé, pas aux haltères ni à la Smith ni en unilatéral', () => {
    start([unRep('Développé couché'), unRep('Squat', { equipment: 'barre' })]);
    expect(bouton('Développé couché')).toBeInTheDocument();
    expect(bouton('Squat')).toBeInTheDocument();
    cleanup();
    start([unRep('Développé couché', { equipment: 'halteres' }), unRep('Squat Smith'), unRep('Soulevé de terre', { unilateral: true })]);
    expect(bouton('Développé couché')).not.toBeInTheDocument();
    expect(bouton('Squat Smith')).not.toBeInTheDocument();
    expect(bouton('Soulevé de terre')).not.toBeInTheDocument();
  });

  it('au poids du corps, même assisté', () => {
    start([unRep('Tractions assistées')]);
    expect(bouton('Tractions assistées')).toBeInTheDocument();
  });

  it('dans la rampe du jour de test : pas pour des haltères', () => {
    start([ex('Développé couché', { equipment: 'halteres' })]);
    click('Jour de test — tester un 1RM');
    fireEvent.change(screen.getByLabelText('Charge cible, Développé couché (kg)'), { target: { value: '50' } });
    click('🎯 Lancer le test');
    click('Le PR réussie');
    expect(screen.queryByRole('button', { name: '1RM ?' })).not.toBeInTheDocument();
  });

  it('dans la rampe du jour de test : proposé à la barre', () => {
    start([ex('Développé couché', { equipment: 'barre' })]);
    click('Jour de test — tester un 1RM');
    fireEvent.change(screen.getByLabelText('Charge cible, Développé couché (kg)'), { target: { value: '50' } });
    click('🎯 Lancer le test');
    click('Le PR réussie');
    expect(screen.getByRole('button', { name: '1RM ?' })).toBeInTheDocument();
  });
});

describe('Jour de test — repères supplémentaires', () => {
  const cibles = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[type=number]')).map(i => i.value);

  it('une variante haltères avec un Training Max part de ce Training Max, pas du 1RM à la barre', () => {
    start([ex('Développé couché', { equipment: 'halteres', method: { type: '531', trainingMax: 45, currentCycle: 1, currentWeek: 1, increment: 2.5 } })], {
      trueOneRepMaxes: [vrai('Développé couché', 90)],
    });
    click('Jour de test — tester un 1RM');
    expect(cibles()).toEqual(['50']);
  });

  it('un exercice unilatéral ne reprend pas non plus le 1RM à la barre', () => {
    start([ex('Squat', { unilateral: true })], { trueOneRepMaxes: [vrai('Squat', 110)] });
    click('Jour de test — tester un 1RM');
    expect(cibles()).toEqual(['']);
  });

  it('l’assistance proposée ignore les échauffements et les séries échouées', () => {
    const serie = (weight: number, more: Partial<SetLog> = {}): SetLog =>
      ({ exerciseId: 'Tractions assistées', exerciseName: 'Tractions assistées', setNumber: 1, reps: 3, weight, completed: true, ...more });
    start([ex('Tractions assistées')], {
      sessions: [{ id: 's1', date: '2026-09-01', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1788278400000, sets: [serie(-20), serie(-5, { isWarmup: true }), serie(-2.5, { failed: true })] }],
    });
    click('Jour de test — tester un 1RM');
    expect(cibles()).toEqual(['20']);
  });

  it('un test 1RM est ignoré même quand c’est la dernière séance : on remonte à la précédente', () => {
    const dips = (weight: number, more: Partial<SetLog> = {}): SetLog =>
      ({ exerciseId: 'Dips lestés', exerciseName: 'Dips lestés', setNumber: 1, reps: 3, weight, completed: true, ...more });
    const seance = (id: string, date: string, sets: SetLog[]) => ({ id, date, workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1788278400000, sets });
    start([ex('Dips lestés'), ex('Squat')], {
      sessions: [seance('s1', '2026-09-01', [dips(20)]), seance('s2', '2026-09-08', [dips(45, { isTestMax: true })])],
    });
    expect(screen.getByLabelText('Poids Série 1, Dips lestés (kg)')).toHaveValue('20');
  });
});
