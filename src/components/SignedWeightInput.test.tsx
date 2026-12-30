import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import SignedWeightInput from './SignedWeightInput';
import ExerciseHistory from './ExerciseHistory';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const Field = ({ signed }: { signed: boolean }) => {
  const [value, setValue] = useState('');
  return <SignedWeightInput value={value} onChange={setValue} signed={signed} />;
};
const input = () => screen.getByLabelText('Poids du vrai 1RM (kg)') as HTMLInputElement;
const type = (value: string) => fireEvent.change(input(), { target: { value } });
const toAssisted = () => screen.getByRole('button', { name: /passer en assisté/ });

describe('SignedWeightInput — saisir une assistance sans touche « − »', () => {
  it("garde le clavier à virgule et ajoute un bouton +/− sur les exercices au poids de corps", () => {
    render(<Field signed />);
    expect(input()).toHaveAttribute('inputmode', 'decimal');
    expect(toAssisted()).toHaveClass('touch-target');
  });

  it('rend la valeur négative, que le bouton soit touché avant ou après la saisie', () => {
    render(<Field signed />);
    fireEvent.click(toAssisted());
    expect(input().value).toBe('-');
    type('-12,5');
    expect(input().value).toBe('-12,5');

    fireEvent.click(screen.getByRole('button', { name: /repasser en lesté/ }));
    expect(input().value).toBe('12,5');
    fireEvent.click(toAssisted());
    expect(input().value).toBe('-12,5');
  });

  it("n'offre ni bouton ni signe moins sur les autres exercices", () => {
    render(<Field signed={false} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    type('-40');
    expect(input().value).toBe('40');
  });
});

describe("Historique d'un exercice — ajouter un vrai 1RM assisté", () => {
  const data: AppData = { ...DEFAULT_APP_DATA, forceExercises: [...FORCE_ELIGIBLE_MOVEMENTS], bodyWeightLogs: [{ date: '2026-01-01', weight: 60 }] };

  const openDialog = (exerciseName: string) => {
    const onUpdateData = vi.fn();
    // La saisie manuelle d'un 1RM n'est proposée que si l'exercice fait partie d'une séance.
    const withExercise: AppData = {
      ...data,
      workoutTypes: [{ id: 'wt1', name: 'Force', color: '189 94% 55%', exercises: [{ id: 'ex1', name: exerciseName, sets: 3, reps: 5 }] }],
      // Sans séance enregistrée, la fiche n'affiche qu'un message : il lui faut un historique.
      sessions: [{ id: 's1', date: '2026-01-02', workoutTypeId: 'wt1', workoutTypeName: 'Force', startTime: 1767312000000,
        sets: [{ exerciseId: 'ex1', exerciseName, setNumber: 1, weight: 10, reps: 5, completed: true }] }],
    };
    render(<ExerciseHistory exerciseName={exerciseName} data={withExercise} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Progression' }));
    fireEvent.click(screen.getByRole('button', { name: /ajouter/i }));
    return onUpdateData;
  };
  const savedWeight = (onUpdateData: ReturnType<typeof vi.fn>) => {
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    return onUpdateData.mock.calls[0][0].trueOneRepMaxes[0].weight as number;
  };

  it('enregistre une charge totale inférieure au poids de corps', () => {
    const lested = openDialog('Tractions lestées');
    type('10');
    const withLoad = savedWeight(lested);

    fireEvent.click(screen.getByRole('button', { name: /ajouter/i }));
    lested.mockClear();
    type('10');
    fireEvent.click(toAssisted());
    const assisted = savedWeight(lested);

    expect(withLoad - assisted).toBe(20);
  });

  it("ne propose pas d'assistance au développé couché", () => {
    openDialog('Développé couché');
    expect(screen.queryByRole('button', { name: /passer en assisté/ })).not.toBeInTheDocument();
  });
});
