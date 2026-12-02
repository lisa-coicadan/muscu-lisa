import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ExerciseHistory from './ExerciseHistory';
import { AppData, DEFAULT_APP_DATA, SessionLog, SetLog, WorkoutType } from '@/lib/types';

const set = (exerciseId: string, exerciseName: string, weight: number, reps: number, extra: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId, exerciseName, setNumber: 1, weight, reps, completed: true, ...extra });
const session = (sets: SetLog[]): SessionLog =>
  ({ id: 's1', date: '2026-09-01', workoutTypeId: 't1', workoutTypeName: 'Push', startTime: 1788278400000, sets });

const show = (exerciseName: string, data: Partial<AppData>) =>
  render(<ExerciseHistory exerciseName={exerciseName} data={{ ...DEFAULT_APP_DATA, ...data }} onUpdateData={vi.fn()} onClose={vi.fn()} />);

const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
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
    expect(screen.getByLabelText('Record')).toHaveTextContent('41,3kg');
    expect(screen.getByLabelText('Record')).toHaveTextContent('Meilleure série : 1 × 40 kg');
    fireEvent.click(screen.getByRole('button', { name: /^Niveau/ }));
    expect(screen.getByText(/Basé sur ton 1RM estimé/)).toHaveTextContent('Basé sur ton 1RM estimé (41.3 kg)');
  });

  it('laisse la tentative visible dans l’historique, marquée « Raté »', () => {
    show('Développé couché', data);
    tab('Historique');
    expect(screen.getByText(/57\.5×1/)).toBeInTheDocument();
    expect(screen.getAllByText('Raté')).toHaveLength(1);
  });

  it('n’affiche aucun record quand la seule tentative est ratée', () => {
    show('Développé couché', { sessions: [session([set('b', 'Développé couché', 57.5, 1, { failed: true })])] });
    expect(screen.queryByLabelText('Record')).not.toBeInTheDocument();
  });
});

describe('Historique — l’étiquette de méthode suit l’exercice, pas son nom', () => {
  const types: WorkoutType[] = [
    { id: 't1', name: 'A', color: '0 0% 0%', exercises: [{ id: 'emom', name: 'Tractions lestées', sets: 8, reps: 2, method: { type: 'emom', trainingMax: 15 } }] },
    { id: 't2', name: 'B', color: '0 0% 0%', exercises: [{ id: 'libre', name: 'Tractions lestées', sets: 3, reps: 5 }] },
  ];

  it('n’étiquette pas « EMOM » les séries de l’exercice classique du même nom', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('libre', 'Tractions lestées', 5, 5)])] });
    tab('Historique');
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });

  it('étiquette toujours les séries de l’exercice en EMOM', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 2)])] });
    tab('Historique');
    expect(screen.getByText('EMOM')).toBeInTheDocument();
  });
});

describe('Historique — niveau et record de France', () => {
  const data: Partial<AppData> = {
    gender: 'F',
    bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }],
    sessions: [session([set('b', 'Développé couché', 55, 1)])],
  };
  const green = () => [...document.querySelectorAll('strong.text-success')].map(e => e.textContent);

  it('tient sur une ligne repliée : niveau et record de France', () => {
    show('Développé couché', data);
    const row = screen.getByRole('button', { name: /^Niveau/ });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(row).toHaveTextContent(/Niveau\s*\S+.*record de France/);
  });

  it('déplie le détail au toucher, avec le niveau atteint et le 1RM estimé en vert, ni l’écart ni le record', () => {
    show('Développé couché', data);
    fireEvent.click(screen.getByRole('button', { name: /^Niveau/ }));
    const parts = green();
    expect(parts.some(p => /^top /.test(p!))).toBe(true);
    expect(parts[parts.length - 1]).toBe(`${Math.round(55 * (1 + 1 / 30) * 10) / 10} kg`);
    const record = [...document.querySelectorAll('strong.text-foreground')].map(e => e.textContent);
    expect(record).toHaveLength(1);
    expect(screen.getByText(record[0]!).closest('p')).toHaveTextContent('Plus que');
  });
});

