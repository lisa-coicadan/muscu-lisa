import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Onboarding from './Onboarding';

let pseudo = '';
vi.mock('@/components/AccountFlow', () => ({
  default: ({ onAccountReady }: { onAccountReady?: (p: string) => void }) => <button onClick={() => onAccountReady?.(pseudo)}>Compte créé</button>,
}));

const jusquAPret = () => {
  render(<Onboarding onComplete={vi.fn()} onDemoRequest={vi.fn()} now={new Date('2027-01-10T12:00:00')} cloudAvailable />);
  fireEvent.click(screen.getByText('Créer un compte'));
  fireEvent.change(screen.getByLabelText('Tes notes'), { target: { value: 'PUSH\nDéveloppé couché 3x8' } });
  fireEvent.click(screen.getByText('Voir mes séances'));
  screen.queryAllByRole('button', { name: /^Valider le matériel/ }).forEach(b => fireEvent.click(b)); // matériel confirmé
  fireEvent.click(screen.getByText('Continuer'));
  fireEvent.click(screen.getByText('Compte créé'));
  fireEvent.click(screen.getByText('Homme'));
  fireEvent.change(screen.getByLabelText('Poids (kg)'), { target: { value: '75' } });
  fireEvent.click(screen.getByText('Continuer')); // profil
  fireEvent.click(screen.getByText('Continuer')); // mode
};

describe('prénom sur « C’est prêt »', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('salue par le premier mot du pseudo', () => {
    pseudo = 'Sarah Martin';
    jusquAPret();
    expect(screen.getByText('C’est prêt, Sarah.')).toBeInTheDocument();
  });

  it('une simple initiale ou un pseudo vide : pas de prénom', () => {
    pseudo = 'L Martin';
    jusquAPret();
    expect(screen.getByText('C’est prêt.')).toBeInTheDocument();
  });
});
