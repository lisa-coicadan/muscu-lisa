import { PSEUDO_MAX, pseudoProblem, typedPseudo } from '../pseudo';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppData } from '../types';
import { runSync, type SyncResult } from './engine';
import { createRestTransport } from './restTransport';
import { belongsToAnotherAccount, browserStorage, createLocalStorageStateStore, keepCopyBeforeAccount, parseSyncState, syncStateKeyFor } from './syncState';
import { pullFromAccount, type PullOutcome } from './startupPull';
import { checkAllSent } from './leave';
import { canStartAccount, hasContent, computePlan } from './plan';
import { countOf, snapshotOf, type CloudSource } from './cloudData';
import { createRestReader, type RestReader } from './restReader';
import { parseAdminPeople, type AdminPerson } from '../adminPeople';

// ───────────────────────── Consentement (plan §8) ─────────────────────────
// Version du texte accepté : enregistrée avec la date (profiles.consent_version). Changer le texte
// des cases ci-dessous = changer cette version, pour pouvoir redemander un accord.
export const CONSENT_VERSION = '2026-12-v6';
// Une seule case (choix de Lisa) ; accord sur les données validé par Lisa le 29/12/2026 : il doit rester distinct des conditions (RGPD), acceptées par la phrase TERMS_NOTE. Toute modification = nouvelle version ci-dessus.
export const CONSENT_TEXT =
  'J\'accepte que mes séances et mon poids soient enregistrés pour faire fonctionner l\'app.';
/** Sous le bouton, sans case : conditions et âge minimum (« fais au plus simple », Lisa, 29/12/2026). */
export const TERMS_NOTE = 'En créant ton compte, tu acceptes les conditions d\'utilisation et tu confirmes avoir 15 ans ou plus.';

// ───────────────────────── Résultats sans exception ─────────────────────────
/** `message` = titre court ; `detail` = sous-ligne facultative (affichée sous le titre). */
export type Result<T = void> = { ok: true; value: T } | { ok: false; message: string; detail?: string };
const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
const failAuth = (err: unknown): Result<never> => { const m = authMessage(err); return fail(m.title, m.detail); };
const fail = (message: string, detail?: string): Result<never> => (detail ? { ok: false, message, detail } : { ok: false, message });

/** Message d'erreur affiché : un titre, et parfois une sous-ligne (textes fixés par la maquette de Lisa). */
export interface AuthMessage { title: string; detail?: string }

export const MESSAGES = {
  invalidCredentials: { title: 'E-mail ou mot de passe incorrect.', detail: 'Vérifie-les, ou demande un nouveau mot de passe.' },
  alreadyExists: { title: 'Un compte existe déjà avec cette adresse.', detail: 'Connecte-toi, ou demande un nouveau mot de passe.' },
  codeWrong: { title: 'Ce code n’est pas bon. Vérifie les 6 chiffres, ou demande un nouveau code.' },
  codeExpired: { title: 'Ce code a expiré.', detail: 'On t’en a envoyé un nouveau : regarde tes e-mails.' },
  noNetwork: { title: 'Pas de connexion.', detail: 'Réessaie dès que tu as du réseau.' },
  mailNotSent: { title: 'L’e-mail contenant ton code n’a pas pu partir.', detail: 'Réessaie dans quelques minutes. Si ça continue, préviens l’équipe de l’app.' },
  serverDown: { title: 'Le service est indisponible pour le moment.', detail: 'Réessaie dans quelques minutes.' },
  notConfirmed: { title: 'Cette adresse n’est pas encore confirmée.', detail: 'Tape le code reçu par e-mail.' },
  weakPassword: { title: `Mot de passe trop faible : 8 caractères minimum.` },
  tooManyMails: { title: 'Trop de demandes.', detail: 'Patiente une minute avant de redemander un code.' },
  tooManyRequests: { title: 'Trop d’essais.', detail: 'Patiente quelques minutes.' },
  samePassword: { title: 'Choisis un mot de passe différent de l’ancien.' },
  badEmail: { title: 'Adresse e-mail non valide.' },
  pseudoRules: { title: 'Ce pseudo ne respecte pas les règles. Choisis-en un autre.' },
  pseudoTaken: { title: 'Ce pseudo est déjà pris. Choisis-en un autre.' },
  unknown: { title: 'Une erreur est survenue.', detail: 'Réessaie dans un instant.' },
} satisfies Record<string, AuthMessage>;