describe('Historique — haut de page, onglets et cas particuliers', () => {
  const multi: Partial<AppData> = {
    sessions: [
      { ...session([set('b', 'Squat', 100, 5)]), id: 's1', date: '2026-11-12' },
      { ...session([set('h', 'Squat haltères', 30, 8, { equipment: 'halteres' })]), id: 's2', date: '2026-11-05' },
    ],
  };

  it('s’ouvre sur Progression, avec les deux onglets', () => {
    show('Squat', multi);
    expect(screen.getByRole('tab', { name: 'Progression' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Historique' })).toHaveAttribute('aria-selected', 'false');
  });

  it('montre les pastilles d’équipement seulement à partir de deux variantes', () => {
    show('Squat', multi);
    expect(screen.getByRole('group', { name: 'Équipement' })).toBeInTheDocument();
  });

  it('sans pastille ni interrupteur RPE avec une seule variante sans RPE noté', () => {
    show('Développé couché', { sessions: [session([set('b', 'Développé couché', 50, 5)])] });
    expect(screen.queryByRole('group', { name: 'Équipement' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('propose l’interrupteur RPE quand un RPE a été noté', () => {
    show('Développé couché', { sessions: [{ ...session([set('b', 'Développé couché', 50, 5)]), exerciseDifficulty: { b: 8.5 } }] });
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  });

  it('sans historique : un message simple, ni onglets ni haut de page', () => {
    show('Tractions lestées', {});
    expect(screen.getByText("Pas encore d'historique")).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Record')).not.toBeInTheDocument();
  });

  it('ouvre une séance sur place avec ses échauffements estompés, ses 1RM et le RPE, une seule à la fois', () => {
    show('Squat', {
      sessions: [
        { ...session([set('b', 'Squat', 60, 5, { isWarmup: true }), set('b', 'Squat', 100, 5)]), id: 's1', date: '2026-11-12', exerciseDifficulty: { b: 8.5 } },
        { ...session([set('b', 'Squat', 90, 5)]), id: 's2', date: '2026-11-05' },
      ],
    });
    tab('Historique');
    const rows = screen.getAllByRole('button', { expanded: false });
    expect(screen.queryByText('Échauffement')).not.toBeInTheDocument();
    fireEvent.click(rows[0]);
    expect(screen.getByText('Échauffement')).toBeInTheDocument();
    expect(screen.getByText(/RPE de l'exercice/)).toHaveTextContent('8.5');
    fireEvent.click(screen.getAllByRole('button', { expanded: false })[0]);
    expect(screen.queryByText('Échauffement')).not.toBeInTheDocument();
  });
});

describe('Historique — la méthode enregistrée avec la série', () => {
  const types: WorkoutType[] = [
    { id: 't1', name: 'A', color: '0 0% 0%', exercises: [{ id: 'emom', name: 'Tractions lestées', sets: 8, reps: 2, method: { type: 'emom', trainingMax: 15 } }] },
  ];

  it('une série faite en « Normal » n’a pas d’étiquette, même si l’exercice est un EMOM aujourd’hui', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 5, { methodUsed: 'none' })])] });
    tab('Historique');
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });

  it('une série faite en Cluster est étiquetée Cluster', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 5, { methodUsed: 'cluster' })])] });
    tab('Historique');
    expect(screen.getByText('Cluster')).toBeInTheDocument();
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });

  it('un palier de test 1RM n’est jamais étiqueté', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 1, { isTestMax: true })])] });
    tab('Historique');
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });
});

describe('Historique — mode Simple / Complet', () => {
  const rated = { ...session([set('b', 'Développé couché', 40, 5)]), exerciseDifficulty: { b: 8 } };
  const data: Partial<AppData> = {
    gender: 'F',
    bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }],
    sessions: [rated],
  };

  it('Complet : bloc Niveau, interrupteur RPE et RPE de l\u2019exercice dans l\u2019historique', () => {
    show('Développé couché', data);
    expect(screen.getByRole('button', { name: /^Niveau/ })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'RPE' })).toBeInTheDocument();
    tab('Historique');
    fireEvent.click(screen.getByRole('button', { expanded: false, name: /40×5/ }));
    expect(screen.getByText(/RPE de l'exercice/)).toBeInTheDocument();
  });

  it('Simple : ni Niveau, ni record de France, ni RPE (record et courbe restent)', () => {
    show('Développé couché', { ...data, experienceMode: 'simple' });
    expect(screen.queryByRole('button', { name: /^Niveau/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/record de France/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'RPE' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Record')).toBeInTheDocument();
    tab('Historique');
    fireEvent.click(screen.getByRole('button', { expanded: false, name: /40×5/ }));
    expect(screen.queryByText(/RPE/)).not.toBeInTheDocument();
  });
});
