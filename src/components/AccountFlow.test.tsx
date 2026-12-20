import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
    expect((screen.getByLabelText('Pseudo') as HTMLInputElement).value).toBe('Marie Dupont');
    type(/Mot de passe/, 'motdepasse1');
    expect(screen.getByLabelText(CONSENT_TEXT)).toHaveAttribute('aria-checked', 'false');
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
    expect(screen.getByText('Lisa voit ton pseudo, ton adresse e-mail et des logs d’utilisation. Tes amis voient tes séances, tes objectifs, tes totaux et tes épingles. Personne ne voit tes notes, ton ressenti, ton RPE ni tes pesées.')).toBeInTheDocument();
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
    // L'envoi part tout seul : aucun bouton à toucher.
    expect(await screen.findByText(/2 séances sauvegardées/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Envoyer mon historique' })).not.toBeInTheDocument();
    expect(svc.saveProfile).toHaveBeenCalledWith({ pseudo: 'Marie', declaredSessionCount: 2 });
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
      render(<FriendsTab data={inApp()} service={member()} onSaveFile={onSaveFile} onRestore={onRestore} showImport />);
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

  it('espace admin : tri par dernière sauvegarde, avec « il y a »', async () => {
    const user = (n: string, lastSyncAt: string | null) => ({ userId: n, email: `${n}@ex.fr`, pseudo: n, createdAt: '2026-01-01T10:00:00Z', importCompletedAt: '2026-01-01T10:05:00Z', lastSyncAt, declaredSessionCount: 1, cloudSessionCount: 1 });
    const svc = signedIn({
      isAdmin: async () => true,
      adminListUsers: async () => ({ ok: true, value: [user('jamais', null), user('vieux', new Date(Date.now() - 3 * 86_400_000 - 1000).toISOString()), user('recent', new Date(Date.now() - 2 * 3_600_000 - 1000).toISOString())] }),
    });
    render(<FriendsTab data={dataWith(1)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    const rows = await screen.findAllByRole('listitem');
    expect(rows.map((r) => r.querySelector('p')!.textContent)).toEqual(['recent', 'vieux', 'jamais']);
    expect(rows[0]).toHaveTextContent('il y a 2 heures');
    expect(rows[1]).toHaveTextContent('il y a 3 jours');
  });

  it('espace admin : usage par personne (avec pseudo) et erreurs regroupées', async () => {
    const svc = signedIn({
      isAdmin: async () => true,
      adminListUsers: async () => ({ ok: true, value: [] }),
      adminUsageStats: async () => ({ ok: true, value: {
        accounts: 3, withSessions: 2, active7d: 2, active30d: 2, sessionsTotal: 14, cardioTotal: 1, avgSetsPerSession: 18.5, avgMinutesPerSession: 62,
        perWeek: [], topExercises: [{ name: 'Squat', sets: 40, people: 2 }],
        modes: [{ mode: 'simple', people: 1 }, { mode: 'complete', people: 2 }], versions: [{ version: '2.30.0', people: 3 }],
        people: [{ pseudo: 'Marie', sessions: 9, sessions30d: 6, lastSession: '2026-12-17' }],
      } }),
      adminErrorLog: async () => ({ ok: true, value: {
        total30d: 3,
        groups: [{ message: 'TypeError: x is undefined', times: 3, people: ['Marie'], lastSeen: '2026-12-17T10:00:00Z', versions: ['2.30.0'] }],
        recent: [],
      } }),
    });
    render(<FriendsTab data={dataWith(1)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    const usage = await screen.findByRole('region', { name: 'Usage' });
    expect(usage).toHaveTextContent('Marie');
    expect(usage).toHaveTextContent('9 séances');
    expect(usage).not.toHaveTextContent('Programmes'); // noms de programmes retirés à la demande de Lisa
    expect(usage).toHaveTextContent('Squat');
    // versions et modes ne sont plus résumés ici : la version est sur chaque carte, le mode dans les habitudes de chacun
    expect(usage).not.toHaveTextContent('Versions');
    expect(usage).not.toHaveTextContent('Simple 1');
    const errors = screen.getByRole('region', { name: 'Erreurs' });
    expect(errors).toHaveTextContent('TypeError: x is undefined');
    expect(errors).toHaveTextContent('3 fois · Marie');
  });

  it('espace admin : si usage et erreurs sont indisponibles, la liste des inscrits s’ouvre quand même', async () => {
    const svc = signedIn({ isAdmin: async () => true, adminListUsers: async () => ({ ok: true, value: [] }) });
    render(<FriendsTab data={dataWith(1)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    expect(screen.queryByRole('region', { name: 'Usage' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Erreurs' })).not.toBeInTheDocument();
    expect(await screen.findByText(/Jamais le contenu des séances/)).toBeInTheDocument();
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
    expect(within(await screen.findByRole('region', { name: 'Inscrits' })).getByText('Ami')).toBeInTheDocument();
    expect(screen.getByText('sauvegarde à jour')).toBeInTheDocument();
    expect(screen.getByText('ami@ex.fr')).toBeInTheDocument();
  });

  it('espace admin : version de chacun, retard signalé, habitudes sur 30 jours', async () => {
    const user = (n: string, appVersion: string | null) => ({ userId: n, email: `${n}@ex.fr`, pseudo: n, createdAt: '2026-12-01T10:00:00Z', importCompletedAt: '2026-12-01T10:05:00Z', lastSyncAt: '2026-12-02T10:00:00Z', declaredSessionCount: 1, cloudSessionCount: 1, appVersion, lastSeenAt: null });
    const svc = signedIn({
      isAdmin: async () => true,
      adminListUsers: async () => ({ ok: true, value: [user('Neuve', '1.130'), user('Vieille', '1.99'), user('Inconnue', null)] }),
      adminUserHabits: async () => ({ ok: true, value: [{
        pseudo: 'Neuve', appVersion: '1.130', accountAgeDays: 12, lastSeen: '2026-12-18T10:00:00Z', opens30d: 10, activeDays30d: 6,
        weekdays: { '2': 5 }, hours: { '18': 6 }, features: [{ name: 'tab_view', detail: 'stats', count: 4 }],
        sessionsStarted: 5, sessionsSaved: 4, sessionsAbandoned: 1,
        programs: [{ name: '5/3/1', sessions: 9 }, { name: 'Full body', sessions: 2 }], mode: 'simple',
      }] }),
    });
    render(<FriendsTab data={dataWith(1)} service={svc} />);
    await screen.findByRole('button', { name: 'Espace admin' });
    click('Espace admin');
    expect(await screen.findByText('Dernière version : v1.130 · 2 personnes en retard')).toBeInTheDocument();
    const inscrits = screen.getByRole('region', { name: 'Inscrits' });
    const cardOf = (pseudo: string) => within(inscrits).getByText(pseudo).closest('li') as HTMLElement;
    expect(cardOf('Neuve')).toHaveTextContent('Versionv1.130');
    expect(cardOf('Vieille')).toHaveTextContent('Versionv1.99 · en retard (dernière : v1.130)');
    expect(cardOf('Inconnue')).toHaveTextContent('Versioninconnue · en retard');
    const habits = screen.getByRole('region', { name: 'Habitudes' });
    expect(habits).toHaveTextContent('ModeSimple');
    expect(habits).toHaveTextContent('Ouvertures10 sur 6 jours');
    expect(habits).toHaveTextContent('Habitudesurtout le mardi, vers 18 h');
    expect(habits).toHaveTextContent('Séances abandonnées1');
    expect(habits).toHaveTextContent('Onglet Stats×4');
    expect(habits).toHaveTextContent('Programmes2');
    expect(habits).toHaveTextContent('5/3/19 séances');
    expect(habits).toHaveTextContent('Full body2 séances');
    // un seul nombre de séances (celui du compte), plus de « sur le téléphone »
    expect(within(inscrits).getAllByText('Séances enregistrées')).toHaveLength(3);
    expect(screen.queryByText(/sur le téléphone/)).not.toBeInTheDocument();
    // menu « Personne » : tout le monde par défaut, ou une seule personne (cartes et habitudes)
    const who = screen.getByLabelText('Personne') as HTMLSelectElement;
    expect(within(who).getAllByRole('option').map((o) => o.textContent)).toEqual(['Voir tout le monde', 'Neuve', 'Vieille', 'Inconnue']);
    expect(within(inscrits).getAllByRole('listitem')).toHaveLength(3);
    fireEvent.change(who, { target: { value: 'Vieille' } });
    expect(within(inscrits).getAllByRole('listitem')).toHaveLength(1);
    expect(within(inscrits).getByText('Vieille')).toBeInTheDocument();
    expect(habits).not.toHaveTextContent('Neuve'); // les habitudes de Neuve sont masquées
    fireEvent.change(who, { target: { value: 'all' } });
    expect(within(inscrits).getAllByRole('listitem')).toHaveLength(3);
    expect(habits).toHaveTextContent('Neuve');
    // faux logs d'exemple : visibles sur demande, clairement signalés, réversibles
    expect(habits).not.toHaveTextContent('(exemple)');
    click('Voir un exemple avec de faux logs');
    expect(habits).toHaveTextContent('Camille (exemple)');
    expect(habits).toHaveTextContent('Exemple avec des personnes fictives');
    expect(habits).not.toHaveTextContent('Neuve');
    click('Revenir aux vraies données');
    expect(habits).toHaveTextContent('Neuve');
    expect(habits).not.toHaveTextContent('(exemple)');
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