const CODES: Record<string, AuthMessage> = {
  invalid_credentials: MESSAGES.invalidCredentials,
  email_not_confirmed: MESSAGES.notConfirmed,
  user_already_exists: MESSAGES.alreadyExists,
  email_exists: MESSAGES.alreadyExists,
  weak_password: MESSAGES.weakPassword,
  otp_expired: MESSAGES.codeWrong, // la base ne distingue pas « expiré » de « faux » : on ne prétend pas savoir
  over_email_send_rate_limit: MESSAGES.tooManyMails,
  over_request_rate_limit: MESSAGES.tooManyRequests,
  same_password: MESSAGES.samePassword,
  validation_failed: MESSAGES.badEmail,
};

/**
 * Classe l'erreur. Piège vécu : supabase-js range TOUTE réponse 5xx dans « AuthRetryableFetchError », même quand le
 * réseau marche très bien (ex. 500 « Error sending confirmation email » = clé SMTP refusée) ; on ne dit « pas de
 * connexion » que si la requête n'a vraiment pas abouti (statut 0 / absent, ou message de réseau).
 */
export function authMessage(err: unknown): AuthMessage {
  const e = err as { code?: string; message?: string; status?: number; name?: string } | null;
  if (e?.code && CODES[e.code]) return CODES[e.code];
  const m = (e?.message ?? '').toLowerCase();
  if (m.includes('token has expired') || (m.includes('invalid') && m.includes('token'))) return MESSAGES.codeWrong;
  if (m.includes('invalid login')) return MESSAGES.invalidCredentials;
  if (m.includes('already registered')) return MESSAGES.alreadyExists;
  if (m.includes('rate limit') || e?.status === 429) return MESSAGES.tooManyMails;
  if (typeof e?.status === 'number' && e.status >= 500) return m.includes('sending') && m.includes('email') ? MESSAGES.mailNotSent : MESSAGES.serverDown;
  const networkLike = m.includes('fetch') || m.includes('network') || m.includes('load failed') || m.includes('timeout') || m.includes('timed out');
  if (networkLike || e?.name === 'AuthRetryableFetchError') return MESSAGES.noNetwork;
  return MESSAGES.unknown;
}

/** Version en une seule chaîne (titre + sous-ligne), pour les écrans qui n'affichent qu'une ligne. */
export function translateAuthError(err: unknown): string {
  const { title, detail } = authMessage(err);
  return detail ? `${title} ${detail}` : title;
}

// ───────────────────────── Aides de formulaire ─────────────────────────
// Prénoms reconnus quand l’adresse colle prénom et nom (« lisacoicadan »).
const FIRST_NAMES = ('adam adele adrien agathe alexandre alexis alice alicia amandine amelie anais andrea anthony antoine arnaud arthur audrey aurelie axel ' +
  'baptiste bastien benjamin benoit camille capucine caroline cedric celia celine charles charlotte chloe christophe clara clarisse claire clement coralie corentin cyril ' +
  'damien daniel david delphine dylan elisa elise elodie eloise emilie emma enzo erwan estelle ethan fabien fanny florent florian francois ' +
  'gabriel gael gaetan guillaume hugo ines jade jeanne jeremy jerome jessica johan jonathan jordan julie julien juliette justine kevin killian ' +
  'laetitia laura lauren laurent lea leo lena lisa loane loic lola lorenzo louis louise lucas lucie ludovic ' +
  'maelle maeva manon marc margaux margot marie marine marion mathieu mathilde mathis matthieu maxence maxime melanie melissa morgane ' +
  'nathan nicolas nina noah noemie oceane olivier ophelie pauline philippe pierre quentin raphael remi robin romain romane ' +
  'sabrina samuel sarah sebastien simon solene sophie stephane theo thibault thomas tom valentin valentine vanessa victor victoria vincent yanis yann zoe').split(' ');
