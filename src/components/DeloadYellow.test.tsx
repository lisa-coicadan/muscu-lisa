import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import SessionSummary from './SessionSummary';
import { AppData, DEFAULT_APP_DATA, DeloadType, Exercise, SessionLog, SetLog } from '@/lib/types';

const today = new Date().toISOString().slice(0, 10);
const set = (id: string, name: string, weight: number): SetLog => ({ exerciseId: id, exerciseName: name, setNumber: 1, reps: 8, weight, completed: true });
const exercises: Exercise[] = [
  { id: 'x', name: 'Développé couché', sets: 4, reps: 8, dropSet: { stepPercentage: 0.2, stepReps: 2 } },
  { id: 'sq', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1, increment: 2.5 } },
  { id: 'cl', name: 'Tirage', sets: 3, reps: 5, method: { type: 'cluster', trainingMax: 60 } },
  { id: 'a', name: 'Rowing barre', sets: 4, reps: 10, weight: 50, supersetGroupId: 'g', supersetRole: 'A' },
  { id: 'b', name: 'Curl haltères', sets: 4, reps: 10, weight: 20, supersetGroupId: 'g', supersetRole: 'B' },
];
const past: SessionLog = { id: 's', date: '2026-08-01', workoutTypeId: 'w', workoutTypeName: 'Haut', sets: [set('x', 'Développé couché', 100)], startTime: 0 };
const start = (type?: DeloadType, extra: Exercise[] = []) => {
  const data: AppData = {
    ...DEFAULT_APP_DATA, experienceMode: 'complete', programs: [], activeProgramId: undefined, sessions: [past],
    workoutTypes: [{ id: 'w', name: 'Haut', color: '0 0% 0%', exercises: [...exercises, ...extra] }],
    deload: type && { active: { type, intensity: 'medium', pendingWorkoutTypeIds: ['w'], acceptedAt: today } },
  };
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  const badge = !!screen.queryByText('Deload');
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
  return badge;
};
const yellow = (label: string) => screen.getAllByLabelText(label).every(field => field.className.split(' ').includes('text-warning'));

describe('Deload en jaune pendant la séance', () => {
  it('nom de séance, charges préremplies allégées et séries en moins', () => {
    expect(start('both')).toBe(true);
    expect(screen.getByText('Deload')).toHaveClass('text-warning');
    expect(yellow('Poids Série 1, Développé couché (kg)')).toBe(true);
    expect(yellow('Poids Drop 1, Développé couché (kg)')).toBe(true);
    expect(yellow('Poids série 1, Squat (kg)')).toBe(true);
    expect(yellow('Poids série 1, Rowing barre (kg)')).toBe(true);
    expect(yellow('Poids série 1, Curl haltères (kg)')).toBe(true);
    expect(document.querySelector('[data-cluster-series] button .text-warning')).not.toBeNull();
    expect(screen.getAllByText('2 séries au lieu de 4')).toHaveLength(2);
    // Répétitions inchangées : jamais en jaune.
    expect(yellow('Répétitions Série 1, Développé couché')).toBe(false);
  });

  it('une charge changée à la main redevient blanche', () => {
    start('both');
    const field = screen.getByLabelText('Poids Série 1, Développé couché (kg)');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '100' } });
    fireEvent.blur(field);
    expect(yellow('Poids Série 1, Développé couché (kg)')).toBe(false);
  });

  it('une petite charge que l’arrondi laisse pareille reste blanche', () => {
    const pair = { sets: 4, reps: 10, supersetGroupId: 'h' };
    start('both', [{ ...pair, id: 'c', name: 'Élévations', weight: 3, supersetRole: 'A' }, { ...pair, id: 'd', name: 'Oiseau', weight: 20, supersetRole: 'B' }]);
    expect(screen.getAllByLabelText('Poids série 1, Élévations (kg)')[0]).toHaveValue('3');
    expect(yellow('Poids série 1, Élévations (kg)')).toBe(false);
    expect(yellow('Poids série 1, Oiseau (kg)')).toBe(true);
  });

  it('deload de séries seulement : charges blanches', () => {
    start('volume');
    expect(yellow('Poids Série 1, Développé couché (kg)')).toBe(false);
    expect(screen.getAllByText('2 séries au lieu de 4')).toHaveLength(2);
  });

  it('deload de charges seulement : aucune série en moins', () => {
    start('charges');
    expect(yellow('Poids Série 1, Développé couché (kg)')).toBe(true);
    expect(screen.queryByText(/au lieu de/)).not.toBeInTheDocument();
  });

  it('sans deload : rien en jaune', () => {
    expect(start()).toBe(false);
    expect(screen.queryByText('Deload')).not.toBeInTheDocument();
    for (const label of ['Poids Série 1, Développé couché (kg)', 'Poids série 1, Squat (kg)', 'Poids série 1, Rowing barre (kg)']) expect(yellow(label)).toBe(false);
    expect(screen.queryByText(/au lieu de/)).not.toBeInTheDocument();
  });
});

it('le récap écrit « Deload » à côté du nom, seulement pour une séance allégée', () => {
  const props: Record<string, unknown> = { data: { ...DEFAULT_APP_DATA, sessions: [past] }, previousSessions: [], onComplete: vi.fn(), onBack: vi.fn(), onUpdateData: vi.fn() };
  const { rerender } = render(<SessionSummary {...props as unknown as ComponentProps<typeof SessionSummary>} session={{ ...past, isDeload: true }} />);
  expect(screen.getByText('Deload')).toHaveClass('text-warning');
  rerender(<SessionSummary {...props as unknown as ComponentProps<typeof SessionSummary>} session={past} />);
  expect(screen.queryByText('Deload')).not.toBeInTheDocument();
});
