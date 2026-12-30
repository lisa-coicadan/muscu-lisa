import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_APP_DATA } from '../types';
import { CONSENT_TEXT, TERMS_NOTE, TEAM_SEES, CONSENT_VERSION, createCloudAccountService, isValidEmail, suggestPseudo, translateAuthError, authMessage, validateSignup } from './account';
import { cloudAccountsAvailable } from './client';

const NOW = new Date('2026-12-03T10:00:00.000Z');

function fakeClient(over: Partial<Record<string, unknown>> = {}) {
  const upserts: unknown[] = []; const updates: unknown[] = [];
  const auth = {
    signUp: vi.fn(async () => ({ data: { user: { id: 'u1', identities: [{}] }, session: null }, error: null })),
    verifyOtp: vi.fn(async () => ({ data: {}, error: null })),
    resend: vi.fn(async () => ({ data: {}, error: null })),
    signInWithPassword: vi.fn(async () => ({ data: {}, error: null })),
    resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
    updateUser: vi.fn(async () => ({ data: {}, error: null })),
    signOut: vi.fn(async () => ({ error: null })),
    getUser: vi.fn(async () => ({ data: { user: { id: 'u1' } } })),
    getSession: vi.fn(async () => ({ data: { session: { access_token: 'jwt', user: { id: 'u1', email: 'a@b.fr' } } } })),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    ...over,
  };
  const from = vi.fn(() => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { pseudo: 'Lisa', import_completed_at: null, last_sync_at: null, consent_version: CONSENT_VERSION }, error: null }) }) }),
    upsert: async (row: unknown) => { upserts.push(row); return { error: null }; },
    update: (row: unknown) => ({ eq: async () => { updates.push(row); return { error: null }; } }),
  }));
  return { client: { auth, from } as unknown as SupabaseClient, auth, from, upserts, updates };
}
const make = (c: SupabaseClient, storage?: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void }) =>
  createCloudAccountService({ getClient: async () => c, url: 'https://p.supabase.co', publishableKey: 'sb_publishable_x', appVersion: '1.99', now: () => NOW, storage });

