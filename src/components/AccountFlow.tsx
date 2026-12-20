import { friendsEnabled } from '@/lib/friendsLaunch';
import { latestVersion, isOutdated, usagePattern, featureLabel, demoHabits } from '@/lib/adminHabits';
import { createContext, useContext, useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Mail, Lock, RefreshCw, Users, Cloud, CheckCircle2, AlertTriangle, Check, ChevronRight, Download, Upload, Shield, Star, Database, Eye } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import type { AppData } from '@/lib/types';
import { clearStoredData, saveData } from '@/lib/storage';
import { EXPORT_MESSAGES, exportBackup, parseBackupFile, type ExportOutcome } from '@/lib/backupFile';
import { eraseDeviceAndRestart } from '@/lib/eraseDevice';
import { addMissingFromCloud, countOf } from '@/lib/cloudSync/cloudData';
import { backupStatus } from '@/lib/cloudSync/backupStatus';
import { cloudAccountsAvailable } from '@/lib/cloudSync/client';
import { currentChannel } from '@/lib/appChannel';
import { readAppVersion } from '@/lib/appVersion';
import { forceUpdate } from '@/lib/forceUpdate';
import { getSharedAccountService } from '@/lib/cloudSync/sharedService';
import OnboardingAccount, { ONB_VIEWS, type OnbView } from '@/components/OnboardingAccount';
import {
  CONSENT_TEXT, MESSAGES, DELETE_ACCOUNT_TEXT, MIN_PASSWORD_LENGTH, canStartAccount, hasContent, isValidEmail,
  suggestPseudo, validateSignup, SESSION_EXPIRED, type AccountSession, type AdminUser, type CloudAccountService, type ErrorLog, type UsageStats, type UserHabits, type SignupErrors,
} from '@/lib/cloudSync/account';

// Parcours de compte + sauvegarde cloud (étape 5 du plan), réutilisable : l'accueil du premier lancement
// l'affiche avec allowSignup ; l'onglet Amis (FriendsTab) l'affiche sans création de compte. Les données du téléphone restent la
// référence : l'envoi est à sens unique, rien ici ne modifie AppData.

type View =
  | 'loading' | 'home' | 'signup' | 'code' | 'login' | 'forgot' | 'forgotCode' | 'newPassword'
  | 'finishProfile' | 'upload' | 'resume' | 'ready' | 'account' | 'privacy' | 'leave' | 'import' | 'delete' | 'admin' | 'save' | 'passwordIntro';

const newest = (a: string | null | undefined, b: string | null | undefined): string | null =>
  !a ? (b ?? null) : !b ? a : Date.parse(a) >= Date.parse(b) ? a : b;

const inputCls =
  'w-full min-h-[44px] rounded-lg border border-border bg-background/60 px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const primaryBtn = 'btn-neon touch-target w-full rounded-lg px-4 text-sm font-semibold disabled:opacity-50';
const linkBtn = 'touch-target text-sm text-accent-blue underline-offset-2 hover:underline';

// Sans strictNullChecks, TypeScript ne réduit pas l'union Result : on lit le message à part.
const errMsg = (r: unknown): string => {
  const { message, detail } = r as { message?: string; detail?: string };
  return `${message ?? 'Une erreur est survenue.'}${detail ? ` ${detail}` : ''}`;
};

const sessionCount = (d: AppData) => (d.sessions?.length ?? 0) + (d.cardioSessions?.length ?? 0);

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return 'jamais';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'jamais';
  return d.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function formatAgo(iso: string | null | undefined, now = Date.now()): string | null {
  const t = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(t)) return null;
  const min = Math.max(0, Math.floor((now - t) / 60_000));
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} heure${h > 1 ? 's' : ''}`;
  const j = Math.floor(h / 24);
  return `il y a ${j} jour${j > 1 ? 's' : ''}`;
}

// Dans la feuille « Mon compte » de l'onglet Amis, l'écran n'occupe pas toute la page.
const EmbeddedContext = createContext(false);
// Quand l'hôte affiche déjà « Mon compte » comme titre, la page principale ne le répète pas.
const HideTitleContext = createContext(false);
// Page secondaire qui se referme par la flèche : elle repart vers la droite avant de disparaître.
const LeavingContext = createContext(false);
// Dernier compte connu : rouvrir « Réglages » affiche tout de suite la page, sans écran de chargement.
let known: { session: AccountSession; pseudo: string; lastSyncAt: string | null } | null = null;

function Shell({ title, plain = false, children }: { title: string; plain?: boolean; children: React.ReactNode }) {
  const embedded = useContext(EmbeddedContext);
  const hideTitle = useContext(HideTitleContext) && (title === 'Amis' || title === 'Mon compte');
  const leaving = useContext(LeavingContext);
  // Dans « Moi » : chaque page secondaire arrive par la droite.
  const slide = embedded && title !== 'Mon compte' && title !== 'Amis';
  // Chaque page s'ouvre en haut (la feuille « Mon compte » garde sinon la position de la précédente).
  const topRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    for (let el = topRef.current?.parentElement; el; el = el.parentElement) el.scrollTop = 0;
  }, [title]);
  return (
 <div key={title} ref={topRef} className={embedded ? `pt-2 pb-4 flex flex-col gap-4 ${leaving ? 'animate-page-out' : slide ? 'animate-page-in' : ''} motion-reduce:animate-none` : 'px-4 pt-screen pb-24 max-w-lg mx-auto min-h-[100dvh] flex flex-col gap-4 animate-tab-fade'}>
      {!hideTitle && <div className="flex items-center gap-3">
        {!plain && (
          <div className="w-10 h-10 rounded-full bg-accent-blue/10 border border-accent-blue/30 flex items-center justify-center">
            <Users size={20} className="text-accent-blue" />
          </div>
        )}
        <h1 className={embedded ? 'w-full text-center text-2xl font-bold text-foreground' : 'text-xl font-bold text-foreground'}>{embedded && title === 'Amis' ? 'Mon compte' : title}</h1>
      </div>}
      {children}
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm text-foreground">
      <span>{label}</span>
      {children}
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </label>
  );
}

function ErrorLine({ message }: { message: string | null }) {
  return message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null;
}

const TONES = {
  blue: 'bg-accent-blue/15 text-accent-blue',
  purple: 'bg-accent-purple/15 text-accent-purple',
  pink: 'bg-primary/15 text-primary',
};
type Tone = keyof typeof TONES;

const Tile = ({ tone, icon: Icon }: { tone: Tone; icon: typeof Check }) => (
  <span aria-hidden="true" className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center ${TONES[tone]}`}><Icon size={18} /></span>
);

// Dans « Moi > Réglages » : une icône par ligne, d'une couleur par groupe (`tone`).
function Row({ label, value, onClick, disabled, icon, tone = 'purple' }: { label: string; value?: string; onClick?: () => void; disabled?: boolean; icon?: typeof Check; tone?: Tone }) {
  const cls = 'w-full min-h-[48px] flex items-center gap-3 px-3 text-left text-sm text-foreground disabled:opacity-50';
  return onClick ? (
    <button type="button" disabled={disabled} onClick={onClick} className={`${cls} active:bg-secondary/60`}>
      {icon && <Tile tone={tone} icon={icon} />}
      <span className="flex-1">{label}</span>
      {value && <span className="min-w-0 truncate text-xs text-muted-foreground">{value}</span>}
      <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
    </button>
  ) : (
    <div className={cls}>{icon && <Tile tone={tone} icon={icon} />}<span className="flex-1">{label}</span>{value && <span className="min-w-0 truncate text-xs text-muted-foreground">{value}</span>}</div>
  );
}

