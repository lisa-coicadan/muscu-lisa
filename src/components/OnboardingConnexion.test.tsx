import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Onboarding from './Onboarding';

vi.mock('@/components/AccountFlow', () => ({
  default: ({ onNoAccount }: { onNoAccount?: () => void }) => <button onClick={() => onNoAccount?.()}>Pas de compte</button>,
}));

describe('onboarding — « Se connecter » puis « Pas de compte ? »', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('renvoie au début du parcours (créer ses séances), pas à la création de compte', () => {
    render(<Onboarding onComplete={vi.fn()} onDemoRequest={vi.fn()} now={new Date('2027-01-10T12:00:00')} cloudAvailable />);
    fireEvent.click(screen.getByText('Se connecter'));
    fireEvent.click(screen.getByText('Pas de compte'));
    expect(screen.getByLabelText('Tes notes')).toBeInTheDocument();
  });
});