describe('aides de formulaire', () => {
  it('pseudo proposé depuis l’adresse e-mail', () => {
    expect(suggestPseudo('marie.dupont@gmail.com')).toBe('marie.dupont');
    expect(suggestPseudo('lisa_c-oi+muscu@x.fr')).toBe('lisa.c.oi');
    expect(suggestPseudo('jean42@x.fr')).toBe('jean');
    expect(suggestPseudo('lisacoicadan@x.fr')).toBe('lisa.coicadan');
    expect(suggestPseudo('lcoicadan@x.fr')).toBe('l.coicadan');
    expect(suggestPseudo('Lisa92.Coicadan75@x.fr')).toBe('lisa.coicadan');
    expect(suggestPseudo('juliette@x.fr')).toBe('juliette');
    expect(suggestPseudo('christophe@x.fr')).toBe('christophe');
    expect(suggestPseudo('martin@x.fr')).toBe('martin');
    expect(suggestPseudo('')).toBe('');
    expect(suggestPseudo('a'.repeat(100) + '@x.fr').length).toBeLessThanOrEqual(30);
  });
  it('e-mail valide ou non', () => {
    expect(isValidEmail('a@b.fr')).toBe(true);
    expect(isValidEmail(' a@b.fr ')).toBe(true);
    for (const bad of ['', 'a', 'a@b', 'a b@c.fr', '@b.fr']) expect(isValidEmail(bad)).toBe(false);
  });
  it('inscription : tout est vérifié, les deux consentements sont obligatoires', () => {
    expect(validateSignup({ email: 'a@b.fr', password: '12345678', pseudo: 'lisa', consent: true })).toEqual({});
    const e = validateSignup({ email: 'x', password: '1234567', pseudo: ' ', consent: false });
    expect(Object.keys(e).sort()).toEqual(['consent', 'email', 'password', 'pseudo']);
  });
  it('pseudo sans espace, sauf celui déjà enregistré sur le compte', () => {
    const form = { email: 'a@b.fr', password: '12345678', pseudo: 'alice moreau', consent: true };
    expect(validateSignup(form).pseudo).toBe('Pas d’espace dans le pseudo : essaie alice.moreau ou alice_moreau.');
    expect(validateSignup({ ...form, pseudo: ' alice.moreau ' })).toEqual({});
    expect(validateSignup(form, 'alice moreau')).toEqual({});
  });
  it('texte de consentement : validé par Lisa, distinct des conditions et de l’âge, en version v6', () => {
    expect(CONSENT_TEXT).toBe('J\'accepte que mes séances et mon poids soient enregistrés pour faire fonctionner l\'app.');
    expect(TERMS_NOTE).toBe('En créant ton compte, tu acceptes les conditions d\'utilisation et tu confirmes avoir 15 ans ou plus.');
    expect(CONSENT_VERSION).toBe('2026-12-v6');
  });
  it('ce que l’équipe voit : le journal d’activité est dit clairement (dates, heures, 90 jours), sans les valeurs', () => {
    expect(TEAM_SEES).toMatch(/le nombre et les dates de tes séances/);
    expect(TEAM_SEES).toMatch(/journal de ce que tu fais dans l’app, avec la date et l’heure, sur 90 jours/);
    expect(TEAM_SEES).toMatch(/jamais le poids lui-même/);
  });
  it('messages fixés par la maquette', () => {
    expect(validateSignup({ email: 'a@b.fr', password: '123456', pseudo: 'L', consent: true }).password).toBe('8 caractères minimum (il en manque 2).');
    expect(validateSignup({ email: 'a@b.fr', password: '12345678', pseudo: 'L', consent: false }).consent).toBe('Coche la case pour continuer.');
  });
});

describe('messages d’erreur en français', () => {
  it('codes connus', () => {
    expect(authMessage({ code: 'invalid_credentials' })).toEqual({ title: 'E-mail ou mot de passe incorrect.', detail: 'Vérifie-les, ou demande un nouveau mot de passe.' });
    expect(authMessage({ code: 'email_exists' })).toEqual({ title: 'Un compte existe déjà avec cette adresse.', detail: 'Connecte-toi, ou demande un nouveau mot de passe.' });
    expect(authMessage({ code: 'otp_expired' }).title).toBe('Ce code n’est pas bon. Vérifie les 6 chiffres, ou demande un nouveau code.');
    expect(translateAuthError({ code: 'over_email_send_rate_limit' })).toContain('Patiente');
    expect(translateAuthError({ status: 429 })).toContain('Patiente');
  });
  it('réseau réellement coupé : « Pas de connexion. » + sous-ligne', () => {
    expect(authMessage(new TypeError('Failed to fetch'))).toEqual({ title: 'Pas de connexion.', detail: 'Réessaie dès que tu as du réseau.' });
    expect(authMessage({ name: 'AuthRetryableFetchError', status: 0, message: 'Load failed' }).title).toBe('Pas de connexion.');
  });
  it('piège supabase-js : un 500 « envoi d’e-mail » n’est PAS « pas de connexion »', () => {
    const m = authMessage({ name: 'AuthRetryableFetchError', status: 500, message: 'Error sending confirmation email' });
    expect(m.title).toBe('L’e-mail contenant ton code n’a pas pu partir.');
    expect(authMessage({ name: 'AuthRetryableFetchError', status: 503, message: 'x' }).title).toBe('Le service est indisponible pour le moment.');
  });
  it('un échec du service porte le titre et la sous-ligne séparés', async () => {
    const { client } = fakeClient({ signInWithPassword: async () => ({ data: {}, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } }) });
    const r = await make(client).signIn('a@b.fr', 'x');
    expect(r).toEqual({ ok: false, message: 'E-mail ou mot de passe incorrect.', detail: 'Vérifie-les, ou demande un nouveau mot de passe.' });
  });
  it('réseau coupé et erreur inconnue : message neutre, sans détail technique', () => {
    expect(translateAuthError(new TypeError('Failed to fetch'))).toContain('Pas de connexion');
    const m = translateAuthError({ message: 'pg: relation "x" does not exist at 10.0.0.1' });
    expect(m).not.toContain('pg'); expect(m).not.toContain('10.0.0.1');
  });
});