// Débuts à deux consonnes courants : sinon la première lettre est prise pour l’initiale du prénom (« lcoicadan »).
const ONSETS = /^(bl|br|ch|cl|cr|dj|dr|fl|fr|gh|gl|gn|gr|kh|kl|kr|ph|pl|pr|rh|sc|sh|sk|sl|sm|sn|sp|st|sw|sz|th|tr|ts|vl|vr|wh|wr)/;

/** Découpe une adresse sans séparateur en « prénom, nom » quand on sait le deviner. */
function splitStuck(word: string): string[] {
  if (FIRST_NAMES.includes(word)) return [word];
  const first = FIRST_NAMES.filter((n) => word.startsWith(n) && word.length - n.length >= 4).sort((a, b) => b.length - a.length)[0];
  if (first) return [first, word.slice(first.length)];
  if (word.length >= 4 && /^[bcdfghjklmnpqrstvwxz]{2}/.test(word) && !ONSETS.test(word)) return [word[0], word.slice(1)];
  return [word];
}

/** Pseudo « prenom.nom » proposé à partir de l’adresse e-mail (modifiable) ; les chiffres sont retirés. */
export function suggestPseudo(email: string): string {
  const local = (email.split('@')[0] ?? '').toLowerCase();
  let words = local.split('+')[0].replace(/[0-9]+/g, '').split(/[._\-\s]+/).filter(Boolean);
  if (words.length === 1) words = splitStuck(words[0]);
  return typedPseudo(words.join('.')).replace(/[^a-z0-9.]/g, '').slice(0, PSEUDO_MAX).replace(/^\.+|\.+$/g, '');
}

export const MIN_PASSWORD_LENGTH = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isValidEmail = (e: string) => EMAIL_RE.test(e.trim());

export interface SignupInput { email: string; password: string; pseudo: string; consent: boolean }
export type SignupErrors = Partial<Record<keyof SignupInput, string>>;

/** `kept` : pseudo déjà enregistré sur le compte. Choisi avant les règles, il reste accepté. */
export function validateSignup(i: SignupInput, kept?: string): SignupErrors {
  const errors: SignupErrors = {};
  if (!isValidEmail(i.email)) errors.email = 'Adresse e-mail non valide.';
  if (i.password.length < MIN_PASSWORD_LENGTH) { const missing = MIN_PASSWORD_LENGTH - i.password.length; errors.password = `${MIN_PASSWORD_LENGTH} caractères minimum (il en manque ${missing}).`; }
  const problem = pseudoProblem(i.pseudo);
  if (problem && (!kept || i.pseudo.trim() !== kept)) errors.pseudo = problem;
  if (!i.consent) errors.consent = 'Coche la case pour continuer.';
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
  appVersion: string | null;
  lastSeenAt: string | null;
}

/** Chiffres d'usage regroupés (fonction admin_usage_stats) : jamais le contenu d'une séance. */
export interface UsageStats {
  accounts: number; withSessions: number; active7d: number; active30d: number;
  sessionsTotal: number; cardioTotal: number;
  avgSetsPerSession: number | null; avgMinutesPerSession: number | null;
  perWeek: { week: string; sessions: number; people: number }[];
  topExercises: { name: string; sets: number; people: number }[];
  modes: { mode: string; people: number }[];
  versions: { version: string; people: number }[];
  people: { pseudo: string; sessions: number; sessions30d: number; lastSession: string | null }[];
}

/** Journal des erreurs de l'app (fonction admin_error_log) : message technique, écran, version, navigateur. */
export interface ErrorLog {
  total30d: number;
  groups: { message: string; times: number; people: string[]; lastSeen: string; versions: string[] }[];
  recent: { createdAt: string; pseudo: string; appVersion: string | null; screen: string | null; message: string; userAgent: string }[];
}

