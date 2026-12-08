import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import SessionDetailView from './SessionDetailView';
import { AppData, DEFAULT_APP_DATA, SessionLog } from '@/lib/types';

const data: AppData = {
  ...DEFAULT_APP_DATA,
  forceExercises: ['Squat'],
  workoutTypes: [{
    id: 'wt1', name: 'Squat lourd', color: '189 94% 55%', exercises: [
      { id: 'a', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 80, currentWeek: 3, currentCycle: 5 } },
    ],
  }],
} as AppData;

const start = () => {
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
};
const miss = (n: number) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Série ${n} échouée`) }));
const repsField = (n: number) => screen.getByLabelText(`Répétitions réellement faites, série ${n}, Squat`) as HTMLInputElement;
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

describe('séance en cours — série 5/3/1 échouée', () => {
  it('part d’une rep de moins que prévu', () => {
    start();
    miss(1);
    expect(repsField(1).value).toBe('4');
  });

  it('refuse le nombre prévu et au-delà, accepte en dessous', () => {
    start();
    miss(1);
    type(repsField(1), '5');
    expect(repsField(1).value).toBe('4');
    type(repsField(1), '12');
    expect(repsField(1).value).toBe('4');
    type(repsField(1), '2');
    expect(repsField(1).value).toBe('2');
    type(repsField(1), '0');
    expect(repsField(1).value).toBe('0');
  });

  it('retrouve le nombre prévu quand on retire l’échec', () => {
    start();
    miss(1);
    type(repsField(1), '2');
    fireEvent.click(screen.getByRole('button', { name: 'Série 1 validée' }));
    miss(1);
    expect(repsField(1).value).toBe('4');
  });

  it('laisse de l’espace entre la ligne validée et le curseur RPE', () => {
    start();
    miss(1);
    const row = screen.getByLabelText('RPE Série 1, Squat').parentElement!;
    expect(row).toHaveClass('pt-3');
    expect(row).not.toHaveClass('-mt-1');
  });
});

describe('séance en cours — palier échoué du test 1RM', () => {
  it('refuse le nombre prévu du palier et au-delà', () => {
    start();
    fireEvent.click(screen.getByRole('button', { name: /jour de test/i }));
    fireEvent.click(screen.getByRole('button', { name: /lancer le test/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Activation échouée' }));
    const field = screen.getByLabelText('Répétitions Activation, Squat') as HTMLInputElement;
    expect(field.value).toBe('4');
    type(field, '5');
    expect(field.value).toBe('4');
    type(field, '9');
    expect(field.value).toBe('4');
    type(field, '3');
    expect(field.value).toBe('3');
  });
});

describe('séance passée — modification d’une série échouée', () => {
  const session: SessionLog = {
    id: 's1', date: '2026-11-20', workoutTypeId: 'wt1', workoutTypeName: 'Squat lourd', startTime: 1,
    sets: [{ exerciseId: 'a', exerciseName: 'Squat', setNumber: 1, reps: 2, weight: 67.5, completed: true, failed: true, targetReps: 3 }],
  };

  it('applique la même limite et la dit', () => {
    render(<SessionDetailView session={session} data={{ ...data, sessions: [session] }} onClose={vi.fn()} onUpdate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /modifier/i }));
    const field = screen.getByLabelText('Répétitions série 1, Squat') as HTMLInputElement;
    expect(screen.getByText('Échec · moins de 3 reps')).toBeInTheDocument();
    type(field, '3');
    expect(field.value).toBe('2');
    type(field, '8');
    expect(field.value).toBe('2');
    type(field, '1');
    expect(field.value).toBe('1');
  });
});