describe('service de compte', () => {
  it('inscription : envoie e-mail + pseudo, attend le code', async () => {
    const { client, auth } = fakeClient();
    const r = await make(client).signUp(' a@b.fr ', 'motdepasse', ' Lisa ');
    expect(r).toEqual({ ok: true, value: { needsCode: true } });
    expect(auth.signUp).toHaveBeenCalledWith({ email: 'a@b.fr', password: 'motdepasse', options: { data: { pseudo: 'Lisa' } } });
  });
  it('adresse déjà inscrite (identités vides) : message clair', async () => {
    const { client } = fakeClient({ signUp: async () => ({ data: { user: { id: 'u', identities: [] }, session: null }, error: null }) });
    const r = await make(client).signUp('a@b.fr', 'motdepasse', 'L');
    expect(r).toEqual({ ok: false, message: 'Un compte existe déjà avec cette adresse.', detail: 'Connecte-toi, ou demande un nouveau mot de passe.' });
  });
  it('erreur Supabase traduite, jamais d’exception', async () => {
    const { client } = fakeClient({ signInWithPassword: async () => ({ data: {}, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } }) });
    const r = await make(client).signIn('a@b.fr', 'mauvais');
    expect(r).toEqual({ ok: false, message: 'E-mail ou mot de passe incorrect.', detail: 'Vérifie-les, ou demande un nouveau mot de passe.' });
  });
  it('client qui plante : message réseau, pas d’exception', async () => {
    const svc = createCloudAccountService({ getClient: async () => { throw new TypeError('Failed to fetch'); }, url: 'u', publishableKey: 'k' });
    expect((await svc.signIn('a@b.fr', 'x'))).toMatchObject({ ok: false });
    expect(await svc.getSession()).toBeNull();
  });
  it('codes : confirmation (signup) et mot de passe oublié (recovery)', async () => {
    const { client, auth } = fakeClient();
    const s = make(client);
    await s.verifySignupCode('a@b.fr', ' 123456 ');
    expect(auth.verifyOtp).toHaveBeenLastCalledWith({ email: 'a@b.fr', token: '123456', type: 'signup' });
    await s.verifyResetCode('a@b.fr', '654321');
    expect(auth.verifyOtp).toHaveBeenLastCalledWith({ email: 'a@b.fr', token: '654321', type: 'recovery' });
    await s.resendSignupCode('a@b.fr');
    expect(auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'a@b.fr' });
    await s.requestPasswordReset('a@b.fr');
    await s.setNewPassword('nouveau123');
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'nouveau123' });
  });
  it('profil : consentement enregistré avec la date ET la version du texte', async () => {
    const { client, upserts } = fakeClient();
    const r = await make(client).saveProfile({ pseudo: ' Lisa ', declaredSessionCount: 142 });
    expect(r.ok).toBe(true);
    expect(upserts[0]).toEqual({ user_id: 'u1', pseudo: 'Lisa', app_version: '1.99', declared_session_count: 142, consent_at: NOW.toISOString(), consent_version: CONSENT_VERSION });
  });
  it('lecture du profil, et profil absent', async () => {
    const { client } = fakeClient();
    expect(await make(client).getProfile()).toEqual({ ok: true, value: { pseudo: 'Lisa', importCompletedAt: null, lastSyncAt: null, consentVersion: CONSENT_VERSION } });
    const noUser = fakeClient({ getUser: async () => ({ data: { user: null } }) });
    expect((await make(noUser.client).getProfile()).ok).toBe(false);
  });
  it('fin d’import enregistrée', async () => {
    const { client, updates } = fakeClient();
    await make(client).markImportCompleted(142);
    expect(updates[0]).toEqual({ import_completed_at: NOW.toISOString(), last_sync_at: NOW.toISOString(), declared_session_count: 142 });
  });
  it('envoi : jeton de la session, état rangé par compte, mode démo = rien', async () => {
    const { client } = fakeClient();
    const backing = new Map<string, string>();
    const storage = { getItem: (k: string) => backing.get(k) ?? null, setItem: (k: string, v: string) => { backing.set(k, v); } };
    const fetchMock = vi.fn(async () => new Response('[]', { status: 201, headers: { 'content-range': '*/0' } }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const svc = make(client, storage);
      const demo = await svc.sync({ ...DEFAULT_APP_DATA }, { isDemo: true });
      expect(demo.status).toBe('skipped-demo');
      expect(fetchMock).not.toHaveBeenCalled();
      const r = await svc.sync({ ...DEFAULT_APP_DATA, sessions: [{ id: 's1', date: '2026-11-01', workoutTypeId: 't', workoutTypeName: 'Push', sets: [], startTime: 1 }] });
      expect(r.sent.sessions).toBe(1);
      const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer jwt');
      expect([...backing.keys()]).toEqual(['fitness-tracker-cloud-sync-u1']);
      expect(svc.lastSuccessfulSyncAt()).toBe(NOW.toISOString());
    } finally { vi.unstubAllGlobals(); }
  });
  it('deux envois lancés en même temps (page du compte + envoi automatique) passent l’un après l’autre', async () => {
    const { client, updates } = fakeClient();
    const backing = new Map<string, string>();
    const storage = { getItem: (k: string) => backing.get(k) ?? null, setItem: (k: string, v: string) => { backing.set(k, v); } };
    let active = 0, maxActive = 0;
    const fetchMock = vi.fn(async (url: string) => {
      active++; maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return new Response('[]', { status: 201, headers: { 'content-range': String(url).includes('cardio') ? '*/0' : '*/1' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const svc = make(client, storage);
      const d = { ...DEFAULT_APP_DATA, sessions: [{ id: 's1', date: '2026-11-01', workoutTypeId: 't', workoutTypeName: 'Push', sets: [], startTime: 1 }] };
      const [a, b] = await Promise.all([svc.sync(d), svc.sync(d)]);
      expect(a.status).toBe('ok'); expect(b.status).toBe('ok');
      expect(maxActive).toBe(1);
      // la date de dernière sauvegarde du profil est mise à jour après un envoi vérifié
      expect(updates.some((u) => (u as Record<string, unknown>).last_sync_at === NOW.toISOString())).toBe(true);
      // espace admin : le nombre de séances du téléphone suit chaque envoi
      expect(updates[updates.length - 1]).toEqual({ declared_session_count: 1, app_version: '1.99', last_sync_at: NOW.toISOString() });
    } finally { vi.unstubAllGlobals(); }
  });
  it('écart avec le cloud : le nombre du téléphone est noté, pas la date de sauvegarde', async () => {
    const { client, updates } = fakeClient();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 201, headers: { 'content-range': '*/5' } })));
    try {
      await make(client, { getItem: () => null, setItem: () => {} }).sync({ ...DEFAULT_APP_DATA, sessions: [{ id: 's1', date: '2026-11-01', workoutTypeId: 't', workoutTypeName: 'Push', sets: [], startTime: 1 }] });
      expect(updates).toEqual([{ declared_session_count: 1, app_version: '1.99' }]);
    } finally { vi.unstubAllGlobals(); }
  });
  it('envoi sans session : erreur claire, aucun appel réseau', async () => {
    const { client } = fakeClient({ getSession: async () => ({ data: { session: null } }) });
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    try {
      const r = await make(client).sync({ ...DEFAULT_APP_DATA });
      expect(r.status).toBe('error');
      expect(fetchMock).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
});

describe('interrupteur de lancement', () => {
  const cfg = { url: 'https://p.supabase.co', publishableKey: 'sb_publishable_x' };
  it('ouvert seulement dans « Muscu DEV » tant que la production n’est pas autorisée', () => {
    expect(cloudAccountsAvailable('dev', cfg)).toBe(true);
    expect(cloudAccountsAvailable('prod', cfg)).toBe(true);
    expect(cloudAccountsAvailable('prod', {})).toBe(false);
  });
  it('fermé sans configuration (variables absentes)', () => {
    expect(cloudAccountsAvailable('dev', {})).toBe(false);
    expect(cloudAccountsAvailable('dev', { url: 'x' })).toBe(false);
  });
});

describe('session et déconnexion', () => {
  it('se déconnecter ne touche que ce téléphone', async () => {
    const { client, auth } = fakeClient();
    await make(client).signOut();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
  it('session refusée par le serveur : oubliée, et on demande de se reconnecter', async () => {
    const { client, auth } = fakeClient({ getUser: async () => ({ data: { user: null }, error: { status: 403, code: 'session_not_found' } }) });
    const r = await make(client).getProfile();
    expect(r).toMatchObject({ ok: false, message: 'Reconnecte-toi.' });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
  it('pas de réseau : on garde la session', async () => {
    const signOut = vi.fn(async () => ({ error: null }));
    const { client } = fakeClient({ getUser: async () => ({ data: { user: null }, error: { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' } }), signOut });
    expect(await make(client).getProfile()).toMatchObject({ ok: false, message: 'Pas de connexion.' });
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe('journal d’erreurs et statistiques admin (service)', () => {
  const clientWith = (over: { insertError?: unknown; rpcData?: unknown; rpcError?: unknown }) => {
    const inserts: { table: string; row: Record<string, unknown> }[] = [];
    const rpc = vi.fn(async () => ({ data: over.rpcData ?? null, error: over.rpcError ?? null }));
    const from = vi.fn((table: string) => ({ insert: async (row: Record<string, unknown>) => { inserts.push({ table, row }); return { error: over.insertError ?? null }; } }));
    return { client: { auth: fakeClient().auth, from, rpc } as unknown as SupabaseClient, inserts, rpc };
  };

  it('reportError écrit dans app_errors avec la version, en coupant les textes trop longs', async () => {
    const { client, inserts } = clientWith({});
    const r = await make(client).reportError({ message: 'm'.repeat(900), stack: 's'.repeat(3000), userAgent: 'UA' });
    expect(r.ok).toBe(true);
    expect(inserts[0].table).toBe('app_errors');
    expect((inserts[0].row.message as string).length).toBe(500);
    expect((inserts[0].row.stack as string).length).toBe(2000);
    expect(inserts[0].row.app_version).toBe('1.99');
    expect(inserts[0].row.user_agent).toBe('UA');
  });

  it('reportError échoue sans bruit si le serveur refuse', async () => {
    const { client } = clientWith({ insertError: { message: 'too many errors' } });
    const r = await make(client).reportError({ message: 'x' });
    expect(r.ok).toBe(false);
  });

  it('trackEvents écrit dans app_events avec la version, en coupant le détail', async () => {
    const { client, inserts } = clientWith({});
    const r = await make(client).trackEvents!([{ name: 'tab_view', detail: 'x'.repeat(100) }, { name: 'app_open' }]);
    expect(r.ok).toBe(true);
    const rows = inserts[0].row as unknown as Record<string, unknown>[];
    expect(inserts[0].table).toBe('app_events');
    expect(rows).toHaveLength(2);
    expect((rows[0].detail as string).length).toBe(60);
    expect(rows[1].detail).toBeNull();
    expect(rows[0].app_version).toBe('1.99');
  });

  it('trackEvents ne fait rien sans événement et échoue sans bruit si le serveur refuse', async () => {
    const empty = clientWith({});
    expect((await make(empty.client).trackEvents!([])).ok).toBe(true);
    expect(empty.inserts).toHaveLength(0);
    const refused = clientWith({ insertError: { message: 'too many events' } });
    expect((await make(refused.client).trackEvents!([{ name: 'app_open' }])).ok).toBe(false);
  });

  it('adminUsageStats traduit des totaux sans nom, et refuse la réponse d’une base pas encore à jour', async () => {
    const { client, rpc } = clientWith({ rpcData: {
      accounts: 3, sessions_total: 14, cardio_total: 0, tabs_30d: [{ name: 'stats', views: 5, people: 2 }], screens_30d: [],
      features_30d: [{ name: 'share_image', detail: null, count: 4, people: 1 }], exercises_30d: [{ name: 'Squat', sets: 40, people: 2 }],
      sessions_started_30d: 6, sessions_saved_30d: 5, sessions_abandoned_30d: 1, sessions_unfinished_30d: 0, sessions_drafted_30d: 2,
      people: [{ pseudo: 'Marie', sessions: 9 }],
    } });
    const r = await make(client).adminUsageStats();
    expect(rpc).toHaveBeenCalledWith('admin_usage_stats');
    expect(r.ok && r.value).toEqual({
      accounts: 3, sessionsTotal: 14, cardioTotal: 0, tabs: [{ name: 'stats', views: 5, people: 2 }], screens: [],
      features: [{ name: 'share_image', detail: null, count: 4, people: 1 }], exercises: [{ name: 'Squat', sets: 40, people: 2 }],
      started: 6, saved: 5, abandoned: 1, unfinished: 0, drafted: 2,
    });
    const old = clientWith({ rpcData: { accounts: 3, sessions_total: 14, people: [{ pseudo: 'Marie' }] } });
    expect((await make(old.client).adminUsageStats()).ok).toBe(false);
  });

  it('adminPersonLog demande le journal d’une seule personne, et refuse proprement une erreur ou une base pas à jour', async () => {
    const good = clientWith({ rpcData: { events: [{ at: '2026-12-28T17:00:00Z', name: 'tab_view', detail: 'stats', version: '2.43' }] } });
    const r = await make(good.client).adminPersonLog!('u9');
    expect(good.rpc).toHaveBeenCalledWith('admin_person_log', { person: 'u9' });
    expect(r.ok && r.value).toEqual([{ at: '2026-12-28T17:00:00Z', name: 'tab_view', detail: 'stats', version: '2.43' }]);
    expect((await make(clientWith({ rpcError: { code: '42501', message: 'forbidden' } }).client).adminPersonLog!('u9')).ok).toBe(false);
    expect((await make(clientWith({}).client).adminPersonLog!('u9')).ok).toBe(false);
  });

  it('adminErrorLog traduit la réponse et refuse proprement une erreur du serveur', async () => {
    const good = clientWith({ rpcData: { total_30d: 2, groups: [{ message: 'boom', times: 2, people: ['Marie'], last_seen: '2026-12-17T10:00:00Z', versions: ['2.30.0'] }], recent: [] } });
    const r = await make(good.client).adminErrorLog();
    expect(r.ok && r.value.groups[0]).toEqual({ message: 'boom', times: 2, people: ['Marie'], lastSeen: '2026-12-17T10:00:00Z', versions: ['2.30.0'] });
    const denied = clientWith({ rpcError: { code: '42501', message: 'forbidden' } });
    expect((await make(denied.client).adminErrorLog()).ok).toBe(false);
    expect((await make(denied.client).adminUsageStats()).ok).toBe(false);
  });
});
