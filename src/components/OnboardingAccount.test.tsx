import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AccountFlow from './AccountFlow';
import { splitMessage } from './OnboardingAccount';
import type { CloudAccountService } from '@/lib/cloudSync/account';
import { DEFAULT_APP_DATA } from '@/lib/types';

const ok = async () => ({ ok: true as const, value: undefined });
const fake = (over: Record<string, unknown> = {}) => ({
  getSession: async () => null, onSessionChange: () => () => {},
  signUp: async () => ({ ok: true, value: { needsCode: true } }),
  verifySignupCode: ok, resendSignupCode: ok, signIn: ok, requestPasswordReset: ok, verifyResetCode: ok, setNewPassword: ok, signOut: ok,
  getProfile: async () => ({ ok: true, value: null }), saveProfile: ok, sync: vi.fn(), markImportCompleted: ok,
  lastSuccessfulSyncAt: () => null, deleteAccount: ok, isAdmin: async () => false,
  adminListUsers: async () => ({ ok: true, value: [] }), readCloud: vi.fn(), listSnapshots: async () => ({ ok: true, value: [] }),
  ...over,
}) as unknown as CloudAccountService;

class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver ??= RO;
beforeEach(() => localStorage.clear());

const mount = (svc: CloudAccountService, props: Record<string, unknown> = {}) =>
  render(<AccountFlow data={{ ...DEFAULT_APP_DATA, workoutTypes: [{ id: 't', name: 'T', color: 'x', exercises: [] }] } as never}
    service={svc} allowSignup initialView="signup" variant="onboarding" {...props} />);
const typeIn = (label: string, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } });

describe('écrans de compte du premier démarrage (maquette)', () => {
  it('splitMessage coupe en titre + sous-ligne', () => {
    expect(splitMessage('Pas de connexion. Réessaie dès que tu as du réseau.')).toEqual({ title: 'Pas de connexion.', detail: 'Réessaie dès que tu as du réseau.' });
    expect(splitMessage('Un seul message')).toEqual({ title: 'Un seul message', detail: '' });
  });

  it('inscription : titre, sous-titre, « Voir », aide du mot de passe, « J’ai déjà un compte »', async () => {
    mount(fake());
    expect(await screen.findByText('Crée ton compte')).toBeTruthy();
    expect(screen.getByText('Pour garder tes séances, même si tu changes de téléphone.')).toBeTruthy();
    typeIn('Mot de passe', 'abc');
    expect(screen.getByText(/il en manque 5/)).toBeTruthy();
    fireEvent.click(screen.getByText('Voir'));
    expect((screen.getByLabelText('Mot de passe') as HTMLInputElement).type).toBe('text');
    expect(screen.getByText('J’ai déjà un compte')).toBeTruthy();
  });

  it('« En savoir plus » ouvre une feuille (pas une page) et garde les champs', async () => {
    mount(fake());
    await screen.findByText('Crée ton compte');
    typeIn('Adresse e-mail', 'lea@exemple.fr');
    fireEvent.click(screen.getByText('En savoir plus'));
    expect(await screen.findByText('Tes données, en bref')).toBeTruthy();
    expect((screen.getByLabelText('Adresse e-mail') as HTMLInputElement).value).toBe('lea@exemple.fr');
  });

  it('erreur réseau : titre et sous-ligne séparés', async () => {
    mount(fake({ signUp: async () => ({ ok: false, message: 'Pas de connexion. Réessaie dès que tu as du réseau.' }) }));
    await screen.findByText('Crée ton compte');
    typeIn('Adresse e-mail', 'lea@exemple.fr');
    typeIn('Mot de passe', 'motdepasse1');
    fireEvent.click(screen.getByRole('checkbox', { name: 'J’accepte' }));
    fireEvent.click(screen.getByText('Continuer'));
    expect(await screen.findByText('Pas de connexion.')).toBeTruthy();
    expect(screen.getByText('Réessaie dès que tu as du réseau.')).toBeTruthy();
  });

  it('code : six cases, e-mail affiché, « Confirmer » fermé tant que le code est incomplet', async () => {
    mount(fake());
    await screen.findByText('Crée ton compte');
    typeIn('Adresse e-mail', 'lea@exemple.fr');
    typeIn('Mot de passe', 'motdepasse1');
    fireEvent.click(screen.getByRole('checkbox', { name: 'J’accepte' }));
    fireEvent.click(screen.getByText('Continuer'));
    expect(await screen.findByText('Regarde tes e-mails')).toBeTruthy();
    expect(screen.getByText('lea@exemple.fr')).toBeTruthy();
    expect((screen.getByText('Confirmer').closest('button') as HTMLButtonElement).disabled).toBe(true);
    typeIn('Code à 6 chiffres reçu par e-mail', '481902');
    await waitFor(() => expect((screen.getByText('Confirmer').closest('button') as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByText(/Rien reçu/)).toBeTruthy();
  });

  it('connexion : « Content de te revoir », mot de passe oublié, créer un compte', async () => {
    mount(fake(), { initialView: 'login' });
    expect(await screen.findByText('Content de te revoir')).toBeTruthy();
    expect(screen.getByText('Mot de passe oublié ?')).toBeTruthy();
    expect(screen.getByText('Créer un compte')).toBeTruthy();
    expect(screen.getByText('Se connecter')).toBeTruthy();
  });
});
