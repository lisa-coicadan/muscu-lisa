import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppData } from '../types';
import { runSync, type SyncResult } from './engine';
import { createRestTransport } from './restTransport';
import { browserStorage, createLocalStorageStateStore, parseSyncState, syncStateKeyFor } from './syncState';
import { canStartAccount, hasContent } from './plan';
import { countOf, snapshotOf, type CloudSource } from './cloudData';
import { createRestReader, type RestReader } from './restReader';

// ───────────────────────── Consentement (plan §8) ─────────────────────────
// Version du texte accepté : enregistrée avec la date (profiles.consent_version). Changer le texte
// des cases ci-dessous = changer cette version, pour pouvoir redemander un accord.
export const CONSENT_VERSION = '2026-12-v2';
// Une seule case (choix de Lisa) : elle couvre l'enregistrement en ligne, la visibilité de l'e-mail pour Lisa
// et le futur partage des séances entre amis.
export const CONSENT_TEXT =
  'J’accepte que mes séances, mes pesées et mes réglages soient enregistrés en ligne, dans l’Union européenne, pour pouvoir les récupérer si mon téléphone casse. Je sais que Lisa voit mon adresse e-mail, et que plus tard mes amis pourront voir mes séances (jamais mes pesées).';

// ───────────────────────── Résultats sans exception ─────────────────────────
export type Result<T = void> = { ok: true; value: T } | { ok: false; message: string };
const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
const fail = (message: string): Result<never> => ({ ok: false, message });

const CODES: Record<string, string> = {
  invalid_credentials: 'E-mail ou mot de passe incorrect.',
  email_not_confirmed: 'Cette adresse n’est pas encore confirmée : tape le code reçu par e-mail.',
  user_already_exists: 'Cette adresse a déjà un compte : connecte-toi.',
  email_exists: 'Cette adresse a déjà un compte : connecte-toi.',
  weak_password: 'Mot de passe trop faible : 8 caractères minimum.',
  otp_expired: 'Ce code a expiré ou n’est pas bon. Demande-en un nouveau.',
  over_email_send_rate_limit: 'Trop de demandes. Patiente une minute avant de redemander un code.',
  over_request_rate_limit: 'Trop d’essais. Patiente quelques minutes.',
  same_password: 'Choisis un mot de passe différent de l’ancien.',
  validation_failed: 'Adresse e-mail non valide.',
};

/** Message en français, sans jargon ni détail technique. */
export function translateAuthError(err: unknown): string {
  const e = err as { code?: string; message?: string; status?: number; name?: string } | null;
  if (e?.code && CODES[e.code]) return CODES[e.code];
  const m = (e?.message ?? '').toLowerCase();
  if (m.includes('token has expired') || m.includes('invalid') && m.includes('token')) return CODES.otp_expired;
  if (m.includes('invalid login')) return CODES.invalid_credentials;
  if (m.includes('already registered')) return CODES.user_already_exists;
  if (m.includes('rate limit') || e?.status === 429) return CODES.over_email_send_rate_limit;
  if (m.includes('fetch') || m.includes('network') || e?.name === 'AuthRetryableFetchError') return 'Pas de connexion. Réessaie quand tu as du réseau.';
  return 'Une erreur est survenue. Réessaie dans un instant.';
}

// ───────────────────────── Aides de formulaire ─────────────────────────
/** Pseudo proposé à partir de l’adresse e-mail (modifiable) : « marie.dupont@… » → « Marie Dupont ». */
export function suggestPseudo(email: string): string {
  const local = email.split('@')[0] ?? '';
  const words = local.replace(/[0-9]+$/g, '').split(/[._\-+\s]+/).filter(Boolean);
  const out = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
  return out.slice(0, 60);
}

export const MIN_PASSWORD_LENGTH = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isValidEmail = (e: string) => EMAIL_RE.test(e.trim());

export interface SignupInput { email: string; password: string; pseudo: string; consent: boolean }
export type SignupErrors = Partial<Record<keyof SignupInput, string>>;

export function validateSignup(i: SignupInput): SignupErrors {
  const errors: SignupErrors = {};
  if (!isValidEmail(i.email)) errors.email = 'Adresse e-mail non valide.';
  if (i.password.length < MIN_PASSWORD_LENGTH) errors.password = `${MIN_PASSWORD_LENGTH} caractères minimum.`;
  if (!i.pseudo.trim()) errors.pseudo = 'Choisis un pseudo.';
  else if (i.pseudo.trim().length > 60) errors.pseudo = '60 caractères maximum.';
  if (!i.consent) errors.consent = 'Obligatoire pour créer un compte.';
  return errors;
}