/** Habitudes d'une personne sur 30 jours (fonction admin_user_habits) : jamais de contenu de séance. */
export interface UserHabits {
  pseudo: string; appVersion: string | null; accountAgeDays: number; lastSeen: string | null;
  opens30d: number; activeDays30d: number;
  /** Ouvertures par jour de la semaine (1 = lundi … 7 = dimanche), heure de Paris. */
  weekdays: Record<string, number>;
  /** Ouvertures par heure (0 à 23), heure de Paris. */
  hours: Record<string, number>;
  features: { name: string; detail: string | null; count: number }[];
  sessionsStarted: number; sessionsSaved: number; sessionsAbandoned: number;
  /** Programmes différents de la personne, avec le nombre de séances de chacun (le plus fait en premier). */
  programs: { name: string; sessions: number }[];
  /** Mode d'utilisation choisi : « simple » ou « complete » (null si la lecture a échoué). */
  mode: 'simple' | 'complete' | null;
}

/** Un événement d'usage : un nom court et un détail court, jamais de contenu de séance. */
export interface UsageEvent { name: string; detail?: string }

export interface ErrorReport { message: string; stack?: string; screen?: string; userAgent?: string }

// Texte affiché avant de supprimer son compte (plan §8) : dit ce qui part tout de suite et ce qui
// peut subsister dans des copies techniques. Ne jamais écrire « tout est effacé immédiatement ».
export const DELETE_ACCOUNT_TEXT = [
  'Tes séances, tes réglages, ton profil et tes sauvegardes en ligne sont effacés tout de suite, ainsi que ton compte.',
  'Les données de ce téléphone sont effacées aussi : tu reviens à la toute première page.',
] as const;

// Un instantané complet au plus une fois par semaine (plan §9.2) ; la base n'en garde que 5.
export const SNAPSHOT_INTERVAL_DAYS = 7;

/** La session gardée sur ce téléphone n'est plus reconnue par le serveur (déconnexion ailleurs, compte supprimé). */
export const SESSION_EXPIRED = 'Reconnecte-toi.';
export const SESSION_EXPIRED_DETAIL = 'Ta connexion a expiré. Tes séances sont toujours sur ce téléphone.';
const isDeadSession = (e: { status?: number; code?: string; name?: string } | null | undefined) =>
  !!e && (e.status === 401 || e.status === 403 || e.name === 'AuthSessionMissingError' || e.code === 'session_not_found' || e.code === 'user_not_found');

