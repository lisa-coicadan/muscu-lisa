import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import EquipmentReview from './EquipmentReview';
import { buildWorkoutTypes } from '@/lib/onboardingProgram';
import type { WorkoutType } from '@/lib/types';

const types: WorkoutType[] = [{ id: 't', name: 'Push', color: '0 0% 0%', exercises: [{ id: 'a', name: 'Développé couché', sets: 3, reps: 8 }] }];

describe('récapitulatif du matériel', () => {
  it('n’écrit les suggestions qu’après « Valider »', () => {
    const done = vi.fn();
    render(<EquipmentReview types={types} onDone={done} />);
    fireEvent.click(screen.getByRole('button', { name: 'Plus tard' }));
    expect(done).toHaveBeenLastCalledWith();
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(done.mock.calls.at(-1)![0][0].exercises[0].equipment).toBe('barre');
  });

  it('un exercice répété n’est demandé qu’une fois, et reçoit le même matériel partout', () => {
    const done = vi.fn();
    render(<EquipmentReview types={[types[0], { ...types[0], id: 't2', exercises: [{ ...types[0].exercises[0], id: 'b' }] }]} onDone={done} />);
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(done.mock.calls[0][0][1].exercises[0].equipment).toBe('barre');
  });

  it('au démarrage : suggestion enregistrée, « Je ne sais pas » respecté', () => {
    const draft = (equipment?: null) => [{ name: 'S', rejected: [], cardio: [], exercises: [{ name: 'Développé couché', sets: 3, reps: 8, equipment }] }];
    expect(buildWorkoutTypes(draft(), 'simple', 'p')[0].exercises[0].equipment).toBe('barre');
    expect(buildWorkoutTypes(draft(null), 'simple', 'p')[0].exercises[0].equipment).toBeUndefined();
  });
});
