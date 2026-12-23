import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';

const start = (exercises: Exercise[]) => {
  const data: AppData = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises }] };
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
};

describe('calculateur de disques en séance', () => {
  it('s\'ouvre sur un exercice à la barre et donne les disques par côté', () => {
    start([{ id: 'ex1', name: 'Développé couché', sets: 2, reps: 5, equipment: 'barre', weight: 70 } as Exercise]);
    fireEvent.change(screen.getAllByLabelText(/poids/i)[0], { target: { value: '70' } });
    expect(screen.queryByRole('dialog', { name: 'Disques à mettre' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Disques à mettre, Développé couché' }));
    const dialog = () => screen.getByRole('dialog', { name: 'Disques à mettre' });
    expect(screen.getByRole('img', { name: 'Barre chargée de 20 et 5 kg de chaque côté' })).toBeInTheDocument();
    expect(dialog().parentElement).toHaveClass('items-center', 'justify-center'); // au milieu de l'écran
    expect(dialog()).not.toHaveTextContent(/de chaque côté|kg \+/i);
    expect(screen.queryByRole('button', { name: /barre de/i })).not.toBeInTheDocument();

    // Un petit glissement ne ferme pas, un grand oui.
    const swipe = (to: number) => {
      fireEvent.touchStart(dialog(), { touches: [{ clientY: 500 }] });
      fireEvent.touchMove(dialog(), { touches: [{ clientY: to }] });
      fireEvent.touchEnd(dialog());
    };
    swipe(540);
    expect(dialog()).toBeInTheDocument();
    swipe(640);
    expect(screen.queryByRole('dialog', { name: 'Disques à mettre' })).not.toBeInTheDocument();
  }, 20_000);

  it('dessine les petits disques de 2, 1 et 0,5 kg', () => {
    start([{ id: 'ex1', name: 'Développé couché', sets: 2, reps: 5, equipment: 'barre' }]);
    for (const [weight, plates] of [['74', '20 et 5 et 2'], ['73', '20 et 5 et 1 et 0,5']]) {
      fireEvent.change(screen.getAllByLabelText(/poids/i)[0], { target: { value: weight } });
      fireEvent.click(screen.getByRole('button', { name: 'Disques à mettre, Développé couché' }));
      const bar = screen.getByRole('img', { name: `Barre chargée de ${plates} kg de chaque côté` });
      bar.querySelectorAll('[data-plate] rect').forEach(r => expect(Number(r.getAttribute('height'))).toBeGreaterThan(0));
      fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    }
  }, 20_000);

  it('cinq charges : une ligne de 3 puis une ligne de 2', () => {
    start([{ id: 'ex1', name: 'Développé couché', sets: 5, reps: 5, equipment: 'barre' }]);
    ['30', '35', '40', '45', '73'].forEach((value, i) =>
      fireEvent.change(screen.getAllByLabelText(/poids/i)[i], { target: { value } }));
    fireEvent.click(screen.getByRole('button', { name: 'Disques à mettre, Développé couché' }));
    const group = screen.getByRole('group', { name: 'Charges de la séance' });
    expect([...group.children].map(row => [...row.children].map(b => b.textContent)))
      .toEqual([['30 kg', '35 kg', '40 kg'], ['45 kg', '73 kg']]);
  }, 20_000);

  it('barre seule : montre la barre vide', () => {
    start([{ id: 'ex1', name: 'Développé couché', sets: 2, reps: 5, equipment: 'barre' }]);
    fireEvent.change(screen.getAllByLabelText(/poids/i)[0], { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Disques à mettre, Développé couché' }));
    expect(screen.getByRole('img', { name: 'Barre vide' })).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Disques à mettre' })).toHaveTextContent('Barre seule');
  }, 20_000);

  it('n\'apparaît pas sur un exercice sans barre', () => {
    start([{ id: 'ex1', name: 'Curl pupitre', sets: 2, reps: 10, equipment: 'halteres' }]);
    fireEvent.change(screen.getAllByLabelText(/poids/i)[0], { target: { value: '12' } });
    expect(screen.queryByRole('button', { name: /disques à mettre/i })).not.toBeInTheDocument();
  });
});