/** Les séances de ce téléphone viennent du compte de quelqu'un d'autre : elles ne partent jamais dans celui-ci. */
export const OTHER_ACCOUNT = {
  message: 'Ce téléphone contient les séances d’un autre compte.',
  detail: 'Connecte-toi avec cet autre compte, puis déconnecte-toi : le téléphone sera vidé et tu pourras utiliser le tien. Si cet autre compte n’existe plus : exporte une sauvegarde, réinitialise l’app dans Moi, connecte-toi, puis importe-la.',
};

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
  /** `null` : pas de réponse de la base ; l'enregistrement du profil tranchera. */
  pseudoAvailable?(pseudo: string): Promise<boolean | null>;
  saveProfile(p: { pseudo: string; declaredSessionCount: number }): Promise<Result>;
  /** Envoie l'historique/les changements ; ne modifie jamais les données du téléphone. */
  sync(data: AppData, opts?: { onProgress?: (p: { sent: number; total: number }) => void; isDemo?: boolean; confirmDeletions?: boolean }): Promise<SyncResult>;
  /** Séances et sorties déjà envoyées, absentes du téléphone et retenues par le garde-fou (0 sinon). */
  pendingRemovals?(data: AppData): Promise<number>;
  markImportCompleted(declaredSessionCount: number): Promise<Result>;
  lastSuccessfulSyncAt(): string | null;
  /** Copie en ligne (actuelle ou un instantané) sous forme d'AppData : lecture seule, n'écrit rien nulle part. */
  readCloud(source: CloudSource): Promise<Result<AppData>>;
  /** Avant d'effacer le téléphone : envoie ce qui manque puis vérifie que tout est relu dans le compte. */
  checkAllSent(local: AppData): Promise<Result>;
  /** À l'ouverture de l'appli : ce que le compte apporte au téléphone (n'écrit pas les données elles-mêmes). */
  pullAtStartup(local: AppData): Promise<PullOutcome>;
  /** Dates des instantanés conservés, du plus récent au plus ancien. */
  listSnapshots(): Promise<Result<string[]>>;
  /** Efface le compte de la personne connectée et ses données en ligne (jamais celles du téléphone). */
  deleteAccount(): Promise<Result>;
  isAdmin(): Promise<boolean>;
  adminListUsers(): Promise<Result<AdminUser[]>>;
  adminUsageStats(): Promise<Result<UsageStats>>;
  adminErrorLog(): Promise<Result<ErrorLog>>;
  adminUserHabits?(): Promise<Result<UserHabits[]>>;
  /** Espace admin : chiffres bruts par personne (fonction admin_people), calculés ensuite par src/lib/adminPeople.ts. */
  adminPeople?(): Promise<Result<{ today: string; people: AdminPerson[] }>>;
  /** Journal d'usage : envoie des événements, et note la version actuelle de l'appli sur le profil. */
  trackEvents?(events: UsageEvent[]): Promise<Result>;
  /** Enregistre une erreur au nom du compte connecté (échoue sans bruit : un journal ne doit jamais gêner l'app). */
  reportError(report: ErrorReport): Promise<Result>;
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
    catch (e) { return failAuth(e); }
  };
  const toSession = (u: { id: string; email?: string | null } | null | undefined): AccountSession | null =>
    u ? { userId: u.id, email: u.email ?? '' } : null;

  const readerFor = async (): Promise<RestReader> => {
    const c = await deps.getClient();
    const { data } = await c.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) throw new Error('Connexion requise.');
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
      if (error) return failAuth(error);
      // Adresse déjà inscrite : Supabase répond sans erreur mais sans identité (anti-énumération).
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return failAuth({ code: 'user_already_exists' });
      return ok({ needsCode: !data.session });
    }),
    verifySignupCode: (email, code) => guard(async (c) => {
      const { error } = await c.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'signup' });
      return error ? failAuth(error) : ok(undefined);
    }),
    resendSignupCode: (email) => guard(async (c) => {
      const { error } = await c.auth.resend({ type: 'signup', email: email.trim() });
      return error ? failAuth(error) : ok(undefined);
    }),
    signIn: (email, password) => guard(async (c) => {
      const { error } = await c.auth.signInWithPassword({ email: email.trim(), password });
      return error ? failAuth(error) : ok(undefined);
    }),
    requestPasswordReset: (email) => guard(async (c) => {
      const { error } = await c.auth.resetPasswordForEmail(email.trim());
      return error ? failAuth(error) : ok(undefined);
    }),
    verifyResetCode: (email, code) => guard(async (c) => {
      const { error } = await c.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
      return error ? failAuth(error) : ok(undefined);
    }),
    setNewPassword: (password) => guard(async (c) => {
      const { error } = await c.auth.updateUser({ password });
      return error ? failAuth(error) : ok(undefined);
    }),
    signOut: () => guard(async (c) => {
      // « local » : on déconnecte CE téléphone seulement, jamais les autres appareils du compte.
      const { error } = await c.auth.signOut({ scope: 'local' });
      return error ? failAuth(error) : ok(undefined);
    }),
    getProfile: () => guard(async (c) => {
      const { data: u, error: userError } = await c.auth.getUser();
      if (!u.user) {
        // Pas de réseau : on le dit. Session refusée par le serveur : on l'oublie, pour ne pas rester « à moitié connectée ».
        if (userError && !isDeadSession(userError)) return failAuth(userError);
        try { await c.auth.signOut({ scope: 'local' }); } catch { /* déjà oubliée */ }
        return fail(SESSION_EXPIRED, SESSION_EXPIRED_DETAIL);
      }
      const { data, error } = await c.from('profiles').select('pseudo,import_completed_at,last_sync_at,consent_version').eq('user_id', u.user.id).maybeSingle();
      if (error) return fail('Impossible de lire ton profil pour le moment.');
      if (!data) return ok(null);
      return ok({ pseudo: data.pseudo, importCompletedAt: data.import_completed_at, lastSyncAt: data.last_sync_at, consentVersion: data.consent_version });
    }),
    async pseudoAvailable(pseudo) {
      try {
        const { data, error } = await (await deps.getClient()).rpc('pseudo_available', { p: pseudo.trim() });
        return !error && typeof data === 'boolean' ? data : null;
      } catch { return null; }
    },
    saveProfile: ({ pseudo, declaredSessionCount }) => guard(async (c) => {
      const { data: u } = await c.auth.getUser();
      if (!u.user) return fail('Connexion requise.');
      // Consentement : date ET version du texte accepté, toujours ensemble.
      const { error } = await c.from('profiles').upsert({
        user_id: u.user.id, pseudo: pseudo.trim(), app_version: deps.appVersion ?? null,
        declared_session_count: declaredSessionCount, consent_at: now().toISOString(), consent_version: CONSENT_VERSION,
      }, { onConflict: 'user_id' });
      if (error?.code === '23505') return fail(MESSAGES.pseudoTaken.title); // pris entre-temps par quelqu'un d'autre
      if (error?.message?.includes('pseudo_rules')) return fail(MESSAGES.pseudoRules.title);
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
        if (!userId) return failed('Connexion requise.');
        currentUserId = userId;
        if (!opts.isDemo && belongsToAnotherAccount(userId, storage)) return failed(OTHER_ACCOUNT.message);
        if (opts.confirmDeletions && !opts.isDemo) {
          // Avant tout effacement, une photo complète de la copie en ligne : si elle échoue, on n'efface rien.
          const reader = await readerFor();
          const live = await reader.readLive();
          if (!live) return failed('La copie en ligne est illisible : rien n’a été effacé.');
          await reader.insertSnapshot(snapshotOf(live), now().toISOString());
        }
        const result = await runSync(data, {
          confirmDeletions: opts.confirmDeletions,
          transport: createRestTransport({
            url: deps.url, publishableKey: deps.publishableKey, userId,
            getAccessToken: async () => (await c.auth.getSession()).data.session?.access_token ?? '',
          }),
          store: createLocalStorageStateStore(storage, syncStateKeyFor(userId)),
          isDemo: opts.isDemo, onProgress: opts.onProgress, now,
        });
        const checked = result.verification;
        if (checked && !opts.isDemo) {
          const verified = result.status === 'ok' && checked.match;
          if (verified) await maybeSnapshot(data);
          // Espace admin : le nombre de séances du téléphone est noté à chaque envoi qui a atteint le serveur
          // (un écart reste ainsi visible) ; la date de dernière sauvegarde seulement s'il est vérifié. Jamais bloquant.
          try {
            await c.from('profiles').update({
              declared_session_count: checked.local.sessions + checked.local.cardio,
              ...(deps.appVersion ? { app_version: deps.appVersion.slice(0, 40) } : {}),
              ...(verified ? { last_sync_at: now().toISOString() } : {}),
            }).eq('user_id', userId);
          } catch { /* sans importance */ }
        }
        return result;
      } catch (e) { return failed(translateAuthError(e)); }
      } finally { release(); }
    },
    async pendingRemovals(data) {
      try {
        const c = await deps.getClient();
        const { data: s } = await c.auth.getSession();
        const userId = s.session?.user.id;
        if (!userId || !storage) return 0;
        const state = createLocalStorageStateStore(storage, syncStateKeyFor(userId)).load();
        return computePlan(data, state, now().toISOString()).guards.reduce((a, g) => a + g.missing, 0);
      } catch { return 0; }
    },
    markImportCompleted: (declaredSessionCount) => guard(async (c) => {
      const { data: u } = await c.auth.getUser();
      if (!u.user) return fail('Connexion requise.');
      const t = now().toISOString();
      const { error } = await c.from('profiles').update({ import_completed_at: t, last_sync_at: t, declared_session_count: declaredSessionCount }).eq('user_id', u.user.id);
      return error ? fail('Impossible d’enregistrer la fin de l’envoi.') : ok(undefined);
    }),
    deleteAccount: () => guard(async (c) => {
      const { data: u } = await c.auth.getUser();
      const uid = u.user?.id;
      if (!uid) return fail('Connexion requise.');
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
        appVersion: (r.app_version as string) ?? null, lastSeenAt: (r.last_seen_at as string) ?? null,
      })));
    }),
    adminUsageStats: () => guard(async (c) => {
      const { data, error } = await c.rpc('admin_usage_stats');
      if (error || !data) return fail('Statistiques indisponibles.');
      const d = data as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
      const list = (k: string) => (Array.isArray(d[k]) ? (d[k] as Record<string, any>[]) : []); // eslint-disable-line @typescript-eslint/no-explicit-any
      return ok({
        accounts: Number(d.accounts ?? 0), withSessions: Number(d.with_sessions ?? 0),
        active7d: Number(d.active_7d ?? 0), active30d: Number(d.active_30d ?? 0),
        sessionsTotal: Number(d.sessions_total ?? 0), cardioTotal: Number(d.cardio_total ?? 0),
        avgSetsPerSession: d.avg_sets_per_session == null ? null : Number(d.avg_sets_per_session),
        avgMinutesPerSession: d.avg_minutes_per_session == null ? null : Number(d.avg_minutes_per_session),
        perWeek: list('per_week').map((w) => ({ week: String(w.week), sessions: Number(w.sessions), people: Number(w.people) })),
        topExercises: list('top_exercises').map((x) => ({ name: String(x.name), sets: Number(x.sets), people: Number(x.people) })),
        modes: list('modes').map((x) => ({ mode: String(x.mode), people: Number(x.people) })),
        versions: list('versions').map((x) => ({ version: String(x.version), people: Number(x.people) })),
        people: list('people').map((x) => ({ pseudo: String(x.pseudo), sessions: Number(x.sessions), sessions30d: Number(x.sessions_30d), lastSession: x.last_session ?? null })),
      });
    }),
    adminErrorLog: () => guard(async (c) => {
      const { data, error } = await c.rpc('admin_error_log');
      if (error || !data) return fail('Journal indisponible.');
      const d = data as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
      const list = (k: string) => (Array.isArray(d[k]) ? (d[k] as Record<string, any>[]) : []); // eslint-disable-line @typescript-eslint/no-explicit-any
      return ok({
        total30d: Number(d.total_30d ?? 0),
        groups: list('groups').map((g) => ({ message: String(g.message), times: Number(g.times), people: (g.people ?? []) as string[], lastSeen: String(g.last_seen), versions: (g.versions ?? []) as string[] })),
        recent: list('recent').map((r) => ({ createdAt: String(r.created_at), pseudo: String(r.pseudo), appVersion: r.app_version ?? null, screen: r.screen ?? null, message: String(r.message), userAgent: String(r.user_agent ?? '') })),
      });
    }),
    adminPeople: () => guard(async (c) => {
      const { data, error } = await c.rpc('admin_people');
      if (error || !data) return fail('Détails indisponibles.');
      return ok(parseAdminPeople(data));
    }),
    adminUserHabits: () => guard(async (c) => {
      const { data, error } = await c.rpc('admin_user_habits');
      if (error || !data) return fail('Habitudes indisponibles.');
      const rows = ((data as Record<string, any>).people ?? []) as Record<string, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
      // Programmes par personne : un échec ici n'empêche jamais d'afficher le reste.
      const programsByPseudo = new Map<string, { programs: { name: string; sessions: number }[]; mode: 'simple' | 'complete' }>();
      try {
        const { data: progs, error: progsError } = await c.rpc('admin_user_programs');
        if (!progsError && Array.isArray(progs)) {
          for (const p of progs as Record<string, any>[]) { // eslint-disable-line @typescript-eslint/no-explicit-any
            programsByPseudo.set(String(p.pseudo), {
              mode: p.mode === 'simple' ? 'simple' : 'complete',
              programs: ((p.programs ?? []) as Record<string, any>[]).map((g) => ({ name: String(g.name), sessions: Number(g.sessions) })), // eslint-disable-line @typescript-eslint/no-explicit-any
            });
          }
        }
      } catch { /* sans importance */ }
      const nums = (o: unknown) => Object.fromEntries(Object.entries((o ?? {}) as Record<string, unknown>).map(([k, v]) => [k, Number(v)]));
      return ok(rows.map((r) => ({
        pseudo: String(r.pseudo), appVersion: r.app_version ?? null, accountAgeDays: Number(r.account_age_days ?? 0), lastSeen: r.last_seen ?? null,
        opens30d: Number(r.opens_30d ?? 0), activeDays30d: Number(r.active_days_30d ?? 0),
        weekdays: nums(r.weekdays), hours: nums(r.hours),
        features: ((r.features ?? []) as Record<string, any>[]).map((f) => ({ name: String(f.name), detail: f.detail ?? null, count: Number(f.count) })), // eslint-disable-line @typescript-eslint/no-explicit-any
        sessionsStarted: Number(r.sessions_started ?? 0), sessionsSaved: Number(r.sessions_saved ?? 0), sessionsAbandoned: Number(r.sessions_abandoned ?? 0),
        programs: programsByPseudo.get(String(r.pseudo))?.programs ?? [],
        mode: programsByPseudo.get(String(r.pseudo))?.mode ?? null,
      })));
    }),
    trackEvents: (events) => guard(async (c) => {
      if (events.length === 0) return ok(undefined);
      const version = deps.appVersion?.slice(0, 40) ?? null;
      const { error } = await c.from('app_events').insert(events.slice(0, 20).map((e) => ({ name: e.name, detail: e.detail?.slice(0, 60) ?? null, app_version: version })));
      // Version à jour pour « qui est à quelle version » : jamais bloquant.
      if (!error && version) { try { const { data: u } = await c.auth.getUser(); if (u.user) await c.from('profiles').update({ app_version: version }).eq('user_id', u.user.id); } catch { /* sans importance */ } }
      return error ? fail('Événement non enregistré.') : ok(undefined);
    }),
    reportError: (r) => guard(async (c) => {
      const { error } = await c.from('app_errors').insert({
        app_version: deps.appVersion?.slice(0, 40) ?? null,
        screen: r.screen?.slice(0, 100) ?? null,
        message: r.message.slice(0, 500) || 'Erreur sans message',
        stack: r.stack?.slice(0, 2000) ?? null,
        user_agent: r.userAgent?.slice(0, 300) ?? null,
      });
      return error ? fail('Erreur non enregistrée.') : ok(undefined);
    }),
    readCloud: (source) => guard(async () => {
      const d = await (await readerFor()).read(source);
      return d ? ok(d) : fail('Aucune sauvegarde en ligne trouvée.');
    }),
    async checkAllSent(local) {
      const r = await checkAllSent({ local, sync: (d) => this.sync(d), readLive: async () => (await readerFor()).readLive() });
      return r.ok === true ? ok(undefined) : fail((r as { message: string }).message);
    },
    async pullAtStartup(local) {
      try {
        const c = await deps.getClient();
        const { data: s } = await c.auth.getSession();
        const userId = s.session?.user.id;
        if (!userId || !storage) return { kind: 'skipped', reason: 'no-session' };
        currentUserId = userId;
        return await pullFromAccount({
          local,
          store: createLocalStorageStateStore(storage, syncStateKeyFor(userId)),
          sync: (d) => this.sync(d),
          readLive: async () => (await readerFor()).readLive(),
          keepCopy: (d) => keepCopyBeforeAccount(d, storage, now().toISOString()),
          now,
        });
      } catch { return { kind: 'skipped', reason: 'read-failed' }; }
    },
    listSnapshots: () => guard(async () => ok(await (await readerFor()).listSnapshots())),
    lastSuccessfulSyncAt() {
      if (!storage || !currentUserId) return null;
      try { return parseSyncState(storage.getItem(syncStateKeyFor(currentUserId))).lastSuccessAt ?? null; } catch { return null; }
    },
  };
}

export { canStartAccount, hasContent };