// Feuille de confirmation qui monte du bas, près du pouce.
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 animate-tab-fade" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        className="w-full max-w-lg max-h-[85dvh] overflow-y-auto rounded-t-3xl border-t border-accent-purple/40 bg-card px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] flex flex-col gap-3 animate-slide-up">
        <div aria-hidden="true" className="mx-auto h-1.5 w-10 rounded-full bg-border" />
        <h2 className="text-xl font-bold text-foreground">{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function ConsentBox({
  checked, onChange, error, onLearnMore,
}: {
  checked: boolean; onChange: (v: boolean) => void; error?: string; onLearnMore: () => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start gap-3">
        <Checkbox id="consent" checked={checked} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5 h-6 w-6" />
        <label htmlFor="consent" className="text-sm text-foreground leading-snug">{CONSENT_TEXT}</label>
      </div>
      <button type="button" className="touch-target self-start pl-9 text-sm text-accent-blue underline-offset-2 hover:underline" onClick={onLearnMore}>En savoir plus</button>
      {error && <span role="alert" className="text-xs text-destructive pl-9">{error}</span>}
    </div>
  );
}

interface Props {
  data: AppData;
  isDemoMode?: boolean;
  /** Injectable pour les tests ; par défaut, le vrai service Supabase. */
  service?: CloudAccountService;
  /** Injectable pour les tests ; par défaut, selon la version de l'app et les variables d'environnement. */
  available?: boolean;
  /** Création de compte : proposée à l'accueil du premier lancement, jamais depuis l'onglet Amis. */
  allowSignup?: boolean;
  /**
   * Accueil du premier lancement : le compte se crée AVANT que l'historique existe. Avec deferUpload,
   * rien n'est envoyé à la création/connexion : le parcours appelle onAccountReady puis n'affiche plus rien
   * (l'accueil reprend la main). Quand l'historique est saisi ou importé ET vérifié, l'accueil passe
   * uploadNow={true} : l'envoi démarre alors, avec les mêmes garde-fous.
   */
  deferUpload?: boolean;
  /** Appelée quand le compte est prêt (envoi différé) ; reçoit le pseudo du compte quand on le connaît. */
  onAccountReady?: (pseudo?: string) => void;
  uploadNow?: boolean;
  /** Injectables pour les tests. Par défaut : même chemin d'écriture que l'import d'un fichier (Réglages), puis rechargement. */
  /** Écran de départ quand personne n'est connecté (« Crée ton compte » / « Se connecter ») : saute l'écran « Amis ». */
  initialView?: 'signup' | 'login';
  /** Appelée au toucher de « Continuer » sur l'écran « N séances sauvegardées » : l'accueil enchaîne alors. */
  onUploadDone?: (pseudo?: string) => void;
  /** Connexion à un compte déjà sauvegardé depuis un téléphone sans rien : propose tout de suite de restaurer la copie. */
  restoreOnLogin?: boolean;
  /** Habillage du premier démarrage (maquette). Même logique, autre présentation. */
  variant?: 'onboarding';
  /** Écran de connexion de l'onboarding : « Pas de compte ? » renvoie au début du parcours au lieu de la création de compte. */
  onNoAccount?: () => void;
  /** Affiché dans une feuille (onglet Amis) : sans marges de page entière. */
  embedded?: boolean;
  hideTitle?: boolean;
  /** Ajout de l'hôte, placé juste sous l'état de la sauvegarde. */
  extra?: React.ReactNode;
  onAccountView?: (shown: boolean) => void;
  onRestore?: (cloud: AppData) => void;
  /** Page secondaire ouverte : donne à la feuille la fonction qui revient à « Mon compte » (null sur l'accueil du compte). */
  /** `back(true)` : fermeture immédiate (le glissement du doigt a déjà fait partir la page) ; sans argument : la page repart vers la droite. */
  onSubPage?: (back: ((immediate?: boolean) => void) | null) => void;
  /** Onglet Moi : la page du compte devient une liste de réglages (Mon compte, Sauvegarde, Mise à jour). */
  meLayout?: boolean;
  onAdvanced?: (section: string) => void;
  /** Interne : page secondaire en train de repartir vers la droite. */
  leaving?: boolean;
  setLeaving?: (v: boolean) => void;
  /** « Importer un fichier » : outil d'essai de Lisa, visible seulement dans « Muscu DEV ». */
  showImport?: boolean;
  /** Efface le téléphone et revient à la première page (après déconnexion vérifiée ou suppression). */
  onLeft?: () => void;
  /** Par défaut : feuille de partage / téléchargement, comme l'export des Réglages. */
  onSaveFile?: (cloud: AppData) => Promise<unknown> | void;
}

// Même séquence que l'import d'un fichier dans les Réglages : on efface d'abord (saveData refuse sinon de
// remplacer par moins de données), l'intention explicite étant déjà confirmée à l'écran.
const defaultRestore = (cloud: AppData) => {
  clearStoredData();
  saveData(cloud);
  setTimeout(() => window.location.reload(), 400);
};

const AccountFlowInner = ({ data, isDemoMode = false, service, available, allowSignup = true, deferUpload = false, onAccountReady, uploadNow = false, initialView, onUploadDone, restoreOnLogin = false, variant, onNoAccount, embedded = false, onRestore = defaultRestore, onLeft = eraseDeviceAndRestart, showImport = currentChannel() === 'dev', onSaveFile = (d) => exportBackup(d), onSubPage, extra, onAccountView, meLayout = false, onAdvanced, leaving = false, setLeaving = () => {} }: Props) => {
  const isAvailable = available ?? cloudAccountsAvailable();
  const svc = useMemo<CloudAccountService | null>(() => {
    if (service) return service;
    if (!isAvailable) return null;
    return getSharedAccountService();
  }, [service, isAvailable]);

  const [view, setView] = useState<View>(() => (embedded && known ? 'account' : 'loading'));
  const [privacyBack, setPrivacyBack] = useState<View>('signup');
  const [session, setSession] = useState<AccountSession | null>(() => (embedded ? known?.session ?? null : null));
  const [pseudo, setPseudo] = useState(() => (embedded ? known?.pseudo ?? '' : ''));
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(() => (embedded ? known?.lastSyncAt ?? null : null));
  const [startFromScratch, setStartFromScratch] = useState(false);

  // Formulaires
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signupPseudo, setSignupPseudo] = useState('');
  const [pseudoTouched, setPseudoTouched] = useState(false);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<SignupErrors>({});
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [askForce, setAskForce] = useState(false);

  // Envoi
  const [progress, setProgress] = useState<{ sent: number; total: number } | null>(null);
  const [uploadState, setUploadState] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploadCount, setUploadCount] = useState(0);
  const [resume, setResume] = useState<AppData | null>(null);
  const [imported, setImported] = useState<AppData | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [admin, setAdmin] = useState(false);
  const [adminUsers, setAdminUsers] = useState<AdminUser[] | null>(null);
  const [adminHabits, setAdminHabits] = useState<UserHabits[] | null>(null);
  const [habitsDemo, setHabitsDemo] = useState(false);
  const [adminWho, setAdminWho] = useState('all');
  const [adminStats, setAdminStats] = useState<UsageStats | null>(null);
  const [adminErrors, setAdminErrors] = useState<ErrorLog | null>(null);
  const uploadRunning = useRef(false);
  const lastSignup = useRef<{ email: string; password: string; at: number } | null>(null);
  const deferRef = useRef({ deferUpload, onAccountReady, uploadNow, content: hasContent(data) });
  deferRef.current = { deferUpload, onAccountReady, uploadNow, content: hasContent(data) };
  const runUploadRef = useRef<() => void>(() => {});
  // Étape « envoi » : différée si l'accueil le demande et que l'historique n'est pas encore prêt.
  const uploadStep = (name?: string): View => {
    const d = deferRef.current;
    if (d.deferUpload && (!d.uploadNow || !d.content)) { d.onAccountReady?.(name); return 'ready'; }
    return 'upload';
  };

  const total = sessionCount(data);
  const content = hasContent(data);
  const homeView: View = initialView ?? 'home';
  // À l'accueil (deferUpload), le compte se crée avant l'historique : pas de blocage « historique vide ».
  // Et jamais de compte vide : l'envoi n'a lieu qu'avec au moins une séance (voir les effets plus bas).
  const gate = deferUpload ? { allowed: true } : canStartAccount(data, startFromScratch);

  // La page « données personnelles » est une vue de l'onglet (pas une route) : on garde les champs saisis et on revient où on était.
  const openPrivacy = (from: View) => { setPrivacyBack(from); setView('privacy'); };

  const reset = (next: View) => {
    setMessage(null); setInfo(null); setErrors({}); setCode(''); setView(next);
  };

  // Accueil du premier lancement, compte déjà rempli : le compte est la référence. On propose de reprendre ses données
  // (aucune page « Mon compte » ici : on ne pourrait pas continuer). Compte vide ou lecture impossible : page du compte.
  const resumeOrAccount = async (): Promise<View> => {
    if (!restoreOnLogin) return 'account';
    const r = await svc.readCloud({ kind: 'live' });
    if (r.ok === false) { setMessage(errMsg(r)); return 'account'; }
    const cloud = (r as { value: AppData }).value;
    // Un programme sans séance compte aussi : après une déconnexion, il doit revenir.
    if (!hasContent(cloud)) return 'account';
    setResume(cloud);
    return 'resume';
  };

  // Au premier affichage : une session existe-t-elle déjà ?
  useEffect(() => {
    if (!svc || isDemoMode) return;
    let alive = true;
    (async () => {
      const s = await svc.getSession();
      if (!alive) return;
      if (!s) { known = null; setView(homeView); return; }
      setSession(s);
      const p = await svc.getProfile();
      if (!alive) return;
      if (!p.ok) {
        if ((p as { message: string }).message === SESSION_EXPIRED) { setSession(null); setMessage(errMsg(p)); setView('login'); return; }
        setMessage(errMsg(p)); setView('account'); return;
      }
      if (!p.value || !p.value.consentVersion) { setView('finishProfile'); return; }
      setPseudo(p.value.pseudo);
      setLastSyncAt(newest(p.value.lastSyncAt, svc.lastSuccessfulSyncAt()));
      known = { session: s, pseudo: p.value.pseudo, lastSyncAt: newest(p.value.lastSyncAt, svc.lastSuccessfulSyncAt()) };
      const next = p.value.importCompletedAt ? await resumeOrAccount() : uploadStep(p.value.pseudo);
      // Déjà sur une page du compte (ouverte pendant la vérification) : on n'y touche pas.
      setView((now) => (embedded && known && now !== 'loading' && next === 'account' ? now : next));
    })();
    const off = svc.onSessionChange((s) => { if (alive && !s) { known = null; setSession(null); setView(initialView ?? 'login'); } });
    return () => { alive = false; off(); };
  }, [svc, isDemoMode]);

  // L'accueil a fini de préparer l'historique : l'envoi démarre tout seul.
  useEffect(() => {
    if (uploadNow && view === 'ready' && content) { setUploadState('idle'); setView('upload'); }
  }, [uploadNow, view, content]);
  useEffect(() => {
    // Aucun bouton à toucher : dès qu'on arrive sur l'étape d'envoi, il part (« Réessayer » seulement après un échec).
    if (view === 'upload' && uploadState === 'idle' && (!deferUpload || content)) runUploadRef.current();
  }, [view, uploadState, deferUpload, content]);

  // Espace admin : le bouton n'apparaît que si le serveur confirme que ce compte est administrateur.
  useEffect(() => {
    if (!svc || view !== 'account') return;
    let alive = true;
    svc.isAdmin().then((a) => { if (alive) setAdmin(a); });
    return () => { alive = false; };
  }, [svc, view]);

  // Séances du compte retenues par le garde-fou : lues dès l'ouverture de « Mon compte ».
  const [removals, setRemovals] = useState(0);
  const [askRemoval, setAskRemoval] = useState(false);
  useEffect(() => {
    if (view !== 'account' || !svc) return;
    let alive = true;
    void svc.pendingRemovals?.(data).then((n) => { if (alive) setRemovals(n); });
    return () => { alive = false; };
  }, [view, svc, data]);

  const onMain = view === 'account' || view === 'leave' || view === 'delete';
  useEffect(() => { onAccountView?.(onMain); }, [onMain]); // eslint-disable-line react-hooks/exhaustive-deps

  // Depuis une page secondaire, la flèche de la feuille revient à « Mon compte ».
  useEffect(() => {
    const back = view === 'admin' || view === 'import' ? () => reset('account')
      : view === 'save' || (session && (view === 'forgot' || view === 'forgotCode' || view === 'newPassword' || view === 'passwordIntro')) ? () => reset('account')
      : view === 'privacy' ? () => setView(privacyBack) : null;
    // La flèche fait d'abord repartir la page vers la droite.
    onSubPage?.(back && ((immediate?: boolean) => { if (immediate === true) { back(); return; } if (leaving) return; setLeaving(true); setTimeout(() => { setLeaving(false); back(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200); }));
  }, [view, privacyBack, session]);

  const guarded = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setMessage(null); setInfo(null);
    try { await fn(); } finally { setBusy(false); }
  };

  // ───── Indisponible ─────
  if (isDemoMode) {
    return (
      <Shell title="Amis">
        <p className="text-sm text-muted-foreground leading-relaxed">
          Le mode démo n’envoie rien en ligne : les comptes sont désactivés tant qu’il est actif.
        </p>
      </Shell>
    );
  }
  if (!svc) {
    return (
      <div className="px-4 pt-screen pb-24 max-w-lg mx-auto min-h-[100dvh] flex flex-col items-center justify-center text-center gap-4 animate-tab-fade">
        <div className="w-16 h-16 rounded-full bg-accent-blue/10 border border-accent-blue/30 flex items-center justify-center">
          <Users size={28} className="text-accent-blue drop-shadow-[0_0_8px_hsl(var(--accent-blue)/0.7)]" />
        </div>
        <h1 className="text-xl font-bold text-foreground">Amis</h1>
        <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
          Onglet à venir : tu pourras sauvegarder tes séances en ligne et les partager entre amis.
        </p>
      </div>
    );
  }
  if (view === 'loading') {
    return <Shell title="Amis"><p className="text-sm text-muted-foreground">Chargement…</p></Shell>;
  }

  // ───── Actions ─────
  const doSignup = () => guarded(async () => {
    const errs = validateSignup({ email, password, pseudo: signupPseudo, consent });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    // Revenu en arrière après l'envoi du code : le code est déjà parti à cette adresse. On ne le redemande pas
    // (le service refuserait « trop de demandes » alors que le message est bien arrivé).
    const prev = lastSignup.current;
    if (prev && prev.email === email && prev.password === password && Date.now() - prev.at < 55 * 60_000) { reset('code'); return; }
    const r = await svc.signUp(email, password, signupPseudo);
    // « Trop de demandes » : un code est déjà parti il y a moins d'une minute, on passe à l'écran du code sans message rouge.
    if (r.ok === false && r.message !== MESSAGES.tooManyMails.title) { setMessage(errMsg(r)); return; }
    lastSignup.current = { email, password, at: Date.now() };
    reset('code');
  });

  const finishAccountSetup = async (chosenPseudo: string): Promise<boolean> => {
    const saved = await svc.saveProfile({ pseudo: chosenPseudo, declaredSessionCount: total });
    if (!saved.ok) { setMessage(errMsg(saved)); return false; }
    setPseudo(chosenPseudo.trim());
    return true;
  };

  const doVerifySignup = () => guarded(async () => {
    const r = await svc.verifySignupCode(email, code);
    if (!r.ok) { setMessage(errMsg(r)); return; }
    const s = await svc.getSession();
    setSession(s);
    // Le consentement a été donné sur l'écran d'inscription : on l'enregistre dès que le compte existe.
    if (await finishAccountSetup(signupPseudo)) { setUploadState('idle'); reset(uploadStep(signupPseudo)); }
    else { reset('finishProfile'); }
  });

  const doResend = (kind: 'signup' | 'reset') => guarded(async () => {
    const r = kind === 'signup' ? await svc.resendSignupCode(email) : await svc.requestPasswordReset(email);
    // Pas de message rouge « trop de demandes » : le bouton n'est cliquable qu'après le chrono, et un code récent est déjà en route.
    if (r.ok === false && r.message !== MESSAGES.tooManyMails.title) setMessage(errMsg(r));
    else setInfo('Un nouveau code vient d’être envoyé.');
  });

  const doLogin = () => guarded(async () => {
    if (!isValidEmail(email) || !password) { setMessage('Entre ton e-mail et ton mot de passe.'); return; }
    const r = await svc.signIn(email, password);
    if (!r.ok) { setMessage(errMsg(r)); return; }
    const s = await svc.getSession();
    setSession(s);
    const p = await svc.getProfile();
    if (!p.ok) { setMessage(errMsg(p)); return; }
    if (!p.value || !p.value.consentVersion) { setSignupPseudo(p.value?.pseudo || suggestPseudo(email)); reset('finishProfile'); return; }
    setPseudo(p.value.pseudo);
    setLastSyncAt(newest(p.value.lastSyncAt, svc.lastSuccessfulSyncAt()));
    reset(p.value.importCompletedAt ? await resumeOrAccount() : uploadStep(p.value.pseudo));
  });

  const doForgot = () => guarded(async () => {
    if (!isValidEmail(email)) { setMessage('Adresse e-mail non valide.'); return; }
    const r = await svc.requestPasswordReset(email);
    if (!r.ok) { setMessage(errMsg(r)); return; }
    reset('forgotCode');
  });

  const doVerifyReset = () => guarded(async () => {
    const r = await svc.verifyResetCode(email, code);
    if (!r.ok) { setMessage(errMsg(r)); return; }
    setPassword('');
    reset('newPassword');
  });

  const doNewPassword = () => guarded(async () => {
    if (password.length < MIN_PASSWORD_LENGTH) { setMessage(`${MIN_PASSWORD_LENGTH} caractères minimum.`); return; }
    const r = await svc.setNewPassword(password);
    if (!r.ok) { setMessage(errMsg(r)); return; }
    const s = await svc.getSession();
    setSession(s);
    const p = await svc.getProfile();
    if (p.ok && p.value?.consentVersion) {
      setPseudo(p.value.pseudo);
      setLastSyncAt(newest(p.value.lastSyncAt, svc.lastSuccessfulSyncAt()));
      reset(p.value.importCompletedAt ? await resumeOrAccount() : uploadStep(p.value.pseudo));
    } else { setSignupPseudo(p.ok && p.value?.pseudo ? p.value.pseudo : suggestPseudo(email)); reset('finishProfile'); }
  });

  const doFinishProfile = () => guarded(async () => {
    const errs = validateSignup({ email: session?.email || email || 'x@x.xx', password: 'x'.repeat(MIN_PASSWORD_LENGTH), pseudo: signupPseudo, consent });
    setErrors({ pseudo: errs.pseudo, consent: errs.consent });
    if (errs.pseudo || errs.consent) return;
    if (await finishAccountSetup(signupPseudo)) { setUploadState('idle'); reset(uploadStep(signupPseudo)); }
  });

  const runUpload = async () => {
    if (uploadRunning.current) return;
    uploadRunning.current = true;
    setUploadState('running'); setUploadMsg(null); setProgress(null);
    try {
      const r = await svc.sync(data, { isDemo: isDemoMode, onProgress: setProgress });
      if (r.status === 'ok' && r.verification?.match) {
        const marked = await svc.markImportCompleted(total);
        if (!marked.ok) { setUploadState('error'); setUploadMsg(errMsg(marked)); return; }
        setUploadCount(r.verification.remote.sessions + r.verification.remote.cardio);
        setLastSyncAt(new Date().toISOString());
        setUploadState('done');
      } else if (r.status === 'blocked-guard') {
        setUploadState('error');
        setUploadMsg('Ton téléphone semble avoir perdu des séances : par sécurité, rien n’a été modifié en ligne.');
      } else {
        setUploadState('error');
        setUploadMsg(r.error ?? 'L’envoi n’est pas complet. Tes données sont intactes : réessaie.');
      }
    } finally { uploadRunning.current = false; }
  };

  runUploadRef.current = () => { void runUpload(); };

  const doSyncNow = async () => {
    if (uploadRunning.current) return;
    uploadRunning.current = true;
    setBusy(true); setMessage(null); setInfo(null);
    try {
      const r = await svc.sync(data, { isDemo: isDemoMode });
      if (r.status === 'ok') {
        setLastSyncAt(new Date().toISOString());
        setInfo('Sauvegarde à jour.');
      } else if (r.status === 'blocked-guard') {
        setMessage('Ton téléphone semble avoir perdu des séances : par sécurité, rien n’a été effacé en ligne.');
        setRemovals((await svc.pendingRemovals?.(data)) ?? 0);
      } else setMessage(r.error ?? 'La sauvegarde n’a pas abouti. Réessaie.');
    } finally { uploadRunning.current = false; setBusy(false); }
  };

  // Sortie du garde-fou : récupérer ce qui manque, ou confirmer que c'était voulu.
  const recoverMissing = () => guarded(async () => {
    const r = await svc.readCloud({ kind: 'live' });
    if (!r.ok) { setMessage(errMsg(r)); return; }
    onRestore(addMissingFromCloud(data, (r as { value: AppData }).value));
  });
  const confirmRemoval = () => guarded(async () => {
    const r = await svc.sync(data, { isDemo: isDemoMode, confirmDeletions: true });
    setAskRemoval(false);
    if (r.status !== 'ok') { setMessage(r.error ?? 'Rien n’a pu être effacé. Réessaie.'); return; }
    setRemovals(0); setLastSyncAt(new Date().toISOString()); setInfo('Sauvegarde à jour.');
  });

  const doDelete = () => guarded(async () => {
    const r = await svc.deleteAccount();
    if (!r.ok) { setMessage(errMsg(r)); return; }
    if (data.setupComplete) { onLeft(); return; }
    known = null; setSession(null); setPassword(''); setAdmin(false); setLastSyncAt(null); reset(homeView);
  });

  const openAdmin = () => guarded(async () => {
    const r = await svc.adminListUsers();
    if (!r.ok) { setMessage(errMsg(r)); return; }
    setAdminUsers((r as { value: AdminUser[] }).value);
    // Usage et erreurs : un échec ici n'empêche jamais d'ouvrir la liste des inscrits.
    const [stats, errors, habits] = await Promise.all([svc.adminUsageStats?.().catch(() => null), svc.adminErrorLog?.().catch(() => null), svc.adminUserHabits?.().catch(() => null)]);
    setAdminHabits(habits && habits.ok ? (habits as { value: UserHabits[] }).value : null);
    setAdminStats(stats && stats.ok ? (stats as { value: UsageStats }).value : null);
    setAdminErrors(errors && errors.ok ? (errors as { value: ErrorLog }).value : null);
    setView('admin');
  });

  const doSignOut = () => guarded(async () => {
    const r = await svc.signOut();
    if (!r.ok) { setMessage(errMsg(r)); return; }
    known = null; setSession(null); setPassword(''); reset(homeView);
  });

  // Depuis l'appli : se déconnecter efface le téléphone, seulement si tout est relu dans le compte (plan §13).
  const doLeave = () => guarded(async () => {
    const still = await svc.getProfile();
    if (still.ok === false && still.message === SESSION_EXPIRED) { setSession(null); reset('login'); setMessage(errMsg(still)); return; }
    const checked = await svc.checkAllSent(data);
    if (!checked.ok) { setMessage(errMsg(checked)); return; }
    const r = await svc.signOut();
    if (!r.ok) { setMessage(errMsg(r)); return; }
    onLeft();
  });
  const askSignOut = () => { if (data.setupComplete) reset('leave'); else doSignOut(); };

  const doExport = () => guarded(async () => {
    const outcome = await onSaveFile(data);
    const m = outcome ? EXPORT_MESSAGES[outcome as ExportOutcome] : undefined;
    if (m) setInfo(`${m.title}. ${m.description}`);
  });
  const pickImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMessage(null); setInfo(null);
    try { setImported(await parseBackupFile(file)); setView('import'); }
    catch (err) { setMessage(err instanceof Error ? err.message : 'Fichier JSON invalide.'); }
  };

  // ───── Écrans ─────
  const emailField = (
    <Field label="Adresse e-mail" error={errors.email}>
      <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off"
        className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
    </Field>
  );
  const codeField = (
    <Field label="Code à 6 chiffres reçu par e-mail">
      <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]*"
        className={`${inputCls} tracking-[0.4em] text-center text-lg`} value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
    </Field>
  );
  const pseudoField = (
    <Field label="Pseudo" error={errors.pseudo}>
      <input type="text" autoComplete="nickname" maxLength={60} className={inputCls} value={signupPseudo}
        onChange={(e) => { setPseudoTouched(true); setSignupPseudo(e.target.value); }} />
    </Field>
  );

  if (variant === 'onboarding' && ONB_VIEWS.includes(view)) {
    return (
      <OnboardingAccount
        view={view as OnbView}
        email={email} setEmail={(v) => { setEmail(v); if (!pseudoTouched) setSignupPseudo(suggestPseudo(v)); }} password={password} setPassword={setPassword}
        pseudo={signupPseudo} setPseudo={(v) => { setPseudoTouched(true); setSignupPseudo(v); }}
        consent={consent} setConsent={setConsent} errors={errors} message={message} info={info} busy={busy}
        code={code} setCode={setCode} allowSignup={allowSignup} onNoAccount={onNoAccount} signedIn={!!session}
        actions={{
          signup: doSignup, verifySignup: doVerifySignup, resend: doResend, login: doLogin, forgot: doForgot,
          verifyReset: doVerifyReset, newPassword: doNewPassword, finishProfile: doFinishProfile, go: (v) => reset(v as View),
        }}
        resume={{ count: resume ? countOf(resume) : 0, busy, restore: () => { if (resume) onRestore({ ...resume, setupComplete: true }); } }}
        upload={{
          state: uploadState, sent: progress?.sent ?? 0, total: progress?.total ?? 0, count: uploadCount, message: uploadMsg,
          retry: runUpload, done: () => (onUploadDone ? onUploadDone(pseudo) : reset('account')),
        }}
      />
    );
  }

  if (view === 'import' && imported) {
    return (
      <Shell title="Importer ce fichier ?">
        <p className="text-sm text-foreground leading-relaxed">
          {imported.sessions.length} séance{imported.sessions.length > 1 ? 's' : ''} et {imported.workoutTypes.length} type{imported.workoutTypes.length > 1 ? 's' : ''} de séance.
          Ce fichier remplacera les données de ce téléphone, puis celles de ton compte.
        </p>
        <button type="button" className={primaryBtn} onClick={() => onRestore(imported)}>Remplacer par ce fichier</button>
        <button type="button" className={linkBtn} onClick={() => { setImported(null); reset('account'); }}>Annuler</button>
      </Shell>
    );
  }

  if (view === 'admin') {
    // Dernière sauvegarde la plus récente en premier ; « jamais » à la fin.
    const savedAt = (u: AdminUser) => (u.lastSyncAt ? Date.parse(u.lastSyncAt) : 0);
    const users = [...(adminUsers ?? [])].sort((a, b) => savedAt(b) - savedAt(a)).map((u) => ({
      ...u,
      status: !u.importCompletedAt ? 'compte créé' : u.declaredSessionCount != null && u.cloudSessionCount === u.declaredSessionCount ? 'sauvegarde à jour' : 'à vérifier',
    }));
    const toCheck = users.filter((u) => u.status === 'à vérifier').length;
    const latest = latestVersion(users.map((u) => u.appVersion));
    const behind = users.filter((u) => isOutdated(u.appVersion, latest)).length;
    const habitsShown = habitsDemo ? demoHabits() : adminHabits ?? [];
    // Choix de la personne : « tout le monde » ou une seule, pour les cartes, les habitudes et l'usage.
    const pseudos = Array.from(new Set([...users.map((u) => u.pseudo || '(sans pseudo)'), ...(habitsDemo ? habitsShown.map((h) => h.pseudo) : [])]));
    const only = (name: string) => adminWho === 'all' || adminWho === name;
    // Mise en page « liste groupée » : titres de section discrets, cartes à rangées séparées par un filet fin,
    // intitulé à gauche et valeur à droite. Mêmes informations qu'avant, mieux rangées.
    const sectionTitle = 'px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground';
    const group = 'glass-card divide-y divide-border text-sm';
    const row = 'flex items-baseline justify-between gap-4 px-4 py-2.5';
    const subRow = 'flex items-baseline justify-between gap-4 py-2 pl-8 pr-4';
    const tile = 'rounded-2xl border border-border bg-card px-3 py-3 text-xs leading-tight text-muted-foreground';
    const tileNumber = 'mb-1 block text-2xl font-bold tabular-nums tracking-tight';
    const Line = ({ label, children, warn = false }: { label: string; children: React.ReactNode; warn?: boolean }) => (
      <p className={row}><span className="shrink-0 text-muted-foreground">{label}</span><span className={`text-right ${warn ? 'text-warning' : 'text-foreground'}`}>{children}</span></p>
    );
    return (
      <Shell title="Espace admin" plain>
        <p className="px-1 text-sm text-muted-foreground">Jamais le contenu des séances.</p>

        <div className="grid grid-cols-2 gap-3">
          <p className={tile}><span className={`${tileNumber} text-accent-blue`}>{users.length}</span>inscrit{users.length > 1 ? 's' : ''}</p>
          <p className={tile}><span className={`${tileNumber} ${toCheck > 0 ? 'text-warning' : 'text-success'}`}>{toCheck}</span>à vérifier</p>
        </div>
        {latest && (
          <p className="px-1 text-xs text-muted-foreground">
            Dernière version : v{latest} · {behind === 0 ? 'tout le monde est à jour' : `${behind} personne${behind > 1 ? 's' : ''} en retard`}
          </p>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="admin-who" className={sectionTitle}>Personne</label>
          <select id="admin-who" value={pseudos.includes(adminWho) ? adminWho : 'all'} onChange={(e) => setAdminWho(e.target.value)}
            className="touch-target h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground">
            <option value="all">Voir tout le monde</option>
            {pseudos.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>

        <section aria-label="Inscrits" className="flex flex-col gap-2">
          <h2 className={sectionTitle}>Inscrits</h2>
          <ul className="flex flex-col gap-3">
            {users.filter((u) => only(u.pseudo || '(sans pseudo)')).map((u) => {
              const ok = u.status === 'sauvegarde à jour';
              const late = isOutdated(u.appVersion, latest);
              const pct = u.declaredSessionCount ? Math.min(100, Math.round((u.cloudSessionCount / u.declaredSessionCount) * 100)) : ok ? 100 : 0;
              return (
                <li key={u.userId} className="glass-card overflow-hidden text-sm">
                  <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-3">
                    <div className="min-w-0">
                      <p className="text-base font-semibold tracking-tight text-foreground">{u.pseudo || '(sans pseudo)'}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground break-all">{u.email}</p>
                    </div>
                    <p className="shrink-0 flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-foreground">
                      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-success' : u.status === 'à vérifier' ? 'bg-warning' : 'bg-muted-foreground'}`} />{u.status}
                    </p>
                  </div>
                  <div aria-hidden="true" className="mx-4 mb-3 h-1 rounded-full bg-border overflow-hidden"><div className={`h-full rounded-full ${u.status === 'à vérifier' ? 'bg-warning' : 'bg-accent-blue'}`} style={{ width: `${pct}%` }} /></div>
                  <div className="divide-y divide-border border-t border-border text-xs">
                    <Line label="Séances enregistrées">{u.cloudSessionCount}</Line>
                    <Line label="Version" warn={late}>{u.appVersion ? `v${u.appVersion}` : 'inconnue'}{late && ` · en retard (dernière : v${latest})`}</Line>
                    <Line label="Inscrit le">{formatWhen(u.createdAt)}</Line>
                    <Line label="Dernière ouverture">{u.lastSeenAt ? formatWhen(u.lastSeenAt) : 'pas encore notée'}{formatAgo(u.lastSeenAt) && ` · ${formatAgo(u.lastSeenAt)}`}</Line>
                    <Line label="Dernière sauvegarde">{formatWhen(u.lastSyncAt)}{formatAgo(u.lastSyncAt) && ` · ${formatAgo(u.lastSyncAt)}`}</Line>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {adminHabits && (
          <section aria-label="Habitudes" className="flex flex-col gap-2">
            <h2 className={sectionTitle}>Habitudes · 30 derniers jours</h2>
            {habitsDemo && <p className="px-1 text-xs text-warning">Exemple avec des personnes fictives : rien de réel ici.</p>}
            {!habitsDemo && adminHabits.length === 0 && <p className="px-1 text-sm text-muted-foreground">Rien d’enregistré pour l’instant.</p>}
            <ul className="flex flex-col gap-3">
              {habitsShown.filter((h) => only(h.pseudo)).map((h) => (
                <li key={h.pseudo} className="glass-card overflow-hidden text-xs">
                  <p className="px-4 pt-3.5 pb-2.5 text-base font-semibold tracking-tight text-foreground">{h.pseudo}</p>
                  <div className="divide-y divide-border border-t border-border">
                    <Line label="Mode">{h.mode === 'simple' ? 'Simple' : h.mode === 'complete' ? 'Complet' : 'inconnu'}</Line>
                    <Line label="Ouvertures">{h.opens30d} sur {h.activeDays30d} jour{h.activeDays30d > 1 ? 's' : ''}</Line>
                    <Line label="Habitude">{usagePattern(h)}</Line>
                    <Line label="Séances commencées">{h.sessionsStarted}</Line>
                    <Line label="Séances enregistrées">{h.sessionsSaved}</Line>
                    {h.sessionsAbandoned > 0 && <Line label="Séances abandonnées" warn>{h.sessionsAbandoned}</Line>}
                    <Line label="Programmes">{h.programs.length === 0 ? 'aucun' : h.programs.length}</Line>
                    {h.programs.map((p) => (
                      <p key={p.name} className={subRow}><span className="text-muted-foreground">{p.name}</span><span className="text-right text-foreground">{p.sessions} séance{p.sessions > 1 ? 's' : ''}</span></p>
                    ))}
                    {h.features.length > 0 && <p className="px-4 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Fonctions utilisées</p>}
                    {h.features.map((f) => (
                      <p key={`${f.name}-${f.detail}`} className={subRow}><span className="text-muted-foreground">{featureLabel(f.name, f.detail)}</span><span className="text-right text-foreground">×{f.count}</span></p>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            <button type="button" className={`${linkBtn} self-start px-1`} onClick={() => { setHabitsDemo((v) => !v); setAdminWho('all'); }}>{habitsDemo ? 'Revenir aux vraies données' : 'Voir un exemple avec de faux logs'}</button>
          </section>
        )}

        {adminStats && (
          <section aria-label="Usage" className="flex flex-col gap-3">
            <h2 className={sectionTitle}>Usage</h2>
            <div className="grid grid-cols-3 gap-2">
              <p className={tile}><span className={`${tileNumber} text-accent-blue`}>{adminStats.active7d}</span>actifs sur 7 jours</p>
              <p className={tile}><span className={`${tileNumber} text-accent-blue`}>{adminStats.active30d}</span>actifs sur 30 jours</p>
              <p className={tile}><span className={`${tileNumber} text-accent-blue`}>{adminStats.sessionsTotal}</span>séances{adminStats.cardioTotal > 0 && ` + ${adminStats.cardioTotal} cardio`}</p>
            </div>
            {(adminStats.avgSetsPerSession != null || adminStats.avgMinutesPerSession != null) && (
              <p className="px-1 text-xs text-muted-foreground">En moyenne : {adminStats.avgSetsPerSession ?? '?'} séries et {adminStats.avgMinutesPerSession ?? '?'} min par séance.</p>
            )}
            <div className="flex flex-col gap-1.5">
              <h3 className={sectionTitle}>Par personne</h3>
              <div className={`${group} text-xs`}>
                {adminStats.people.filter((p) => only(p.pseudo)).map((p) => (
                  <div key={p.pseudo} className="flex flex-col gap-0.5 px-4 py-2.5">
                    <p className="font-medium text-foreground">{p.pseudo}</p>
                    <p className="text-muted-foreground">{p.sessions} séance{p.sessions > 1 ? 's' : ''} · {p.sessions30d} sur 30 j · dernière : {p.lastSession ? formatWhen(p.lastSession) : 'jamais'}</p>
                  </div>
                ))}
                {adminStats.people.length === 0 && <p className={`${row} text-muted-foreground`}>Aucune séance enregistrée.</p>}
              </div>
            </div>
            {adminStats.topExercises.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <h3 className={sectionTitle}>Exercices les plus faits</h3>
                <div className={`${group} text-xs`}>
                  {adminStats.topExercises.map((x) => <p key={x.name} className={row}><span className="font-medium text-foreground">{x.name}</span><span className="text-right text-muted-foreground">{x.sets} séries · {x.people} pers.</span></p>)}
                </div>
              </div>
            )}
          </section>
        )}

        {adminErrors && (
          <section aria-label="Erreurs" className="flex flex-col gap-2">
            <h2 className={sectionTitle}>Erreurs · 30 derniers jours</h2>
            {adminErrors.total30d === 0 ? (
              <p className="px-1 text-sm text-muted-foreground">Aucune erreur enregistrée.</p>
            ) : (
              <div className={`${group} text-xs`}>
                {adminErrors.groups.map((g) => (
                  <div key={g.message} className="flex flex-col gap-1 px-4 py-3">
                    <p className="break-words font-medium text-foreground">{g.message}</p>
                    <p className="text-muted-foreground">{g.times} fois · {g.people.join(', ')} · dernière : {formatWhen(g.lastSeen)}{g.versions.length > 0 && ` · v${g.versions.join(', v')}`}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
        <button type="button" className={linkBtn} onClick={() => reset('account')}>Retour</button>
      </Shell>
    );
  }
  if (view === 'ready') return null;

  if (view === 'privacy') {
    return (
      <Shell title="Tes données personnelles" plain>
        <ul className="glass-card divide-y divide-border text-sm leading-relaxed">
          <li className="flex gap-3 p-3">
            <Tile tone="blue" icon={Database} />
            <div><h2 className="!text-base !font-semibold !tracking-normal text-foreground">Ce qui est enregistré</h2><p className="text-muted-foreground">Ton adresse e-mail, ton pseudo, tes séances, tes pesées, tes objectifs et tes réglages{friendsEnabled() && ', et ce que tu échanges avec tes amis'}. Tout est stocké dans l’Union européenne, chez Supabase. Ton compte fait référence : tu retrouves tes séances si tu changes de téléphone.</p></div>
          </li>
          <li className="flex gap-3 p-3">
            <Tile tone="pink" icon={Eye} />
            <div><h2 className="!text-base !font-semibold !tracking-normal text-foreground">Qui voit quoi</h2>
              <p className="text-muted-foreground">{friendsEnabled()
                ? 'Lisa voit ton pseudo, ton adresse e-mail et des logs d’utilisation. Tes amis voient tes séances, tes objectifs, tes totaux et tes épingles. Personne ne voit tes notes, ton ressenti, ton RPE ni tes pesées.'
                : 'Lisa voit ton pseudo, ton adresse e-mail et des logs d’utilisation. Jamais tes notes, ton ressenti ni tes pesées. Plus tard, tes amis pourront voir tes séances.'}</p></div>
          </li>
          <li className="flex gap-3 p-3">
            <Tile tone="purple" icon={Check} />
            <div><h2 className="!text-base !font-semibold !tracking-normal text-foreground">Tes droits</h2><p className="text-muted-foreground">Tu peux télécharger ta sauvegarde ou supprimer ton compte, ce qui efface tes données en ligne.</p></div>
          </li>
        </ul>
        {/* Dans « Moi », la flèche du haut revient déjà : pas de second bouton. */}
        {!embedded && <button type="button" className={primaryBtn} onClick={() => setView(privacyBack)}>Retour</button>}
      </Shell>
    );
  }

  if (view === 'home') {
    if (!allowSignup) {
      return (
        <Shell title="Amis">
          <div className="tech-frame rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-foreground font-semibold"><Cloud size={18} className="text-primary" /> Sauvegarde en ligne</div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Connexion requise. Connecte-toi pour retrouver ta sauvegarde en ligne.
            </p>
          </div>
          <button type="button" className={primaryBtn} onClick={() => reset('login')}>Me connecter</button>
        </Shell>
      );
    }
    return (
      <Shell title="Amis">
        <div className="tech-frame rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-foreground font-semibold"><Cloud size={18} className="text-primary" /> Sauvegarde en ligne</div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Crée un compte pour garder une copie de tes séances en ligne : si ton téléphone casse, tu les retrouves.
            Ton compte fait référence, avec des protections pour ne rien perdre sur ton téléphone.
          </p>
          {deferUpload ? null : gate.allowed ? (
            <p className="text-sm text-foreground">
              {total > 0 ? `${total} séance${total > 1 ? 's' : ''} détectée${total > 1 ? 's' : ''} sur ce téléphone.` : 'Aucune séance sur ce téléphone : tu repars de zéro.'}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-foreground">
                Importe d’abord ton historique (Réglages → Importer une sauvegarde) pour ne pas créer un compte vide.
              </p>
              <button type="button" className={linkBtn} onClick={() => setStartFromScratch(true)}>Je commence de zéro</button>
            </div>
          )}
        </div>
        <button type="button" className={primaryBtn} disabled={!gate.allowed}
          onClick={() => {
            if (!pseudoTouched) setSignupPseudo(suggestPseudo(email));
            reset('signup');
          }}>
          Créer mon compte
        </button>
        <button type="button" className={linkBtn} onClick={() => reset('login')}>J’ai déjà un compte</button>
      </Shell>
    );
  }

  if (view === 'signup') {
    return (
      <Shell title="Créer mon compte">
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); doSignup(); }} noValidate>
          <Field label="Adresse e-mail" error={errors.email}>
            <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off"
              className={inputCls} value={email}
              onChange={(e) => { setEmail(e.target.value); if (!pseudoTouched) setSignupPseudo(suggestPseudo(e.target.value)); }} />
          </Field>
          <Field label={`Mot de passe (${MIN_PASSWORD_LENGTH} caractères minimum)`} error={errors.password}>
            <input type="password" autoComplete="new-password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {pseudoField}
          <ConsentBox checked={consent} onChange={setConsent} error={errors.consent} onLearnMore={() => openPrivacy(view)} />
          <ErrorLine message={message} />
          <button type="submit" className={primaryBtn} disabled={busy}>{busy ? 'Envoi…' : 'Recevoir mon code'}</button>
          <p className="text-xs text-muted-foreground">Le code arrive par e-mail ; pense à regarder tes indésirables.</p>
        </form>
        {initialView
          ? <button type="button" className={linkBtn} onClick={() => reset('login')}>J’ai déjà un compte</button>
          : <button type="button" className={linkBtn} onClick={() => reset('home')}>Retour</button>}
      </Shell>
    );
  }

  if (view === 'code') {
    return (
      <Shell title="Confirme ton adresse">
        <p className="text-sm text-muted-foreground">Nous avons envoyé un code à {email}.</p>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); doVerifySignup(); }}>
          {codeField}
          <ErrorLine message={message} />
          {info && <p role="status" className="text-sm text-success">{info}</p>}
          <button type="submit" className={primaryBtn} disabled={busy || code.length !== 6}>{busy ? 'Vérification…' : 'Valider'}</button>
        </form>
        <button type="button" className={linkBtn} disabled={busy} onClick={() => doResend('signup')}>Renvoyer un code</button>
        <button type="button" className={linkBtn} onClick={() => reset('signup')}>Changer d’adresse</button>
      </Shell>
    );
  }

  if (view === 'login') {
    return (
      <Shell title="Me connecter">
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); doLogin(); }} noValidate>
          {emailField}
          <Field label="Mot de passe">
            <input type="password" autoComplete="current-password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <ErrorLine message={message} />
          <button type="submit" className={primaryBtn} disabled={busy}>{busy ? 'Connexion…' : 'Me connecter'}</button>
        </form>
        <button type="button" className={linkBtn} onClick={() => reset('forgot')}>Mot de passe oublié</button>
        {initialView
          ? (allowSignup && <button type="button" className={linkBtn} onClick={() => reset('signup')}>Créer un compte</button>)
          : <button type="button" className={linkBtn} onClick={() => reset('home')}>Retour</button>}
      </Shell>
    );
  }

  if (view === 'forgot') {
    return (
      <Shell title={session ? 'Changer mon mot de passe' : 'Mot de passe oublié'}>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); doForgot(); }} noValidate>
          {emailField}
          <ErrorLine message={message} />
          <button type="submit" className={primaryBtn} disabled={busy}>{busy ? 'Envoi…' : 'Recevoir un code'}</button>
        </form>
        <button type="button" className={linkBtn} onClick={() => reset(session ? 'account' : 'login')}>Retour</button>
      </Shell>
    );
  }

  // Connecté : d'abord une page qui explique (« Tu as oublié ton mot de passe ? »), puis le code part
  // à l'adresse du compte (pas de formulaire, pas de retour à la connexion).
  const changePassword = () => setView('passwordIntro');
  const sendPasswordCode = () => guarded(async () => {
    if (!session) return;
    const r = await svc.requestPasswordReset(session.email);
    if (!r.ok) { setMessage(errMsg(r)); return; }
    setEmail(session.email);
    reset('forgotCode');
  });
  if (view === 'passwordIntro') {
    return (
      <Shell title="Changer mon mot de passe">
        <div className="flex flex-col gap-4">
          <p className="text-lg font-semibold text-foreground">Tu as oublié ton mot de passe ?</p>
          <p className="text-sm text-muted-foreground">Pas de souci : on t’envoie un code à 6 chiffres à {session?.email}. Tu le tapes dans l’app, puis tu choisis un nouveau mot de passe.</p>
          <ErrorLine message={message} />
          <button type="button" className={primaryBtn} disabled={busy} onClick={sendPasswordCode}>{busy ? 'Envoi…' : 'Recevoir un code'}</button>
        </div>
      </Shell>
    );
  }

  if (view === 'forgotCode') {
    return (
      <Shell title="Entre ton code">
        <p className="text-sm text-muted-foreground">Un code a été envoyé à {email}.</p>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); doVerifyReset(); }}>
          {codeField}
          <ErrorLine message={message} />
          {info && <p role="status" className="text-sm text-success">{info}</p>}
          <button type="submit" className={primaryBtn} disabled={busy || code.length !== 6}>{busy ? 'Vérification…' : 'Valider'}</button>
        </form>
        <button type="button" className={linkBtn} disabled={busy} onClick={() => doResend('reset')}>Renvoyer un code</button>
      </Shell>
    );
  }

  if (view === 'newPassword') {
    return (
      <Shell title="Nouveau mot de passe">
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); doNewPassword(); }}>
          <Field label={`Nouveau mot de passe (${MIN_PASSWORD_LENGTH} caractères minimum)`}>
            <input type="password" autoComplete="new-password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <ErrorLine message={message} />
          <button type="submit" className={primaryBtn} disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        </form>
      </Shell>
    );
  }

  if (view === 'finishProfile') {
    return (
      <Shell title="Termine ton profil">
        <p className="text-sm text-muted-foreground">Ton compte existe mais ton profil n’est pas complet.</p>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); doFinishProfile(); }} noValidate>
          {pseudoField}
          <ConsentBox checked={consent} onChange={setConsent} error={errors.consent} onLearnMore={() => openPrivacy(view)} />
          <ErrorLine message={message} />
          <button type="submit" className={primaryBtn} disabled={busy}>{busy ? 'Enregistrement…' : 'Continuer'}</button>
        </form>
        <button type="button" className={linkBtn} onClick={doSignOut}>Me déconnecter</button>
      </Shell>
    );
  }

  if (view === 'upload') {
    const pct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.sent / progress.total) * 100)) : 0;
    return (
      <Shell title="Envoi de ton historique">
        {(uploadState === 'idle' || uploadState === 'running') && (
          <div className="flex flex-col gap-2" role="status" aria-live="polite">
            <p className="text-sm text-foreground">Envoi en cours… {progress ? `${progress.sent} / ${progress.total}` : ''}</p>
            <p className="text-sm text-muted-foreground">Garde l’app ouverte pendant l’envoi.</p>
            <div className="h-2 rounded-full bg-border overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
              <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
        {uploadState === 'done' && (
          <div className="flex flex-col gap-3" role="status">
            <p className="flex items-center gap-2 text-foreground font-semibold">
              <CheckCircle2 size={20} className="text-success" /> {uploadCount > 0 ? `${uploadCount} séance${uploadCount > 1 ? 's' : ''} sauvegardée${uploadCount > 1 ? 's' : ''}` : 'Ton programme est sauvegardé'}
            </p>
            <button type="button" className={primaryBtn} onClick={() => (onUploadDone ? onUploadDone(pseudo) : reset('account'))}>Continuer</button>
          </div>
        )}
        {uploadState === 'error' && (
          <div className="flex flex-col gap-3">
            <p role="alert" className="flex items-start gap-2 text-sm text-destructive"><AlertTriangle size={18} className="shrink-0 mt-0.5" /> {uploadMsg}</p>
            <button type="button" className={primaryBtn} onClick={runUpload}>Réessayer</button>
          </div>
        )}
      </Shell>
    );
  }

  // account (et les confirmations, en feuille par-dessus)
  const status = session ? backupStatus(data, session.userId) : { upToDate: false, pendingSessions: 0 };
  const sheetOpen = view === 'leave' || view === 'delete';
  const pending = status.pendingSessions;
  const statusCard = (
      <div className="glass-card p-4 flex flex-col gap-3">
        <div className="flex flex-col items-center gap-3 text-center">
          <div aria-hidden="true" className={`h-28 w-28 rounded-full p-1 ${status.upToDate ? 'bg-[conic-gradient(hsl(var(--accent-blue)),hsl(var(--accent-purple)),hsl(var(--primary)),hsl(var(--accent-blue)))] shadow-[0_0_28px_hsl(var(--accent-purple)/0.35)]' : 'bg-warning'}`}>
            <div className="h-full w-full rounded-full bg-card flex items-center justify-center">
              {status.upToDate ? <Check size={46} strokeWidth={2.5} className="text-success" /> : <AlertTriangle size={42} className="text-warning" />}
            </div>
          </div>
          <p className="text-2xl font-bold leading-tight tracking-tight text-foreground">{status.upToDate ? 'Tout est sauvegardé' : 'À vérifier'}</p>
          {!status.upToDate && (
            <p className="text-sm text-foreground text-balance">
              {pending > 0 ? `${pending} changement${pending > 1 ? 's' : ''} de séance pas encore dans ton compte` : 'Des changements ne sont pas encore dans ton compte'}
            </p>
          )}
          <div className="text-xs leading-relaxed text-muted-foreground">
            <p>Dernière sauvegarde<span className="block">{formatWhen(lastSyncAt)}</span></p>
            <p className="mt-1 break-all"><span>{pseudo || 'Mon compte'}</span> · <span>{session?.email}</span></p>
          </div>
        </div>
        <button type="button" className={`${primaryBtn} !shadow-none`} disabled={busy} onClick={doSyncNow}>{busy && !sheetOpen ? 'Sauvegarde…' : 'Sauvegarder maintenant'}</button>
      </div>
  );
  const removalsAndMessages = (
    <>
      {!sheetOpen && <ErrorLine message={message} />}
      {info && <p role="status" className="text-sm text-success">{info}</p>}
      {removals > 0 && (
        <section className="glass-card p-4 flex flex-col gap-3" aria-label="Séances manquantes">
          <p className="text-sm text-foreground">
            {removals} séance{removals > 1 ? 's' : ''} de ton compte {removals > 1 ? 'ne sont' : 'n’est'} plus sur ce téléphone.
          </p>
          {!askRemoval ? (
            <>
              <button type="button" className={`${primaryBtn} !shadow-none`} disabled={busy} onClick={recoverMissing}>Récupérer mes séances</button>
              {countOf(data) > 0 && (
                <button type="button" className={linkBtn} disabled={busy} onClick={() => setAskRemoval(true)}>Je les ai bien supprimées</button>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-destructive">Effacer {removals > 1 ? `ces ${removals} séances` : 'cette séance'} de ton compte ? Elles ne reviendront pas sur ce téléphone.</p>
              <button type="button" className="btn-neon touch-target w-full rounded-lg px-4 text-sm font-semibold !bg-destructive !text-destructive-foreground"
                disabled={busy} onClick={confirmRemoval}>Oui, effacer en ligne</button>
              <button type="button" className={linkBtn} disabled={busy} onClick={() => setAskRemoval(false)}>Annuler</button>
            </>
          )}
        </section>
      )}
    </>
  );
  if (view === 'save') {
    return (
      <Shell title="Sauvegarde et mise à jour" plain>
        {statusCard}
        {removalsAndMessages}
        <div className="glass-card p-4 flex flex-col gap-3">
          <p className="text-sm font-semibold text-foreground">Mise à jour de l’app</p>
          <p className="text-sm text-foreground">Numéro de version : <span className="font-semibold" data-testid="app-version">v{readAppVersion(currentChannel()) || '?'}</span></p>
          <button type="button" className="touch-target w-full rounded-lg border border-border bg-secondary text-sm font-semibold text-foreground" onClick={() => setAskForce(true)}>Forcer la mise à jour</button>
        </div>
        {askForce && (
          <Sheet title="Forcer la mise à jour ?" onClose={() => setAskForce(false)}>
            <p className="text-sm text-foreground leading-relaxed">À utiliser seulement si l’app semble bloquée sur une ancienne version. Elle se recharge depuis zéro (la séance en cours est perdue si tu es en plein entraînement) mais aucune séance enregistrée n’est touchée.</p>
            <button type="button" className={primaryBtn} onClick={() => void forceUpdate()}>Forcer la mise à jour</button>
            <button type="button" className={linkBtn} onClick={() => setAskForce(false)}>Annuler</button>
          </Sheet>
        )}
      </Shell>
    );
  }
  const accountRows = (
    <div className="glass-card divide-y divide-border overflow-hidden">
      {meLayout && <Row label="Adresse e-mail" value={session?.email} icon={Mail} />}
      {meLayout && <Row label="Mot de passe" value="Changer" disabled={busy} onClick={changePassword} icon={Lock} />}
      {data.setupComplete && <Row label="Exporter mes données" disabled={busy} onClick={doExport} icon={meLayout ? Download : undefined} />}
      {data.setupComplete && showImport && <Row label="Importer un fichier" disabled={busy} onClick={() => fileRef.current?.click()} icon={meLayout ? Upload : undefined} />}
      <Row label="Mes données personnelles" onClick={() => openPrivacy('account')} icon={meLayout ? Shield : undefined} />
      {admin && <Row label="Espace admin" disabled={busy} onClick={openAdmin} icon={meLayout ? Star : undefined} />}
    </div>
  );
  return (
    <Shell title="Mon compte" plain>
      {meLayout ? (
        <>
          {extra}
          {removalsAndMessages}
          <div>
            <h3 className="mb-2 px-1 text-sm font-bold text-foreground">Mon compte</h3>
            {accountRows}
          </div>
          <div>
            <h3 className="mb-2 px-1 text-sm font-bold text-foreground">Application</h3>
            <div className="glass-card divide-y divide-border overflow-hidden">
              <Row label="Sauvegarde et mise à jour" value={status.upToDate ? 'À jour' : 'À vérifier'} onClick={() => reset('save')} icon={RefreshCw} tone="blue" />
            </div>
          </div>
        </>
      ) : (
        <>
          {statusCard}
          {extra}
      {!sheetOpen && <ErrorLine message={message} />}
      {info && <p role="status" className="text-sm text-success">{info}</p>}
      {removals > 0 && (
        <section className="glass-card p-4 flex flex-col gap-3" aria-label="Séances manquantes">
          <p className="text-sm text-foreground">
            {removals} séance{removals > 1 ? 's' : ''} de ton compte {removals > 1 ? 'ne sont' : 'n’est'} plus sur ce téléphone.
          </p>
          {!askRemoval ? (
            <>
              <button type="button" className={`${primaryBtn} !shadow-none`} disabled={busy} onClick={recoverMissing}>Récupérer mes séances</button>
              {countOf(data) > 0 && (
                <button type="button" className={linkBtn} disabled={busy} onClick={() => setAskRemoval(true)}>Je les ai bien supprimées</button>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-destructive">Effacer {removals > 1 ? `ces ${removals} séances` : 'cette séance'} de ton compte ? Elles ne reviendront pas sur ce téléphone.</p>
              <button type="button" className="btn-neon touch-target w-full rounded-lg px-4 text-sm font-semibold !bg-destructive !text-destructive-foreground"
                disabled={busy} onClick={confirmRemoval}>Oui, effacer en ligne</button>
              <button type="button" className={linkBtn} disabled={busy} onClick={() => setAskRemoval(false)}>Annuler</button>
            </>
          )}
        </section>
      )}
          {accountRows}
        </>
      )}
      {data.setupComplete && showImport && (
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Fichier à importer" onChange={pickImport} />
      )}
      <button type="button" className="touch-target w-full rounded-lg border border-border bg-secondary text-sm font-semibold text-foreground disabled:opacity-50" disabled={busy} onClick={askSignOut}>Me déconnecter</button>
      <button type="button" className="touch-target text-sm text-destructive underline-offset-2 hover:underline" onClick={() => reset('delete')}>Supprimer mon compte</button>

      {view === 'leave' && (
        <Sheet title="Te déconnecter ?" onClose={() => { if (!busy) reset('account'); }}>
          <ErrorLine message={message} />
          <button type="button" className={primaryBtn} disabled={busy} onClick={doLeave}>{busy ? 'Vérification…' : 'Oui, me déconnecter'}</button>
          <button type="button" className={linkBtn} disabled={busy} onClick={() => reset('account')}>Annuler</button>
        </Sheet>
      )}
      {view === 'delete' && (
        <Sheet title="Supprimer mon compte ?" onClose={() => { if (!busy) reset('account'); }}>
          <div className="flex flex-col gap-2 text-sm text-foreground leading-relaxed">
            {DELETE_ACCOUNT_TEXT.map((t) => <p key={t}>{t}</p>)}
            <p className="font-semibold">Cette action est définitive.</p>
          </div>
          <ErrorLine message={message} />
          {data.setupComplete && (
            <button type="button" className={linkBtn} disabled={busy} onClick={() => onSaveFile(data)}>Télécharger mes données d’abord</button>
          )}
          <button type="button" className="touch-target w-full shrink-0 rounded-lg bg-destructive px-4 text-sm font-semibold text-destructive-foreground disabled:opacity-50" disabled={busy} onClick={doDelete}>
            {busy ? 'Suppression…' : 'Supprimer définitivement mon compte'}
          </button>
          <button type="button" className={linkBtn} disabled={busy} onClick={() => reset('account')}>Annuler</button>
        </Sheet>
      )}
    </Shell>
  );
};

const AccountFlow = (props: Props) => {
  const [leaving, setLeaving] = useState(false);
  return (
    <HideTitleContext.Provider value={!!props.hideTitle}><EmbeddedContext.Provider value={!!props.embedded}><LeavingContext.Provider value={leaving}>
      <AccountFlowInner {...props} leaving={leaving} setLeaving={setLeaving} />
    </LeavingContext.Provider></EmbeddedContext.Provider></HideTitleContext.Provider>
  );
};

export default AccountFlow;