// ───────────────────────── Service de compte ─────────────────────────
export interface AccountSession { userId: string; email: string }
export interface AccountProfile {
  pseudo: string;
  importCompletedAt: string | null;
  lastSyncAt: string | null;
  consentVersion: string | null;
}

export interface AdminUser {
  userId: string;
  email: string;
  pseudo: string;
  createdAt: string;
  importCompletedAt: string | null;
  lastSyncAt: string | null;
  declaredSessionCount: number | null;
  cloudSessionCount: number;
}

// Texte affiché avant de supprimer son compte (plan §8) : dit ce qui part tout de suite et ce qui
// peut subsister dans des copies techniques. Ne jamais écrire « tout est effacé immédiatement ».
export const DELETE_ACCOUNT_TEXT = [
  'Tes séances, tes réglages, ton profil et tes sauvegardes en ligne sont effacés tout de suite, ainsi que ton compte.',
  'Des copies techniques de la base (celles de l’hébergeur, et plus tard une sauvegarde hebdomadaire) peuvent encore te contenir quelque temps, jusqu’à leur renouvellement automatique : elles ne servent qu’à restaurer en cas de panne.',
  'Les données de ton téléphone ne sont pas touchées.',
] as const;

// Un instantané complet au plus une fois par semaine (plan §9.2) ; la base n'en garde que 5.
export const SNAPSHOT_INTERVAL_DAYS = 7;

export interface CloudAccountService {
  getSession(): Promise<AccountSession | null>;
  onSessionChange(cb: (s: AccountSession | null) => void): () => void;
  signUp(email: string, password: string, pseudo: string): Promise<Result<{ needsCode: boolean }>>;
  verifySignupCode(email: string, code: string): Promise<Result>;
  resendSignupCode(email: string): Promise<Result>;
  signIn(email: string, password: string): Promise<Result>;
  requestPasswordReset(email: string): Promise<Result>;
  verifyResetCode(email: string, code: string): Promise<Result>;
  setNewPassword(password: string): Promise<Result>;
  signOut(): Promise<Result>;
  getProfile(): Promise<Result<AccountProfile | null>>;
  saveProfile(p: { pseudo: string; declaredSessionCount: number }): Promise<Result>;
  /** Envoie l'historique/les changements ; ne modifie jamais les données du téléphone. */
  sync(data: AppData, opts?: { onProgress?: (p: { sent: number; total: number }) => void; isDemo?: boolean }): Promise<SyncResult>;
  markImportCompleted(declaredSessionCount: number): Promise<Result>;
  lastSuccessfulSyncAt(): string | null;
  /** Copie en ligne (actuelle ou un instantané) sous forme d'AppData : lecture seule, n'écrit rien nulle part. */
  readCloud(source: CloudSource): Promise<Result<AppData>>;
  /** Dates des instantanés conservés, du plus récent au plus ancien. */
  listSnapshots(): Promise<Result<string[]>>;
  /** Efface le compte de la personne connectée et ses données en ligne (jamais celles du téléphone). */
  deleteAccount(): Promise<Result>;
  isAdmin(): Promise<boolean>;
  adminListUsers(): Promise<Result<AdminUser[]>>;
}

export interface ServiceDeps {
  getClient: () => Promise<SupabaseClient>;
  url: string;
  publishableKey: string;
  appVersion?: string;
  now?: () => Date;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
}

