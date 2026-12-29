import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const h = vi.hoisted(() => ({ accept: vi.fn(async () => true) }));
vi.mock('@/lib/cloudSync/client', async (original) => ({ ...(await original<object>()), cloudAccountsAvailable: () => true }));
vi.mock('@/lib/invite', async (original) => ({ ...(await original<object>()), readInviter: async () => ({ name: 'Raph' }), acceptInvite: h.accept }));
// Le vrai parcours du compte est testé à part : ici, un compte créé (onCreated) ou un compte existant (connexion).
vi.mock('@/components/AccountFlow', () => ({
  default: ({ onCreated, onAccountReady }: { onCreated?: () => void; onAccountReady?: (p?: string) => void }) => (
    <><button onClick={() => { onCreated?.(); onAccountReady?.('alice'); }}>compte créé</button><button onClick={() => onAccountReady?.('alice')}>déjà un compte</button></>
  ),
}));
import Onboarding from './Onboarding';
import { pendingInvite } from '@/lib/invite';

beforeEach(() => { localStorage.clear(); h.accept.mockClear(); localStorage.setItem('invitation', 'abcdefgh1234'); });
const start = async () => {
  render(<Onboarding cloudAvailable now={new Date('2027-01-10T12:00:00')} onComplete={vi.fn()} />);
  await screen.findByText('Raph t’invite');
  fireEvent.click(screen.getByText('Créer un compte'));
  fireEvent.change(screen.getByLabelText('Tes notes'), { target: { value: 'PUSH\nDips 3x8' } });
  fireEvent.click(screen.getByText('Voir mes séances'));
  screen.queryAllByRole('button', { name: /^Valider le matériel/ }).forEach((b) => fireEvent.click(b));
  fireEvent.click(screen.getByText('Continuer'));
};

describe('accueil avec un lien d’invitation', () => {
  it('toucher « Créer un compte » ne vaut pas encore accord', async () => {
    render(<Onboarding cloudAvailable now={new Date('2027-01-10T12:00:00')} onComplete={vi.fn()} />);
    await screen.findByText('Raph t’invite');
    fireEvent.click(screen.getByText('Créer un compte'));
    expect(pendingInvite()).toEqual({ code: 'abcdefgh1234', agreed: false });
  });
  it('compte vraiment créé : amis tout de suite', async () => {
    await start();
    fireEvent.click(screen.getByText('compte créé'));
    expect(h.accept).toHaveBeenCalledTimes(1);
  });
  it('connexion à un compte existant : rien sans confirmation', async () => {
    await start();
    fireEvent.click(screen.getByText('déjà un compte'));
    expect(h.accept).not.toHaveBeenCalled();
    expect(pendingInvite()?.agreed).toBe(false);
  });
});
