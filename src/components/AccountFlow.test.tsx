import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import FriendsTab from './AccountFlow';
import { CONSENT_TEXT, type CloudAccountService } from '@/lib/cloudSync/account';
import { DEFAULT_APP_DATA, type AppData } from '@/lib/types';

const okSync = (n: number) => ({
  status: 'ok' as const, sent: { sessions: n, cardio: 0, settings: true }, deleted: { sessions: 0, cardio: 0 },
  guards: [], duplicates: { sessions: [], cardio: [] }, invalid: { sessions: 0, cardio: 0 },
  verification: { local: { sessions: n, cardio: 0 }, remote: { sessions: n, cardio: 0 }, match: true },
});

function fakeService(over: Record<string, unknown> = {}): CloudAccountService {
  const ok = async () => ({ ok: true as const, value: undefined });
  return {
    getSession: async () => null,
    onSessionChange: () => () => {},
    signUp: async () => ({ ok: true, value: { needsCode: true } }),
    verifySignupCode: ok, resendSignupCode: ok, signIn: ok, requestPasswordReset: ok, verifyResetCode: ok,
    setNewPassword: ok, signOut: ok,
    getProfile: async () => ({ ok: true, value: null }),
    saveProfile: ok,
    sync: vi.fn(async () => okSync(2)),
    markImportCompleted: ok,
    lastSuccessfulSyncAt: () => null,
    deleteAccount: vi.fn(async () => ({ ok: true, value: undefined })),
    isAdmin: async () => false,
    adminListUsers: async () => ({ ok: true, value: [] }),
    ...over,
  } as CloudAccountService;
}

const dataWith = (n: number): AppData => ({
  ...DEFAULT_APP_DATA,
  sessions: Array.from({ length: n }, (_, i) => ({ id: `s${i}`, date: '2026-01-01', typeId: 't', typeName: 'T', exercises: [] })) as unknown as AppData['sessions'],
  cardioSessions: [],
});

const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));

// jsdom n'a pas ResizeObserver, dont la case à cocher (Radix) a besoin.
class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver ??= ResizeObserverStub;

beforeEach(() => localStorage.clear());

