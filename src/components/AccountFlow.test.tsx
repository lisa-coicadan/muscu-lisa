import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import FriendsTab from './AccountFlow';
import { CONSENT_TEXT, TEAM_SEES, type CloudAccountService } from '@/lib/cloudSync/account';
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
    adminUsageStats: async () => ({ ok: false, message: 'indisponible' }),
    adminErrorLog: async () => ({ ok: false, message: 'indisponible' }),
    reportError: async () => ({ ok: true, value: undefined }),
    readCloud: vi.fn(async () => ({ ok: true, value: dataWith(2) })),
    checkAllSent: async () => ({ ok: true as const, value: undefined }), pullAtStartup: async () => ({ kind: 'skipped' as const, reason: 'identical' as const }),
    listSnapshots: async () => ({ ok: true, value: [] }),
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
    expect((screen.getByLabelText('Pseudo') as HTMLInputElement).value).toBe('marie.dupont');
    type(/Mot de passe/, 'motdepasse1');
    expect(screen.getByLabelText(CONSENT_TEXT)).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText(/tu confirmes avoir 15 ans ou plus/)).toBeInTheDocument();
    click('Recevoir mon code');
    expect(await screen.findAllByText('Coche la case pour continuer.')).toHaveLength(1);
    expect(svc.signUp).not.toHaveBeenCalled();
  });

  it('« En savoir plus » ouvre la page données personnelles et ramène à l’inscription', async () => {
    render(<FriendsTab data={dataWith(2)} service={fakeService()} />);
    await screen.findByText(/2 séances détectées/);
    click('Créer mon compte');
    type('Adresse e-mail', 'marie@example.com');
    click('En savoir plus');
    expect(screen.getByText('Tes données personnelles')).toBeInTheDocument();
    // Le compte fait foi et la suppression existe : plus de texte dépassé.
    expect(screen.getByText(/Ton compte fait référence/)).toBeInTheDocument();
    expect(screen.getByText(`${TEAM_SEES} Tes amis voient tes séances, tes objectifs, tes totaux, tes épingles et les jours de tes séances prévues (tu peux les masquer). Ils voient aussi ton genre et si ton gabarit est plus grand ou plus petit que le leur. Ton poids n’est jamais affiché, mais il peut se deviner à peu près avec les comparaisons. Ni l’équipe ni tes amis ne voient ce que tu écris dans tes notes, ton ressenti, ton RPE ou tes pesées.`)).toBeInTheDocument();
    expect(screen.queryByText(/téléphone reste la référence|bientôt dans l’app/)).not.toBeInTheDocument();
    click('Retour');
    expect((screen.getByLabelText('Adresse e-mail') as HTMLInputElement).value).toBe('marie@example.com');
  });

  it('dans « Moi » (page intégrée), la page données personnelles n’a pas de bouton Retour : la flèche du haut revient', async () => {
    render(<FriendsTab embedded data={dataWith(2)} service={fakeService()} />);
    await screen.findByText(/2 séances détectées/);
    click('Créer mon compte');
    click('En savoir plus');
    expect(screen.getByText('Tes données personnelles')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retour' })).not.toBeInTheDocument();
  });

  it('inscription complète : code, profil avec consentement, envoi vérifié, « N séances sauvegardées »', async () => {
    const svc = fakeService({
      signUp: vi.fn(async () => ({ ok: true, value: { needsCode: true } })),
      verifySignupCode: vi.fn(async () => ({ ok: true, value: undefined })),
      getSession: vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ userId: 'u1', email: 'marie@example.com' }),
      saveProfile: vi.fn(async () => ({ ok: true, value: undefined })),
      markImportCompleted: vi.fn(async () => ({ ok: true, value: undefined })),
    });
    const created = vi.fn();
    render(<FriendsTab data={dataWith(2)} service={svc} onCreated={created} />);
    await screen.findByText(/2 séances détectées/);
    click('Créer mon compte');
    type('Adresse e-mail', 'marie@example.com');
    type(/Mot de passe/, 'motdepasse1');
    fireEvent.click(screen.getByLabelText(CONSENT_TEXT));
    click('Recevoir mon code');
    await screen.findByText(/Nous avons envoyé un code/);
    expect(svc.signUp).toHaveBeenCalledWith('marie@example.com', 'motdepasse1', 'marie');
    type(/Code à 6 chiffres/, '123456');
    click('Valider');
    // L'envoi part tout seul : aucun bouton à toucher.
    expect(await screen.findByText(/2 séances sauvegardées/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Envoyer mon historique' })).not.toBeInTheDocument();
    expect(svc.saveProfile).toHaveBeenCalledWith({ pseudo: 'marie', declaredSessionCount: 2 });
    expect(svc.markImportCompleted).toHaveBeenCalledWith(2);
    expect(created).toHaveBeenCalledTimes(1);
  });

  const fillSignup = async () => {
    await screen.findByText(/2 séances détectées/);
    click('Créer mon compte');
    type('Adresse e-mail', 'marie@example.com');
    type(/Mot de passe/, 'motdepasse1');
    fireEvent.click(screen.getByLabelText(CONSENT_TEXT));
    click('Recevoir mon code');
  };
  it('pseudo déjà pris : bloqué avant l’envoi du code, puis accepté avec un autre', async () => {
    const svc = fakeService({ signUp: vi.fn(async () => ({ ok: true, value: { needsCode: true } })), pseudoAvailable: vi.fn(async (p: string) => p !== 'marie') });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    await fillSignup();
    expect(await screen.findByText('Ce pseudo est déjà pris. Choisis-en un autre. Si c’est ton compte, connecte-toi.')).toBeInTheDocument();
    expect(svc.signUp).not.toHaveBeenCalled();
    type(/^Pseudo/, 'Marie D');
    click('Recevoir mon code');
    expect(await screen.findByText('Pas d’espace dans le pseudo : essaie marie.d ou marie_d.')).toBeInTheDocument();
    expect(svc.signUp).not.toHaveBeenCalled();
    type(/^Pseudo/, 'Marie.D');
    click('Recevoir mon code');
    expect(await screen.findByText(/Nous avons envoyé un code/)).toBeInTheDocument();
  });

  it('sous le pseudo : les règles, ce qui ne va pas, déjà pris ou disponible', async () => {
    const pseudoAvailable = vi.fn(async (p: string) => (p === 'panne' ? null : p !== 'alice'));
    render(<FriendsTab data={dataWith(2)} service={fakeService({ pseudoAvailable })} />);
    await screen.findByText(/2 séances détectées/);
    click('Créer mon compte');
    expect(screen.queryByText(/^3 à 30 caractères/)).toBeNull();
    type(/^Pseudo/, 'Al');
    expect(screen.getByText(/^3 à 30 caractères/)).toBeInTheDocument();
    expect((screen.getByLabelText(/^Pseudo/) as HTMLInputElement).value).toBe('al');
    expect(screen.getByText('3 caractères minimum.')).toBeInTheDocument();
    type(/^Pseudo/, 'Alice');
    expect(await screen.findByText('Ce pseudo est déjà pris. Choisis-en un autre.')).toBeInTheDocument();
    expect(screen.queryByText(/^3 à 30 caractères/)).toBeNull();
    type(/^Pseudo/, 'alice.m');
    expect(await screen.findByText('Disponible')).toBeInTheDocument();
    expect(screen.queryByText(/^3 à 30 caractères/)).toBeNull();
    type(/^Pseudo/, 'panne');
    await waitFor(() => expect(pseudoAvailable).toHaveBeenCalledWith('panne'));
    expect(screen.queryByText('Disponible')).toBeNull();
    expect(pseudoAvailable).not.toHaveBeenCalledWith('al');
  });

  it('ancien compte dont le pseudo a un espace : il termine son profil sans devoir en changer', async () => {
    const svc = fakeService({
      getSession: vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ userId: 'u1', email: 'marie@example.com' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'Marie Dupont', importCompletedAt: null, lastSyncAt: null, consentVersion: null } }),
      saveProfile: vi.fn(async () => ({ ok: true, value: undefined })),
    });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    await screen.findByText(/2 séances détectées/);
    click('J’ai déjà un compte');
    type('Adresse e-mail', 'marie@example.com');
    type(/Mot de passe/, 'motdepasse1');
    click('Me connecter');
    await screen.findByText('Termine ton profil');
    fireEvent.click(screen.getByLabelText(CONSENT_TEXT));
    click('Continuer');
    expect(await screen.findByText(/2 séances sauvegardées/)).toBeInTheDocument();
    expect(svc.saveProfile).toHaveBeenCalledWith({ pseudo: 'Marie Dupont', declaredSessionCount: 2 });
  });

  it('pseudo pris pendant l’attente du code : on demande un autre pseudo, en disant pourquoi', async () => {
    const svc = fakeService({
      getSession: vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ userId: 'u1', email: 'marie@example.com' }),
      pseudoAvailable: async () => true,
      saveProfile: vi.fn(async (p: { pseudo: string }) => (p.pseudo === 'marie' ? { ok: false, message: 'Ce pseudo est déjà pris. Choisis-en un autre.' } : { ok: true, value: undefined })),
    });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    await fillSignup();
    await screen.findByText(/Nous avons envoyé un code/);
    type(/Code à 6 chiffres/, '123456');
    click('Valider');
    expect(await screen.findByText('Termine ton profil')).toBeInTheDocument();
    expect(screen.getByText('Ce pseudo est déjà pris. Choisis-en un autre.')).toBeInTheDocument();
    type(/^Pseudo/, 'Marie_D');
    click('Continuer');
    expect(await screen.findByText(/2 séances sauvegardées/)).toBeInTheDocument();
  });

  it('envoi dont la vérification ne correspond pas : pas de « sauvegardées », bouton Réessayer, fin d’import non enregistrée', async () => {
    const bad = { ...okSync(2), verification: { local: { sessions: 2, cardio: 0 }, remote: { sessions: 1, cardio: 0 }, match: false } };
    const svc = fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'A', importCompletedAt: null, lastSyncAt: null, consentVersion: '2026-12-v2' } }),
      sync: vi.fn(async () => bad), markImportCompleted: vi.fn(async () => ({ ok: true, value: undefined })),
    });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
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
    const created = vi.fn();
    render(<FriendsTab data={dataWith(2)} service={svc} onCreated={created} />);
    await screen.findByText(/2 séances détectées/);
    click('J’ai déjà un compte');
    type('Adresse e-mail', 'a@b.fr');
    type('Mot de passe', 'motdepasse1');
    click('Me connecter');
    expect(await screen.findByText('Termine ton profil')).toBeInTheDocument();
    expect(created).not.toHaveBeenCalled(); // se connecter n'est pas créer : l'invitation demandera confirmation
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

  it('dans « Moi » : Mon compte (e-mail, mot de passe), Sauvegarde avec son état, une icône sur chaque ligne', async () => {
    const reset = vi.fn(async () => ({ ok: true as const, value: undefined }));
    const svc = fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'Léa', importCompletedAt: '2026-12-03T10:00:00Z', lastSyncAt: '2026-12-03T10:00:00Z', consentVersion: '2026-12-v2' } }),
      requestPasswordReset: reset,
    });
    const onAdvanced = vi.fn();
    render(<FriendsTab embedded meLayout onAdvanced={onAdvanced} data={dataWith(2)} service={svc} />);
    expect(await screen.findByText('Adresse e-mail')).toBeInTheDocument();
    expect(screen.getByText('a@b.fr')).toBeInTheDocument();
    // La carte « Tout est sauvegardé » n'est plus sur cette page : elle est dans « Sauvegarde ».
    expect(screen.queryByText('Sauvegarder maintenant')).not.toBeInTheDocument();
    // Décision du 18/12 : une icône sur CHAQUE ligne (pastille arrondie), une couleur par groupe.
    for (const name of [/^Mot de passe/, 'Mes données personnelles', /^Sauvegarde et mise à jour/]) {
      expect(screen.getByRole('button', { name }).querySelector('span[aria-hidden="true"].rounded-lg svg')).not.toBeNull();
    }
    expect(screen.queryByRole('button', { name: /^Mise à jour/ })).not.toBeInTheDocument();
    click(/^Sauvegarde et mise à jour/);
    expect(await screen.findByText('Sauvegarder maintenant')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Forcer la mise à jour' })).toBeInTheDocument();
    expect(screen.getByTestId('app-version')).toBeInTheDocument();
    expect(screen.getByText('Dernière sauvegarde')).toBeInTheDocument();
  });

  it('« Forcer la mise à jour » sans réseau : le dit, et n’efface rien', async () => {
    vi.stubGlobal('fetch', async () => { throw new Error('hors ligne'); });
    try {
      render(<FriendsTab embedded meLayout onAdvanced={vi.fn()} data={dataWith(2)} service={signedIn()} />);
      await screen.findByText('Adresse e-mail');
      click(/^Sauvegarde et mise à jour/);
      fireEvent.click(await screen.findByRole('button', { name: 'Forcer la mise à jour' }));
      const buttons = await screen.findAllByRole('button', { name: 'Forcer la mise à jour' });
      fireEvent.click(buttons[buttons.length - 1]);
      expect(await screen.findByText(/rien n’a été effacé/)).toBeInTheDocument();
    } finally { vi.unstubAllGlobals(); }
  });

  it('dans « Moi » : « Mot de passe » ouvre d’abord « Tu as oublié ton mot de passe ? », puis envoie un code à l’adresse du compte', async () => {
    const reset = vi.fn(async () => ({ ok: true as const, value: undefined }));
    const svc = fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'Léa', importCompletedAt: '2026-12-03T10:00:00Z', lastSyncAt: '2026-12-03T10:00:00Z', consentVersion: '2026-12-v2' } }),
      requestPasswordReset: reset,
    });
    render(<FriendsTab embedded meLayout data={dataWith(2)} service={svc} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Mot de passe/ }));
    // D'abord une page qui explique : aucun code n'est envoyé tant qu'on n'a pas touché « Recevoir un code ».
    expect(await screen.findByText('Tu as oublié ton mot de passe ?')).toBeInTheDocument();
    expect(screen.getByText(/a@b\.fr/)).toBeInTheDocument();
    expect(reset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Recevoir un code' }));
    await waitFor(() => expect(reset).toHaveBeenCalledWith('a@b.fr'));
    // Page du code, sans « Retour à la connexion » ni « Changer d'adresse ».
    expect(await screen.findByText('Entre ton code')).toBeInTheDocument();
    expect(screen.queryByText(/Retour à la connexion|Changer d’adresse/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retour' })).not.toBeInTheDocument();
  });

  describe('fermeture d’une sous-page du compte', () => {
    const open = async () => {
      let back: ((immediate?: boolean) => void) | null = null;
      const svc = fakeService({
        getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
        getProfile: async () => ({ ok: true, value: { pseudo: 'Léa', importCompletedAt: '2026-12-03T10:00:00Z', lastSyncAt: '2026-12-03T10:00:00Z', consentVersion: '2026-12-v2' } }),
        isAdmin: async () => true,
      });
      render(<FriendsTab embedded meLayout data={dataWith(2)} service={svc} onSubPage={(b) => { back = b; }} />);
      fireEvent.click(await screen.findByRole('button', { name: /^Mot de passe/ }));
      await screen.findByText('Tu as oublié ton mot de passe ?');
      return () => back!;
    };

    it('glissement du doigt : la page se ferme tout de suite, sans repartir une seconde fois', async () => {
      const getBack = await open();
      act(() => getBack()(true));
      expect(screen.queryByText('Tu as oublié ton mot de passe ?')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Mot de passe/ })).toBeInTheDocument();
    });

    it('flèche : la page repart vers la droite, puis se ferme', async () => {
      const getBack = await open();
      act(() => getBack()());
      // Pendant l'animation, la page est encore là et porte l'animation de départ.
      expect(screen.getByText('Tu as oublié ton mot de passe ?')).toBeInTheDocument();
      expect(document.querySelector('.animate-page-out')).not.toBeNull();
      await waitFor(() => expect(screen.queryByText('Tu as oublié ton mot de passe ?')).not.toBeInTheDocument(), { timeout: 1500 });
    });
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
    expect(await screen.findByRole('alert')).toHaveTextContent(/rien n’a été effacé en ligne/);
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
    expect(onReady).toHaveBeenCalledWith('A'); // le pseudo du compte, pour saluer à « C’est prêt »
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
    expect(screen.queryByText(/copies techniques/)).not.toBeInTheDocument();
    expect(screen.getByText(/effacés tout de suite/)).toBeInTheDocument();
    expect(screen.queryByText(/tout est effacé immédiatement/i)).not.toBeInTheDocument();
    expect(svc.deleteAccount).not.toHaveBeenCalled();
    click('Supprimer définitivement mon compte');
    expect(await screen.findByRole('button', { name: 'Créer mon compte' })).toBeInTheDocument();
    expect(svc.deleteAccount).toHaveBeenCalledTimes(1);
  });

  describe('depuis l’appli : le compte fait foi', () => {
    const inApp = (): AppData => ({ ...dataWith(2), setupComplete: true });
    const member = (over: Record<string, unknown> = {}) => fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'Léa', importCompletedAt: '2026-12-03T10:00:00Z', lastSyncAt: null, consentVersion: '2026-12-v4' } }),
      ...over,
    });

    it('se déconnecter : prévient, vérifie, déconnecte puis efface', async () => {
      const order: string[] = [];
      const svc = member({
        checkAllSent: async () => { order.push('vérifie'); return { ok: true, value: undefined }; },
        signOut: async () => { order.push('déconnecte'); return { ok: true, value: undefined }; },
      });
      render(<FriendsTab data={inApp()} service={svc} onLeft={() => order.push('efface')} />);
      await screen.findByText('Léa');
      click('Me déconnecter');
      expect(screen.queryByText(/effacé/)).not.toBeInTheDocument();
      expect(order).toEqual([]);
      click('Oui, me déconnecter');
      await waitFor(() => expect(order).toEqual(['vérifie', 'déconnecte', 'efface']));
    });

    it('session refusée par le serveur : écran de connexion, jamais une page de compte à moitié remplie', async () => {
      const onLeft = vi.fn();
      const svc = member({ getProfile: async () => ({ ok: false, message: 'Reconnecte-toi.', detail: 'Ta connexion a expiré.' }) });
      render(<FriendsTab data={inApp()} service={svc} onLeft={onLeft} />);
      expect(await screen.findByRole('button', { name: /connecter/i })).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('Reconnecte-toi.');
      expect(screen.queryByText(/Dernière sauvegarde/)).not.toBeInTheDocument();
      expect(onLeft).not.toHaveBeenCalled();
    });

    it('exporter et importer sont dans « Mon compte » ; l’import demande confirmation', async () => {
      const onSaveFile = vi.fn(async () => 'cancelled' as const); const onRestore = vi.fn();
      const muscleChoices = { 'machine tirage': { p: ['Dos'], s: [] } };
      render(<FriendsTab data={{ ...inApp(), muscleChoices }} service={member()} onSaveFile={onSaveFile} onRestore={onRestore} showImport />);
      await screen.findByText('Léa');
      click('Exporter mes données');
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Export annulé'));
      const file = new File([JSON.stringify({ sessions: [], workoutTypes: [] })], 'a.json', { type: 'application/json' });
      Object.defineProperty(file, 'text', { value: async () => JSON.stringify({ sessions: [], workoutTypes: [] }) });
      fireEvent.change(screen.getByLabelText('Fichier à importer'), { target: { files: [file] } });
      expect(await screen.findByText(/remplacera les données de ce téléphone/)).toBeInTheDocument();
      expect(onRestore).not.toHaveBeenCalled();
      click('Remplacer par ce fichier');
      expect(onRestore).toHaveBeenCalledTimes(1);
      expect(onRestore.mock.calls[0][0].muscleChoices).toEqual(muscleChoices); // exercices déjà classés : gardés
    });

    it('chez les amis (hors « Muscu DEV ») : export seulement, pas d’import', async () => {
      render(<FriendsTab data={inApp()} service={member()} showImport={false} />);
      await screen.findByText('Léa');
      expect(screen.getByRole('button', { name: 'Exporter mes données' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Importer un fichier' })).not.toBeInTheDocument();
    });

    it('tout n’est pas parti : le dit, ne déconnecte pas, n’efface rien', async () => {
      const signOut = vi.fn(); const onLeft = vi.fn();
      const svc = member({ checkAllSent: async () => ({ ok: false, message: 'Tout n’est pas encore dans ton compte : rien n’a été effacé.' }), signOut });
      render(<FriendsTab data={inApp()} service={svc} onLeft={onLeft} />);
      await screen.findByText('Léa');
      click('Me déconnecter');
      click('Oui, me déconnecter');
      expect(await screen.findByRole('alert')).toHaveTextContent('rien n’a été effacé');
      expect(signOut).not.toHaveBeenCalled();
      expect(onLeft).not.toHaveBeenCalled();
    });

    it('supprimer : propose de télécharger d’abord, puis efface le téléphone ; échec = rien d’effacé', async () => {
      const onLeft = vi.fn(); const onSaveFile = vi.fn();
      const failing = member({ deleteAccount: async () => ({ ok: false, message: 'Pas de connexion.' }) });
      const first = render(<FriendsTab data={inApp()} service={failing} onLeft={onLeft} onSaveFile={onSaveFile} />);
      await screen.findByText('Léa');
      click('Supprimer mon compte');
      expect(screen.getByText(/effacées aussi/)).toBeInTheDocument();
      click('Télécharger mes données d’abord');
      expect(onSaveFile).toHaveBeenCalledTimes(1);
      click('Supprimer définitivement mon compte');
      await screen.findByRole('alert');
      expect(onLeft).not.toHaveBeenCalled();
      first.unmount();
      render(<FriendsTab data={inApp()} service={member()} onLeft={onLeft} />);
      await screen.findByText('Léa');
      click('Supprimer mon compte');
      click('Supprimer définitivement mon compte');
      await waitFor(() => expect(onLeft).toHaveBeenCalledTimes(1));
    });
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

  // Espace admin : une personne telle que la renvoie admin_people (voir src/lib/adminPeople.ts).
  const adminPerson = (over: Record<string, unknown>) => ({
    userId: 'u', email: 'u@ex.fr', pseudo: 'U', createdAt: '2026-10-01T10:00:00Z', appVersion: '2.43', lastSeenAt: '2026-12-19T18:00:00Z',
    lastSyncAt: '2026-12-19T19:00:00Z', importCompletedAt: '2026-10-01T10:05:00Z', declaredSessionCount: null, sessionsTotal: 0, cardioTotal: 0,
    days: [], cardioDays: [],
    ...over,
  });
  const peopleData = () => ({ today: '2026-12-20', people: [
    adminPerson({ userId: 'm', pseudo: 'Marie', email: 'marie@ex.fr', sessionsTotal: 30, declaredSessionCount: 30,
      days: ['2026-12-19', '2026-12-12', '2026-12-05', '2026-11-28'].map((d) => ({ d })) }),
    adminPerson({ userId: 'p', pseudo: 'Paul', sessionsTotal: 8, declaredSessionCount: 8, days: [{ d: '2026-11-20' }] }),
    adminPerson({ userId: 'n', pseudo: 'Nina', createdAt: '2026-12-15T10:00:00Z', declaredSessionCount: 3, sessionsTotal: 1 }),
  ] });

  const usageData = () => ({
    accounts: 3, sessionsTotal: 39, cardioTotal: 0, tabs: [{ name: 'seance', views: 11, people: 2 }, { name: 'stats', views: 3, people: 1 }],
    screens: [{ name: 'summary', views: 4, people: 2 }], features: [{ name: 'feature_use', detail: 'warmup', count: 5, people: 1 }],
    exercises: [{ name: 'squat', sets: 18, people: 2 }], started: 5, saved: 4, abandoned: 1, unfinished: 0, drafted: 0,
  });

  it('espace admin : visible seulement pour une administratrice ; sans les détails, la liste des inscrits s’ouvre quand même', async () => {
    const plain = signedIn();
    const { unmount } = render(<FriendsTab data={dataWith(2)} service={plain} />);
    await screen.findByText('Léa');
    expect(screen.queryByRole('button', { name: 'Espace admin' })).not.toBeInTheDocument();
    unmount();
    const svc = signedIn({
      isAdmin: async () => true,
      adminListUsers: async () => ({ ok: true, value: [{ userId: 'u2', email: 'ami@ex.fr', pseudo: 'Ami', createdAt: '2026-12-01T10:00:00Z', importCompletedAt: '2026-12-01T10:05:00Z', lastSyncAt: '2026-12-02T10:00:00Z', declaredSessionCount: 5, cloudSessionCount: 5, appVersion: null, lastSeenAt: null }] }),
    });
    render(<FriendsTab data={dataWith(2)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    const list = await screen.findByRole('region', { name: 'Personnes' });
    expect(within(list).getByText('Ami')).toBeInTheDocument();
    expect(screen.getByText(/Détails indisponibles/)).toBeInTheDocument();
  });

  it('espace admin : coup d’œil, nouveaux inscrits, liste des personnes avec statut', async () => {
    const svc = signedIn({ isAdmin: async () => true, adminPeople: async () => ({ ok: true, value: peopleData() }) });
    render(<FriendsTab data={dataWith(1)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    const glance = await screen.findByRole('region', { name: 'En un coup d’œil' });
    expect(glance).toHaveTextContent('1actifs cette semaine');
    expect(glance).toHaveTextContent('1réguliers');
    expect(glance).toHaveTextContent('1décrochent');
    // version : un carré dans le coup d'œil, sa pop-up donne la version de chacun
    expect(glance).toHaveTextContent('3/3sur la dernière version');
    expect(glance).toHaveTextContent('1 sauvegarde à vérifier : détail tout en bas.');
    fireEvent.click(within(glance).getByRole('button', { name: /sur la dernière version/ }));
    const versions = within(within(screen.getByRole('dialog')).getByRole('list', { name: 'Personnes de la tuile' })).getAllByRole('listitem');
    expect(versions).toHaveLength(3);
    expect(versions[0]).toHaveTextContent('v2.43 · à jour');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // sauvegardes et erreurs en détail : tout en bas, après la liste des personnes
    const tech = screen.getByRole('group', { name: 'Technique' });
    expect(screen.getByRole('region', { name: 'Personnes' }).compareDocumentPosition(tech) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Nouveaux inscrits' })).toHaveTextContent('1cette semaine');
    const list = screen.getByRole('region', { name: 'Personnes' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((r) => r.querySelector('span span span')!.textContent)).toEqual(['Marie', 'Paul', 'Nina']);
    expect(rows[0]).toHaveTextContent('Régulier');
    expect(rows[0]).toHaveTextContent('dernière séance hier');
    expect(rows[0]).toHaveTextContent('v2.43');
    expect(list).not.toHaveTextContent(/Simple|Complet|ouvertures/); // ni réglage, ni détail d’usage par personne
    expect(rows[1]).toHaveTextContent('Décroche');
    expect(rows[2]).toHaveTextContent('Nouveau');
    // chaque tuile est touchable : une pop-up montre qui est derrière le chiffre, et pourquoi
    const names = () => within(list).getAllByRole('listitem').map((r) => r.querySelector('span span span')!.textContent);
    fireEvent.click(within(glance).getByRole('button', { name: /décrochent/ }));
    let popup = screen.getByRole('dialog');
    expect(popup).toHaveTextContent('1 décrochent');
    const inPopup = within(within(popup).getByRole('list', { name: 'Personnes de la tuile' })).getAllByRole('listitem');
    expect(inPopup).toHaveLength(1);
    expect(inPopup[0]).toHaveTextContent('Paul');
    expect(inPopup[0]).toHaveTextContent('dernière séance');
    // de la pop-up : filtrer toute la page sur ces personnes
    fireEvent.click(within(popup).getByRole('button', { name: 'Filtrer toute la page sur ces personnes' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(names()).toEqual(['Paul']);
    fireEvent.click(within(screen.getByRole('region', { name: 'Nouveaux inscrits' })).getByRole('button', { name: /cette semaine/ }));
    popup = screen.getByRole('dialog');
    expect(popup).toHaveTextContent('Nina');
    expect(popup).toHaveTextContent('inscrit');
    fireEvent.click(within(popup).getByRole('button', { name: 'Filtrer toute la page sur ces personnes' }));
    expect(names()).toEqual(['Nina']);
    expect(screen.getByText('Tuile choisie : Inscrits cette semaine')).toBeInTheDocument();
    fireEvent.click(within(list.parentElement!).getAllByRole('button', { name: 'Voir tout le monde' })[0]);
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    // de la pop-up : toucher une personne ouvre sa fiche
    fireEvent.click(within(glance).getByRole('button', { name: /séances sur 30 jours/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Marie/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Fiche de Marie' })).toBeInTheDocument();
  });

  it('espace admin : un seul filtre (statut) ; l’usage de l’app en totaux, sans aucun nom', async () => {
    const svc = signedIn({ isAdmin: async () => true, adminPeople: async () => ({ ok: true, value: peopleData() }), adminUsageStats: async () => ({ ok: true, value: usageData() }) });
    render(<FriendsTab data={dataWith(1)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    const list = await screen.findByRole('region', { name: 'Personnes' });
    for (const gone of ['Mode', 'Onglet ouvert', 'RPE', 'Exercice en Force']) expect(screen.queryByLabelText(gone)).not.toBeInTheDocument();
    const usage = screen.getByRole('region', { name: 'Utilisation' });
    expect(usage).toHaveTextContent('Menées au bout4 sur 5 (80 %)');
    expect(usage).toHaveTextContent('Stats3 fois (21 %) · 1 pers.');
    expect(usage).toHaveTextContent('Récap de fin de séance4 fois · 2 pers.');
    expect(usage).toHaveTextContent('Échauffement5 fois · 1 pers.');
    expect(usage).toHaveTextContent('Squat18 séries · 2 pers.');
    expect(usage).not.toHaveTextContent(/Marie|Paul|Nina|RPE/);
    fireEvent.change(screen.getByLabelText('Statut'), { target: { value: 'decroche' } });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText('Paul')).toBeInTheDocument();
    expect(screen.getByText('1 personne sur 3 correspond')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Statuts' })).toHaveTextContent('Calculés sur 1 personne');
    expect(usage).toHaveTextContent('Squat18 séries'); // les totaux ne se filtrent pas : on ne peut pas isoler quelqu’un
    fireEvent.change(screen.getByLabelText('Statut'), { target: { value: 'occasionnel' } });
    expect(within(list).getByText('Personne ne correspond.')).toBeInTheDocument();
    click('Effacer les filtres');
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
  });

  it('espace admin : fiche d’une personne (compte, séances, dernière ouverture) sans RPE, programmes, exercices ni réglages', async () => {
    const svc = signedIn({ isAdmin: async () => true, adminPeople: async () => ({ ok: true, value: peopleData() }), adminUsageStats: async () => ({ ok: true, value: usageData() }) });
    render(<FriendsTab data={dataWith(1)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    fireEvent.click(within(await screen.findByRole('region', { name: 'Personnes' })).getByRole('button', { name: /Marie/ }));
    const card = screen.getByRole('region', { name: 'Fiche de Marie' });
    expect(card).toHaveTextContent('marie@ex.fr');
    expect(card).toHaveTextContent('App : v2.43 · à jour');
    expect(card).toHaveTextContent('Séances sur 30 jours4');
    expect(card).toHaveTextContent('Séances au total30');
    expect(card).toHaveTextContent('Dernière séance19 décembre · hier');
    expect(card).toHaveTextContent(/Dernière ouverture de l’app(19|20) décembre/);
    expect(card).toHaveTextContent('Sauvegardesauvegarde à jour');
    expect(card).not.toHaveTextContent(/RPE|Programme|Exercice|Force|Mode|Durée|Séries|Onglet|Fonctions|Abandonnées|Habitude/);
    click('‹ Tout le monde');
    expect(screen.getByRole('region', { name: 'Personnes' })).toBeInTheDocument();
  });

  it('espace admin : journal d’une personne, lu seulement quand on le déroule, visite par visite avec l’heure', async () => {
    const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).toISOString();
    const events = [
      { at: at(27, 9, 0), name: 'app_open', detail: null, version: '2.43' },
      { at: at(28, 18, 2), name: 'app_open', detail: null, version: '2.44' },
      { at: at(28, 18, 3), name: 'session_start', detail: null, version: '2.44' },
      { at: at(28, 19, 6), name: 'session_saved', detail: null, version: '2.44' },
      { at: at(28, 19, 6), name: 'feature_use', detail: 'rpe', version: '2.44' },
      { at: at(28, 19, 7), name: 'tab_view', detail: 'stats', version: '2.44' },
    ];
    const adminPersonLog = vi.fn().mockResolvedValueOnce({ ok: false, message: 'x' }).mockResolvedValue({ ok: true, value: events });
    const svc = signedIn({ isAdmin: async () => true, adminPeople: async () => ({ ok: true, value: peopleData() }), adminPersonLog });
    render(<FriendsTab data={dataWith(1)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    fireEvent.click(within(await screen.findByRole('region', { name: 'Personnes' })).getByRole('button', { name: /Marie/ }));
    const log = screen.getByRole('group', { name: 'Journal' }) as HTMLDetailsElement;
    expect(adminPersonLog).not.toHaveBeenCalled();
    log.open = true;
    fireEvent(log, new Event('toggle'));
    expect(await within(log).findByText('Journal indisponible.')).toBeInTheDocument();
    click('Réessayer');
    expect(await within(log).findByText('lundi 28 décembre')).toBeInTheDocument();
    expect(adminPersonLog).toHaveBeenLastCalledWith('m');
    const visits = log.querySelectorAll('details');
    expect(visits).toHaveLength(2);
    expect(visits[0]).toHaveTextContent('18:02 à 19:07 · 5 actions · v2.44');
    expect(within(visits[0] as HTMLElement).getAllByRole('listitem', { hidden: true }).map((l) => l.textContent))
      .toEqual(['18:02Ouvre l’app', '18:03Commence une séance', '19:06Enregistre la séance', '19:06RPE noté', '19:07Onglet Stats']);
    expect(visits[1]).toHaveTextContent('dimanche 27 décembre09:00 · 1 action');
  });

  it('espace admin : liste triée par dernière ouverture de l’app, avec le temps écoulé', async () => {
    const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    const [marie, paul, nina] = peopleData().people;
    const people = [{ ...marie, lastSeenAt: ago(75) }, { ...paul, lastSeenAt: ago(2.5) }, { ...nina, lastSeenAt: null }];
    const svc = signedIn({ isAdmin: async () => true, adminPeople: async () => ({ ok: true, value: { today: '2026-12-20', people } }) });
    render(<FriendsTab data={dataWith(1)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    const rows = within(await screen.findByRole('region', { name: 'Personnes' })).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(/Paul.*App ouverte il y a 2 h/);
    expect(rows[1]).toHaveTextContent(/Marie.*App ouverte il y a 3 jours/);
    expect(rows[2]).toHaveTextContent(/Nina.*Aucune ouverture notée/);
  });

  it('espace admin : erreurs regroupées dans « Technique », exemple fictif réversible', async () => {
    const svc = signedIn({
      isAdmin: async () => true,
      adminPeople: async () => ({ ok: true, value: peopleData() }),
      adminErrorLog: async () => ({ ok: true, value: {
        total30d: 3,
        groups: [{ message: 'TypeError: x is undefined', times: 3, people: ['Marie'], lastSeen: '2026-12-17T10:00:00Z', versions: ['2.30.0'] }],
        recent: [],
      } }),
    });
    render(<FriendsTab data={dataWith(1)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    const errors = await screen.findByRole('region', { name: 'Erreurs' });
    expect(errors).toHaveTextContent('TypeError: x is undefined');
    expect(errors).toHaveTextContent('3 fois · Marie');
    const list = screen.getByRole('region', { name: 'Personnes' });
    click('Voir un exemple avec de faux logs');
    expect(within(list).getByText('Camille (exemple)')).toBeInTheDocument();
    expect(screen.getByText(/Exemple avec des personnes fictives/)).toBeInTheDocument();
    expect(within(list).queryByText('Marie')).not.toBeInTheDocument();
    click('Revenir aux vraies données');
    expect(within(list).getByText('Marie')).toBeInTheDocument();
  });

  it('plus d’écran de restauration ; sans envoi noté, jamais « Tout est sauvegardé »', async () => {
    render(<FriendsTab data={dataWith(2)} service={signedIn()} />);
    await screen.findByText('Léa');
    expect(screen.queryByRole('button', { name: 'Sauvegarde et restauration' })).not.toBeInTheDocument();
    expect(screen.getByText('À vérifier')).toBeInTheDocument();
    expect(screen.queryByText('Tout est sauvegardé')).not.toBeInTheDocument();
  });

  const programOnly = (): AppData => ({ ...dataWith(0), workoutTypes: [{ id: 't', name: 'Push', exercises: [] }] as unknown as AppData['workoutTypes'] });

  it('accueil : initialView saute l’écran « Amis » ; un programme seul (0 séance) suffit pour créer un compte', async () => {
    render(<FriendsTab data={programOnly()} service={fakeService()} initialView="signup" />);
    expect(await screen.findByRole('heading', { name: 'Créer mon compte' })).toBeInTheDocument();
    expect(screen.queryByText('Amis')).not.toBeInTheDocument();
    click('J’ai déjà un compte');
    expect(screen.getByRole('heading', { name: 'Me connecter' })).toBeInTheDocument();
    click('Créer un compte');
    expect(screen.getByRole('heading', { name: 'Créer mon compte' })).toBeInTheDocument();
  });

  it('programme seul : l’envoi part (la configuration est sauvegardée) et onUploadDone est appelée au toucher de « Continuer »', async () => {
    const onDone = vi.fn();
    const svc = fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'A', importCompletedAt: null, lastSyncAt: null, consentVersion: '2026-12-v2' } }),
      sync: vi.fn(async () => okSync(0)),
    });
    render(<FriendsTab data={programOnly()} service={svc} deferUpload uploadNow onUploadDone={onDone} />);
    expect(await screen.findByText('Ton programme est sauvegardé')).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    click('Continuer');
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(svc.sync).toHaveBeenCalledTimes(1);
  });

  it('téléphone sans rien (ni séance ni programme) : toujours aucun envoi en mode différé', async () => {
    const svc = fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'A', importCompletedAt: null, lastSyncAt: null, consentVersion: '2026-12-v2' } }),
    });
    render(<FriendsTab data={dataWith(0)} service={svc} deferUpload uploadNow />);
    await new Promise((r) => setTimeout(r, 20));
    expect(svc.sync).not.toHaveBeenCalled();
  });

  it('connexion à un compte déjà sauvegardé sur un téléphone vide : la restauration est proposée tout de suite', async () => {
    const svc = fakeService({
      signIn: async () => ({ ok: true, value: undefined }),
      getSession: vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'A', importCompletedAt: '2026-12-01T10:00:00Z', lastSyncAt: null, consentVersion: '2026-12-v2' } }),
    });
    render(<FriendsTab data={dataWith(0)} service={svc} initialView="login" restoreOnLogin variant="onboarding" />);
    await screen.findByLabelText('Adresse e-mail');
    type('Adresse e-mail', 'a@b.fr');
    type('Mot de passe', 'motdepasse1');
    click('Se connecter');
    expect(await screen.findByRole('heading', { name: 'Compte retrouvé.' })).toBeInTheDocument();
    expect(screen.getByText(/2 séances dans ton compte/)).toBeInTheDocument();
  });

  it('accueil du premier lancement, déjà connectée (compte rempli) : on reprend les données du compte au lieu de rester sur « Mon compte »', async () => {
    const svc = fakeService({
      getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
      getProfile: async () => ({ ok: true, value: { pseudo: 'A', importCompletedAt: '2026-12-01T10:00:00Z', lastSyncAt: null, consentVersion: '2026-12-v2' } }),
    });
    const onRestore = vi.fn();
    // Le brouillon de l'accueil contient déjà un programme : ça ne doit pas empêcher la reprise.
    render(<FriendsTab data={dataWith(2)} service={svc} initialView="login" restoreOnLogin onRestore={onRestore} variant="onboarding" />);
    expect(await screen.findByRole('heading', { name: 'Compte retrouvé.' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sauvegarder maintenant' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ce n’est pas mon compte' })).not.toBeInTheDocument();
    click('Continuer');
    expect(onRestore).toHaveBeenCalledTimes(1);
    expect(onRestore.mock.calls[0][0].setupComplete).toBe(true);
  });
});

describe('séances manquantes sur le téléphone : une sortie claire', () => {
  const signedIn = (over: Record<string, unknown> = {}) => fakeService({
    getSession: async () => ({ userId: 'u1', email: 'a@b.fr' }),
    getProfile: async () => ({ ok: true, value: { pseudo: 'Léa', importCompletedAt: '2026-12-03T10:00:00Z', lastSyncAt: null, consentVersion: '2026-12-v2' } }),
    pendingRemovals: async () => 8,
    ...over,
  });

  it('rien ne s’efface sans la confirmation', async () => {
    const sync = vi.fn(async () => okSync(2));
    render(<FriendsTab data={dataWith(2)} service={signedIn({ sync })} />);
    await screen.findByText(/8 séances de ton compte ne sont plus sur ce téléphone/);
    click('Je les ai bien supprimées');
    click('Annuler');
    expect(sync).not.toHaveBeenCalled();
    click('Je les ai bien supprimées');
    click('Oui, effacer en ligne');
    expect(await screen.findByText('Sauvegarde à jour.')).toBeInTheDocument();
    expect(sync).toHaveBeenCalledWith(expect.anything(), { isDemo: false, confirmDeletions: true });
    expect(screen.queryByText(/plus sur ce téléphone/)).not.toBeInTheDocument();
  });

  it('téléphone sans aucune séance : on peut récupérer, pas effacer', async () => {
    render(<FriendsTab data={dataWith(0)} service={signedIn()} />);
    await screen.findByRole('button', { name: 'Récupérer mes séances' });
    expect(screen.queryByRole('button', { name: 'Je les ai bien supprimées' })).not.toBeInTheDocument();
  });
});
