import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import ExerciseHistory from './ExerciseHistory';
import { AppData, DEFAULT_APP_DATA, SessionLog, SetLog, WorkoutType } from '@/lib/types';

const set = (exerciseId: string, exerciseName: string, weight: number, reps: number, extra: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId, exerciseName, setNumber: 1, weight, reps, completed: true, ...extra });
const session = (sets: SetLog[]): SessionLog =>
  ({ id: 's1', date: '2026-09-01', workoutTypeId: 't1', workoutTypeName: 'Push', startTime: 1788278400000, sets });

const show = (exerciseName: string, data: Partial<AppData>) =>
  render(<ExerciseHistory exerciseName={exerciseName} data={{ ...DEFAULT_APP_DATA, ...data }} onUpdateData={vi.fn()} onClose={vi.fn()} />);

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => vi.unstubAllGlobals());

describe('Historique — une tentative ratée ne compte pas comme record', () => {
  const data: Partial<AppData> = {
    gender: 'F',
    bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }],
    sessions: [session([
      set('b', 'Développé couché', 40, 1, { isTestMax: true }),
      set('b', 'Développé couché', 57.5, 1, { isTestMax: true, failed: true }),
    ])],
  };

  it('garde la barre réussie comme record et comme base du niveau', () => {
    show('Développé couché', data);
    expect(screen.getByText(/^Record :/)).toHaveTextContent('Record : 41.3 kg (1RM est.) — 40 kg × 1');
    expect(screen.getByText(/Basé sur ton 1RM estimé/)).toHaveTextContent('Basé sur ton 1RM estimé (41.3 kg)');
  });

  it('laisse la tentative visible dans la liste, marquée « Raté »', () => {
    show('Développé couché', data);
    expect(screen.getByText('57.5 kg × 1')).toBeInTheDocument();
    expect(screen.getAllByText('Raté')).toHaveLength(1);
  });

  it('n’affiche aucun record quand la seule tentative est ratée', () => {
    show('Développé couché', { sessions: [session([set('b', 'Développé couché', 57.5, 1, { failed: true })])] });
    expect(screen.queryByText(/^Record :/)).not.toBeInTheDocument();
  });
});

describe('Historique — l’étiquette de méthode suit l’exercice, pas son nom', () => {
  const types: WorkoutType[] = [
    { id: 't1', name: 'A', color: '0 0% 0%', exercises: [{ id: 'emom', name: 'Tractions lestées', sets: 8, reps: 2, method: { type: 'emom', trainingMax: 15 } }] },
    { id: 't2', name: 'B', color: '0 0% 0%', exercises: [{ id: 'libre', name: 'Tractions lestées', sets: 3, reps: 5 }] },
  ];

  it('n’étiquette pas « EMOM » les séries de l’exercice classique du même nom', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('libre', 'Tractions lestées', 5, 5)])] });
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });

  it('étiquette toujours les séries de l’exercice en EMOM', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 2)])] });
    expect(screen.getByText('EMOM')).toBeInTheDocument();
  });
});

describe('Historique — niveau et record de France en vert', () => {
  const data: Partial<AppData> = {
    gender: 'F',
    bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }],
    sessions: [session([set('b', 'Développé couché', 55, 1)])],
  };
  const green = () => [...document.querySelectorAll('strong.text-success')].map(e => e.textContent);

  it('met la coupe en vert', () => {
    show('Développé couché', data);
    const title = screen.getByText('Niveau & record de France');
    expect(title.previousElementSibling).toHaveClass('text-success');
  });

  it('fait ressortir le niveau atteint et le 1RM estimé, ni l’écart ni le record', () => {
    show('Développé couché', data);
    const parts = green();
    expect(parts).toHaveLength(3);
    expect(parts[0]).toMatch(/^top /);
    expect(parts[2]).toBe(`${Math.round(55 * (1 + 1 / 30) * 10) / 10} kg`);
    expect(screen.getByText(/Basé sur ton 1RM estimé/)).toContainElement(document.querySelectorAll('strong.text-success')[2] as HTMLElement);
    const record = [...document.querySelectorAll('strong.text-foreground')].map(e => e.textContent);
    expect(record).toHaveLength(1);
    expect(screen.getByText(record[0]!).closest('p')).toHaveTextContent('Plus que');
  });
});

describe('Historique — la méthode enregistrée avec la série', () => {
  const types: WorkoutType[] = [
    { id: 't1', name: 'A', color: '0 0% 0%', exercises: [{ id: 'emom', name: 'Tractions lestées', sets: 8, reps: 2, method: { type: 'emom', trainingMax: 15 } }] },
  ];

  it('une série faite en « Normal » n’a pas d’étiquette, même si l’exercice est un EMOM aujourd’hui', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 5, { methodUsed: 'none' })])] });
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });

  it('une série faite en Cluster est étiquetée Cluster', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 5, { methodUsed: 'cluster' })])] });
    expect(screen.getByText('Cluster')).toBeInTheDocument();
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });

  it('un palier de test 1RM n’est jamais étiqueté', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 1, { isTestMax: true })])] });
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });
});

describe('Historique — mode Simple / Complet', () => {
  const data: Partial<AppData> = {
    gender: 'F',
    bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }],
    sessions: [session([set('b', 'Développé couché', 40, 5)])],
  };

  it('Complet : niveau et record de France, et courbe RPE', () => {
    show('Développé couché', data);
    expect(screen.getByText(/Niveau & record de France/)).toBeInTheDocument();
    expect(screen.getByText(/1RM estimé & RPE/)).toBeInTheDocument();
  });

  it('Simple : ni niveau, ni record de France, ni RPE (le 1RM estimé reste)', () => {
    show('Développé couché', { ...data, experienceMode: 'simple' });
    expect(screen.queryByText(/Niveau & record de France/)).not.toBeInTheDocument();
    expect(screen.queryByText(/RPE/)).not.toBeInTheDocument();
    expect(screen.getByText('1RM estimé')).toBeInTheDocument();
  });
});