describe('parcours de compte', () => {
  it('sans configuration : garde l’écran « à venir » et n’appelle aucun service', () => {
    render(<FriendsTab data={dataWith(2)} available={false} />);
    expect(screen.getByText(/Onglet à venir/)).toBeInTheDocument();
  });

  it('mode démo : annonce que les comptes sont désactivés, aucun appel', () => {
    const svc = fakeService({ getSession: vi.fn(async () => null) });
    render(<FriendsTab data={dataWith(2)} isDemoMode service={svc} />);
    expect(screen.getByText(/mode démo/i)).toBeInTheDocument();
    expect(svc.getSession).not.toHaveBeenCalled();
  });

  it('accueil : annonce le nombre de séances et propose de créer un compte', async () => {
    render(<FriendsTab data={dataWith(2)} service={fakeService()} />);
    expect(await screen.findByText(/2 séances détectées/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Créer mon compte' })).toBeEnabled();
  });

  it('historique vide : « Créer mon compte » bloqué jusqu’à « Je commence de zéro »', async () => {
    render(<FriendsTab data={dataWith(0)} service={fakeService()} />);
    expect(await screen.findByText(/Importe d’abord ton historique/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Créer mon compte' })).toBeDisabled();
    click('Je commence de zéro');
    expect(screen.getByRole('button', { name: 'Créer mon compte' })).toBeEnabled();
  });

  it('inscription : le consentement est obligatoire, rien n’est envoyé sans', async () => {
    const svc = fakeService({ signUp: vi.fn(async () => ({ ok: true, value: { needsCode: true } })) });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    await screen.findByText(/2 séances détectées/);
    click('Créer mon compte');
    type('Adresse e-mail', 'marie.dupont@example.com');
    expect((screen.getByLabelText('Pseudo') as HTMLInputElement).value).toBe('Marie Dupont');
    type(/Mot de passe/, 'motdepasse1');
    expect(screen.getByLabelText(CONSENT_TEXT)).toHaveAttribute('aria-checked', 'false');
    click('Recevoir mon code');
    expect(await screen.findAllByText('Obligatoire pour créer un compte.')).toHaveLength(1);
    expect(svc.signUp).not.toHaveBeenCalled();
  });

  it('« En savoir plus » ouvre la page données personnelles et ramène à l’inscription', async () => {
    render(<FriendsTab data={dataWith(2)} service={fakeService()} />);
    await screen.findByText(/2 séances détectées/);
    click('Créer mon compte');
    type('Adresse e-mail', 'marie@example.com');
    click('En savoir plus');
    expect(screen.getByText('Tes données personnelles')).toBeInTheDocument();
    click('Retour');
    expect((screen.getByLabelText('Adresse e-mail') as HTMLInputElement).value).toBe('marie@example.com');
  });

  it('inscription complète : code, profil avec consentement, envoi vérifié, « N séances sauvegardées »', async () => {
    const svc = fakeService({
      signUp: vi.fn(async () => ({ ok: true, value: { needsCode: true } })),
      verifySignupCode: vi.fn(async () => ({ ok: true, value: undefined })),
      getSession: vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ userId: 'u1', email: 'marie@example.com' }),
      saveProfile: vi.fn(async () => ({ ok: true, value: undefined })),
      markImportCompleted: vi.fn(async () => ({ ok: true, value: undefined })),
    });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    await screen.findByText(/2 séances détectées/);
    click('Créer mon compte');
    type('Adresse e-mail', 'marie@example.com');
    type(/Mot de passe/, 'motdepasse1');
    fireEvent.click(screen.getByLabelText(CONSENT_TEXT));
    click('Recevoir mon code');
    await screen.findByText(/Nous avons envoyé un code/);
    expect(svc.signUp).toHaveBeenCalledWith('marie@example.com', 'motdepasse1', 'Marie');
    type(/Code à 6 chiffres/, '123456');
    click('Valider');
    await screen.findByRole('button', { name: 'Envoyer mon historique' });
    expect(svc.saveProfile).toHaveBeenCalledWith({ pseudo: 'Marie', declaredSessionCount: 2 });
    click('Envoyer mon historique');
    expect(await screen.findByText(/2 séances sauvegardées/)).toBeInTheDocument();
    expect(svc.markImportCompleted).toHaveBeenCalledWith(2);
  });

  it('envoi dont la vérification ne correspond pas : pas de « sauvegardées », bouton Réessayer, fin d’import non enregistrée', async () => {
    const bad = { ...okSync(2), verification: { local: { sessions: 2, cardio: 0 }, remote: { sessions: 1, cardio: 0 }, match: false } };
    const svc = fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'A', importCompletedAt: null, lastSyncAt: null, consentVersion: '2026-12-v2' } }),
      sync: vi.fn(async () => bad), markImportCompleted: vi.fn(async () => ({ ok: true, value: undefined })),
    });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    click(await screen.findByRole('button', { name: 'Envoyer mon historique' }).then(() => 'Envoyer mon historique'));
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
    expect(screen.queryByText(/sauvegardées/)).not.toBeInTheDocument();
    expect(svc.markImportCompleted).not.toHaveBeenCalled();
  });

  it('connexion avec un profil sans consentement : demande pseudo + consentements', async () => {
    const svc = fakeService({
      signIn: vi.fn(async () => ({ ok: true, value: undefined })),
      getSession: vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: null }),
    });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    await screen.findByText(/2 séances détectées/);
    click('J’ai déjà un compte');
    type('Adresse e-mail', 'a@b.fr');
    type('Mot de passe', 'motdepasse1');
    click('Me connecter');
    expect(await screen.findByText('Termine ton profil')).toBeInTheDocument();
  });

  it('mauvais mot de passe : affiche le message en français', async () => {
    const svc = fakeService({ signIn: async () => ({ ok: false, message: 'E-mail ou mot de passe incorrect.' }) });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    await screen.findByText(/2 séances détectées/);
    click('J’ai déjà un compte');
    type('Adresse e-mail', 'a@b.fr');
    type('Mot de passe', 'faux');
    click('Me connecter');
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou mot de passe incorrect.');
  });

  it('compte actif : affiche pseudo, dernière sauvegarde, « Sauvegarder maintenant » et « Me déconnecter » ; pas de bouton mort', async () => {
    const svc = fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'Léa', importCompletedAt: '2026-12-03T10:00:00Z', lastSyncAt: '2026-12-03T10:00:00Z', consentVersion: '2026-12-v2' } }),
    });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    expect(await screen.findByText('Léa')).toBeInTheDocument();
    click('Sauvegarder maintenant');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Sauvegarde à jour.'));
    expect(screen.queryByRole('button', { name: /télécharger/i })).not.toBeInTheDocument();
    click('Me déconnecter');
    expect(await screen.findByRole('button', { name: 'Créer mon compte' })).toBeInTheDocument();
  });

  it('sauvegarde bloquée par le garde-fou : le dit clairement', async () => {
    const svc = fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'Léa', importCompletedAt: '2026-12-03T10:00:00Z', lastSyncAt: null, consentVersion: '2026-12-v2' } }),
      sync: async () => ({ ...okSync(0), status: 'blocked-guard' as const }),
    });
    render(<FriendsTab data={dataWith(0)} service={svc} />);
    await screen.findByText('Léa');
    click('Sauvegarder maintenant');
    expect(await screen.findByRole('alert')).toHaveTextContent(/n’a pas été modifiée/);
  });

  it('envoi différé : à la connexion rien ne part, l’accueil est prévenu ; l’envoi démarre quand uploadNow passe à vrai', async () => {
    const onReady = vi.fn();
    const svc = fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'A', importCompletedAt: null, lastSyncAt: null, consentVersion: '2026-12-v2' } }),
      markImportCompleted: vi.fn(async () => ({ ok: true, value: undefined })),
    });
    const props = { data: dataWith(2), service: svc, deferUpload: true, onAccountReady: onReady };
    const { container, rerender } = render(<FriendsTab {...props} />);
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    expect(svc.sync).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
    rerender(<FriendsTab {...props} uploadNow />);
    expect(await screen.findByText(/2 séances sauvegardées/)).toBeInTheDocument();
    expect(svc.sync).toHaveBeenCalledTimes(1);
  });

  it('accueil (envoi différé) : « Créer mon compte » reste actif sur un téléphone vide, et rien ne part tant qu’il n’y a aucune séance', async () => {
    const svc = fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'A', importCompletedAt: null, lastSyncAt: null, consentVersion: '2026-12-v2' } }),
    });
    const { rerender } = render(<FriendsTab data={dataWith(0)} service={fakeService()} deferUpload />);
    expect(await screen.findByRole('button', { name: 'Créer mon compte' })).toBeEnabled();
    expect(screen.queryByText(/Je commence de zéro/)).not.toBeInTheDocument();
    rerender(<FriendsTab data={dataWith(0)} service={svc} deferUpload uploadNow />);
    await new Promise((r) => setTimeout(r, 20));
    expect(svc.sync).not.toHaveBeenCalled();
  });

  const signedIn = (over: Record<string, unknown> = {}) => fakeService({
    getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
    getProfile: async () => ({ ok: true, value: { pseudo: 'Léa', importCompletedAt: '2026-12-03T10:00:00Z', lastSyncAt: null, consentVersion: '2026-12-v2' } }),
    ...over,
  });

  it('suppression du compte : texte honnête, confirmation, puis retour à l’accueil', async () => {
    const svc = signedIn();
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    await screen.findByText('Léa');
    click('Supprimer mon compte');
    expect(screen.getByText(/copies techniques/)).toBeInTheDocument();
    expect(screen.queryByText(/tout est effacé immédiatement/i)).not.toBeInTheDocument();
    expect(svc.deleteAccount).not.toHaveBeenCalled();
    click('Supprimer définitivement mon compte');
    expect(await screen.findByRole('button', { name: 'Créer mon compte' })).toBeInTheDocument();
    expect(svc.deleteAccount).toHaveBeenCalledTimes(1);
  });

  it('annuler la suppression ne supprime rien', async () => {
    const svc = signedIn();
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    await screen.findByText('Léa');
    click('Supprimer mon compte');
    click('Annuler');
    expect(await screen.findByText('Léa')).toBeInTheDocument();
    expect(svc.deleteAccount).not.toHaveBeenCalled();
  });

  it('espace admin : visible seulement pour une administratrice, avec e-mail et séances sans contenu', async () => {
    const plain = signedIn();
    const { unmount } = render(<FriendsTab data={dataWith(2)} service={plain} />);
    await screen.findByText('Léa');
    expect(screen.queryByRole('button', { name: 'Espace admin' })).not.toBeInTheDocument();
    unmount();
    const svc = signedIn({
      isAdmin: async () => true,
      adminListUsers: async () => ({ ok: true, value: [{ userId: 'u2', email: 'ami@ex.fr', pseudo: 'Ami', createdAt: '2026-12-01T10:00:00Z', importCompletedAt: '2026-12-01T10:05:00Z', lastSyncAt: '2026-12-02T10:00:00Z', declaredSessionCount: 5, cloudSessionCount: 5 }] }),
    });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    expect(await screen.findByText(/Ami — sauvegarde à jour/)).toBeInTheDocument();
    expect(screen.getByText('ami@ex.fr')).toBeInTheDocument();
  });
});
