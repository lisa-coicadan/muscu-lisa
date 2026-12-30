import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AccountFlow from './AccountFlow';
import { splitMessage } from './OnboardingAccount';
import { TEAM_SEES, type CloudAccountService } from '@/lib/cloudSync/account';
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
  it('connexion : « Pas de compte ? » appelle onNoAccount au lieu d’ouvrir la création de compte', async () => {
    const onNoAccount = vi.fn();
    mount(fake(), { initialView: 'login', onNoAccount });
    fireEvent.click(await screen.findByText('Créer un compte'));
    expect(onNoAccount).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Recevoir mon code')).toBeNull();
  });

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
    expect(fireEvent.mouseDown(screen.getByText('Voir'))).toBe(false); // le champ garde le focus (clavier iPhone)
    expect(fireEvent.touchEnd(screen.getByText('Voir'))).toBe(false); // un toucher bascule sans passer par le clic (iPhone)
    fireEvent.touchEnd(screen.getByText('Masquer'));
    // Le champ est reconstruit à chaque bascule (iPhone : un mot de passe fort rempli par le téléphone restait en points)
    const avant = document.querySelector('input[autocomplete="new-password"]');
    fireEvent.click(screen.getByText('Voir'));
    expect(document.querySelector('input[type="text"][autocomplete="off"]')).not.toBe(avant);
    fireEvent.click(screen.getByText('Masquer'));
    expect(screen.getByText('Voir').closest('label')).toBeNull();
    fireEvent.click(screen.getByText('Voir'));
    expect((screen.getByLabelText('Mot de passe') as HTMLInputElement).type).toBe('text');
    expect(screen.getByText('J’ai déjà un compte')).toBeTruthy();
  });

  it('« En savoir plus » ouvre une feuille (pas une page) et garde les champs', async () => {
    mount(fake());
    await screen.findByText('Crée ton compte');
    typeIn('Adresse e-mail', 'lea@exemple.fr');
    expect(screen.getAllByRole('checkbox')).toHaveLength(1); // une seule case
    fireEvent.click(screen.getByText('En savoir plus'));
    expect(screen.getByText('J\'accepte que mes séances et mon poids soient enregistrés pour faire fonctionner l\'app.')).toBeTruthy();
    expect(screen.getByText(/tu confirmes avoir 15 ans ou plus/)).toBeTruthy();
    expect(await screen.findByText('Tes données, en bref')).toBeTruthy();
    expect(screen.getByText('Tes séances et tes réglages sont enregistrés en ligne, dans l’Union européenne.')).toBeTruthy();
    expect(screen.getByText('Tes amis peuvent voir tes séances.')).toBeTruthy();
    expect(screen.getByRole('dialog').textContent).toContain(TEAM_SEES); // le journal d'activité est annoncé avant de créer le compte
    // Monte à l'ouverture, redescend à la fermeture ; et personne n'est nommé.
    const sheet = screen.getByRole('dialog');
    expect(sheet.className).toContain('data-[state=open]:slide-in-from-bottom');
    expect(sheet.className).toContain('data-[state=closed]:slide-out-to-bottom');
    expect(sheet.textContent).not.toContain('Lisa');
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
    expect(screen.getByText('Regarde dans tes courriers indésirables.')).toBeTruthy();
    typeIn('Code à 6 chiffres reçu par e-mail', '481902');
    await waitFor(() => expect((screen.getByText('Confirmer').closest('button') as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByText(/Rien reçu/)).toBeTruthy();
  });

  it('connexion : « Re-bonjour ! », mot de passe oublié, créer un compte', async () => {
    mount(fake(), { initialView: 'login' });
    expect(await screen.findByText('Re-bonjour !')).toBeTruthy();
    expect(screen.getByText('Mot de passe oublié ?')).toBeTruthy();
    expect(screen.getByText('Créer un compte')).toBeTruthy();
    expect(screen.getByText('Se connecter')).toBeTruthy();
  });

  const toCode = async (svc: CloudAccountService) => {
    mount(svc);
    await screen.findByText('Crée ton compte');
    typeIn('Adresse e-mail', 'lea@exemple.fr');
    typeIn('Mot de passe', 'motdepasse1');
    fireEvent.click(screen.getByRole('checkbox', { name: 'J’accepte' }));
    fireEvent.click(screen.getByText('Continuer'));
    await screen.findByText('Regarde tes e-mails');
  };

  it('« Changer d’adresse » demande confirmation, et on peut garder l’adresse', async () => {
    await toCode(fake());
    fireEvent.click(screen.getByText('Changer d’adresse'));
    expect(await screen.findByText('Changer d’adresse e-mail ?')).toBeTruthy();
    fireEvent.click(screen.getByText('Garder cette adresse'));
    await waitFor(() => expect(screen.queryByText('Changer d’adresse e-mail ?')).toBeNull());
    expect(screen.getByText('Regarde tes e-mails')).toBeTruthy();
  });

  it('revenir à l’inscription après l’envoi du code ne redemande pas de code (pas de « trop de demandes »)', async () => {
    const signUp = vi.fn(async () => ({ ok: true, value: { needsCode: true } }));
    await toCode(fake({ signUp }));
    fireEvent.click(screen.getByText('Changer d’adresse'));
    fireEvent.click(await screen.findByRole('button', { name: 'Changer d’adresse' }));
    await screen.findByText('Crée ton compte');
    fireEvent.click(screen.getByText('Continuer'));
    expect(await screen.findByText('Regarde tes e-mails')).toBeTruthy();
    expect(signUp).toHaveBeenCalledTimes(1);
  });

  it('« Rien reçu ? » n’est pas cliquable pendant le compte à rebours', async () => {
    await toCode(fake());
    expect(screen.queryByRole('button', { name: 'Rien reçu ?' })).toBeNull();
    expect(screen.getByText(/Renvoyer dans (1:00|0:)/)).toBeTruthy();
    expect(screen.getByText('Rien reçu ?').className).toContain('idle'); // gris tant que le chrono tourne
  });
});