export function createCloudAccountService(deps: ServiceDeps): CloudAccountService {
  const now = deps.now ?? (() => new Date());
  const storage = deps.storage ?? browserStorage();
  let currentUserId: string | null = null;
  // Un seul envoi à la fois (page du compte + envoi automatique) : les suivants attendent leur tour.
  let syncChain: Promise<void> = Promise.resolve();

  const guard = async <T,>(fn: (c: SupabaseClient) => Promise<Result<T>>): Promise<Result<T>> => {
    try { return await fn(await deps.getClient()); }
    catch (e) { return fail(translateAuthError(e)); }
  };
  const toSession = (u: { id: string; email?: string | null } | null | undefined): AccountSession | null =>
    u ? { userId: u.id, email: u.email ?? '' } : null;

  const readerFor = async (): Promise<RestReader> => {
    const c = await deps.getClient();
    const { data } = await c.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) throw new Error('Tu n’es pas connectée.');
    return createRestReader({ url: deps.url, publishableKey: deps.publishableKey, userId, getAccessToken: async () => (await c.auth.getSession()).data.session?.access_token ?? '' });
  };

  // Instantané hebdomadaire : jamais bloquant, jamais sur un téléphone vide, jamais si l'envoi n'est pas vérifié.
  const maybeSnapshot = async (data: AppData) => {
    try {
      if (!hasContent(data)) return;
      const reader = await readerFor();
      const last = await reader.latestSnapshotAt();
      const nowD = now();
      if (last && nowD.getTime() - Date.parse(last) < SNAPSHOT_INTERVAL_DAYS * 86400000) return;
      await reader.insertSnapshot(snapshotOf(data), nowD.toISOString());
    } catch { /* l'instantané est un filet de sécurité en plus : son échec ne doit pas faire échouer la sauvegarde */ }
  };

  return {
    async getSession() {
      try {
        const { data } = await (await deps.getClient()).auth.getSession();
        const s = toSession(data.session?.user);
        currentUserId = s?.userId ?? null;
        return s;
      } catch { return null; }
    },
    onSessionChange(cb) {
      let unsub = () => {};
      let cancelled = false;
      deps.getClient().then((c) => {
        if (cancelled) return;
        const { data } = c.auth.onAuthStateChange((_evt, session) => {
          const s = toSession(session?.user);
          currentUserId = s?.userId ?? null;
          cb(s);
        });
        unsub = () => data.subscription.unsubscribe();
      }).catch(() => { /* pas de session suivie si le client est indisponible */ });
      return () => { cancelled = true; unsub(); };
    },
    signUp: (email, password, pseudo) => guard(async (c) => {
      const { data, error } = await c.auth.signUp({ email: email.trim(), password, options: { data: { pseudo: pseudo.trim() } } });
      if (error) return fail(translateAuthError(error));
      // Adresse déjà inscrite : Supabase répond sans erreur mais sans identité (anti-énumération).
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return fail(CODES.user_already_exists);
      return ok({ needsCode: !data.session });
    }),
    verifySignupCode: (email, code) => guard(async (c) => {
      const { error } = await c.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'signup' });
      return error ? fail(translateAuthError(error)) : ok(undefined);
    }),
    resendSignupCode: (email) => guard(async (c) => {
      const { error } = await c.auth.resend({ type: 'signup', email: email.trim() });
      return error ? fail(translateAuthError(error)) : ok(undefined);
    }),
    signIn: (email, password) => guard(async (c) => {
      const { error } = await c.auth.signInWithPassword({ email: email.trim(), password });
      return error ? fail(translateAuthError(error)) : ok(undefined);
    }),
    requestPasswordReset: (email) => guard(async (c) => {
      const { error } = await c.auth.resetPasswordForEmail(email.trim());
      return error ? fail(translateAuthError(error)) : ok(undefined);
    }),
    verifyResetCode: (email, code) => guard(async (c) => {
      const { error } = await c.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
      return error ? fail(translateAuthError(error)) : ok(undefined);
    }),
    setNewPassword: (password) => guard(async (c) => {
      const { error } = await c.auth.updateUser({ password });
      return error ? fail(translateAuthError(error)) : ok(undefined);
    }),
    signOut: () => guard(async (c) => {
      const { error } = await c.auth.signOut();
      return error ? fail(translateAuthError(error)) : ok(undefined);
    }),
    getProfile: () => guard(async (c) => {
      const { data: u } = await c.auth.getUser();
      if (!u.user) return fail('Tu n’es pas connectée.');
      const { data, error } = await c.from('profiles').select('pseudo,import_completed_at,last_sync_at,consent_version').eq('user_id', u.user.id).maybeSingle();
      if (error) return fail('Impossible de lire ton profil pour le moment.');
      if (!data) return ok(null);
      return ok({ pseudo: data.pseudo, importCompletedAt: data.import_completed_at, lastSyncAt: data.last_sync_at, consentVersion: data.consent_version });
    }),
    saveProfile: ({ pseudo, declaredSessionCount }) => guard(async (c) => {
      const { data: u } = await c.auth.getUser();
      if (!u.user) return fail('Tu n’es pas connectée.');
      // Consentement : date ET version du texte accepté, toujours ensemble.
      const { error } = await c.from('profiles').upsert({
        user_id: u.user.id, pseudo: pseudo.trim(), app_version: deps.appVersion ?? null,
        declared_session_count: declaredSessionCount, consent_at: now().toISOString(), consent_version: CONSENT_VERSION,
      }, { onConflict: 'user_id' });
      return error ? fail('Impossible d’enregistrer ton profil pour le moment.') : ok(undefined);
    }),
    async sync(data, opts = {}) {
      const prev = syncChain;
      let release: () => void = () => {};
      syncChain = new Promise<void>((resolve) => { release = resolve; });
      await prev;
      try {
      const failed = (message: string): SyncResult => ({
        status: 'error', sent: { sessions: 0, cardio: 0, settings: false }, deleted: { sessions: 0, cardio: 0 }, guards: [],
        duplicates: { sessions: [], cardio: [] }, invalid: { sessions: 0, cardio: 0 }, error: message,
      });
      try {
        const c = await deps.getClient();
        const { data: s } = await c.auth.getSession();
        const userId = s.session?.user.id;
        if (!userId) return failed('Tu n’es pas connectée.');
        currentUserId = userId;
        const result = await runSync(data, {
          transport: createRestTransport({
            url: deps.url, publishableKey: deps.publishableKey, userId,
            getAccessToken: async () => (await c.auth.getSession()).data.session?.access_token ?? '',
          }),
          store: createLocalStorageStateStore(storage, syncStateKeyFor(userId)),
          isDemo: opts.isDemo, onProgress: opts.onProgress, now,
        });
        if (result.status === 'ok' && result.verification?.match && !opts.isDemo) {
          await maybeSnapshot(data);
          // Date de dernière sauvegarde visible dans le profil (et dans l'espace admin) ; jamais bloquant.
          try { await c.from('profiles').update({ last_sync_at: now().toISOString() }).eq('user_id', userId); } catch { /* sans importance */ }
        }
        return result;
      } catch (e) { return failed(translateAuthError(e)); }
      } finally { release(); }
    },
    markImportCompleted: (declaredSessionCount) => guard(async (c) => {
      const { data: u } = await c.auth.getUser();
      if (!u.user) return fail('Tu n’es pas connectée.');
      const t = now().toISOString();
      const { error } = await c.from('profiles').update({ import_completed_at: t, last_sync_at: t, declared_session_count: declaredSessionCount }).eq('user_id', u.user.id);
      return error ? fail('Impossible d’enregistrer la fin de l’envoi.') : ok(undefined);
    }),
    deleteAccount: () => guard(async (c) => {
      const { data: u } = await c.auth.getUser();
      const uid = u.user?.id;
      if (!uid) return fail('Tu n’es pas connectée.');
      const { error } = await c.rpc('delete_my_account');
      if (error) return fail('Le compte n’a pas pu être supprimé. Réessaie dans un instant.');
      // Le compte n'existe plus côté serveur : on ferme la session ici seulement, et on oublie l'état d'envoi.
      try { await c.auth.signOut({ scope: 'local' }); } catch { /* déjà déconnectée */ }
      try { storage.setItem(syncStateKeyFor(uid), ''); } catch { /* stockage indisponible */ }
      currentUserId = null;
      return ok(undefined);
    }),
    async isAdmin() {
      try {
        const { data, error } = await (await deps.getClient()).rpc('is_admin');
        return !error && data === true;
      } catch { return false; }
    },
    adminListUsers: () => guard(async (c) => {
      const { data, error } = await c.rpc('admin_list_users');
      if (error) return fail('Liste indisponible.');
      return ok((data as Record<string, unknown>[]).map((r) => ({
        userId: r.user_id as string, email: (r.email as string) ?? '', pseudo: (r.pseudo as string) ?? '',
        createdAt: r.created_at as string, importCompletedAt: (r.import_completed_at as string) ?? null,
        lastSyncAt: (r.last_sync_at as string) ?? null, declaredSessionCount: (r.declared_session_count as number) ?? null,
        cloudSessionCount: Number(r.cloud_session_count ?? 0),
      })));
    }),
    readCloud: (source) => guard(async () => {
      const d = await (await readerFor()).read(source);
      return d ? ok(d) : fail('Aucune sauvegarde en ligne trouvée.');
    }),
    listSnapshots: () => guard(async () => ok(await (await readerFor()).listSnapshots())),
    lastSuccessfulSyncAt() {
      if (!storage || !currentUserId) return null;
      try { return parseSyncState(storage.getItem(syncStateKeyFor(currentUserId))).lastSuccessAt ?? null; } catch { return null; }
    },
  };
}

export { canStartAccount, hasContent };
