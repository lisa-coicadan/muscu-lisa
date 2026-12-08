import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';

const start = (exercises: Exercise[]) => {
  const data = { ...DEFAULT_APP_DATA, forceExercises: [...FORCE_ELIGIBLE_MOVEMENTS], workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises }] } as AppData;
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
};

const emom: Exercise = { id: 'a', name: 'Développé militaire', sets: 3, reps: 5, equipment: 'barre', method: { type: 'emom', trainingMax: 35 } } as Exercise;

describe('en-tête de séance et cartes compactes', () => {
  it('met « Tester un 1RM » sur la ligne de l’aperçu, sans le replier au toucher', () => {
    start([{ id: 'a', name: 'Développé couché', sets: 3, reps: 8 }]);
    const toggle = screen.getByRole('button', { name: /aperçu de la séance/i });
    const link = screen.getByRole('button', { name: 'Jour de test — tester un 1RM' });
    expect(link.parentElement).toBe(toggle.parentElement);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });

  it.each([
    ['simple', { id: 'a', name: 'Curl pupitre', sets: 2, reps: 10, equipment: 'barre' } as Exercise],
    ['EMOM', emom],
  ])('met l’étiquette d’équipement à côté de « Échauffement » (carte %s)', (_, ex) => {
    start([ex]);
    const warmup = screen.getByRole('button', { name: /échauffement/i });
    const row = warmup.parentElement!;
    expect(row).toHaveTextContent('Barre');
    expect(screen.getAllByText('Barre')).toHaveLength(1);
  });
});

describe('carte EMOM — l’œil va au bouton Démarrer', () => {
  it('dit la charge une seule fois et numérote les minutes', () => {
    start([emom]);
    const minute = screen.getByRole('button', { name: /^Min 1 ·/ });
    expect(minute).toHaveTextContent(/^1$/);
    expect(screen.getAllByText(/kg × \d+/)).toHaveLength(1);
  });

  it('coche toujours une minute au toucher', () => {
    start([emom]);
    const minute = screen.getByRole('button', { name: /^Min 2 ·/ });
    fireEvent.click(minute);
    expect(minute).toHaveAttribute('aria-pressed', 'true');
  });

  it('écrit la méthode sur la carte et range son choix dans « ⋯ »', () => {
    start([emom]);
    expect(screen.getByRole('button', { name: /échauffement/i }).parentElement).toHaveTextContent('EMOM');
    expect(screen.queryByRole('button', { name: /^Méthode/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Options de Développé militaire' }));
    expect(screen.getByRole('button', { name: 'Méthode EMOM' })).toHaveAttribute('aria-pressed', 'true');
  });
});
