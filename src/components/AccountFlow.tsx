import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Users, Cloud, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import type { AppData } from '@/lib/types';
import { clearStoredData, saveData } from '@/lib/storage';
import { EXPORT_MESSAGES, exportBackup, parseBackupFile, type ExportOutcome } from '@/lib/backupFile';
import { eraseDeviceAndRestart } from '@/lib/eraseDevice';
import { addMissingFromCloud, countOf, planRestore, type CloudSource, type RestorePlan } from '@/lib/cloudSync/cloudData';
import { cloudAccountsAvailable } from '@/lib/cloudSync/client';
import { currentChannel } from '@/lib/appChannel';
import { getSharedAccountService } from '@/lib/cloudSync/sharedService';
import OnboardingAccount, { ONB_VIEWS, type OnbView } from '@/components/OnboardingAccount';
import {
  CONSENT_TEXT, MESSAGES, DELETE_ACCOUNT_TEXT, MIN_PASSWORD_LENGTH, canStartAccount, hasContent, isValidEmail,
  suggestPseudo, validateSignup, SESSION_EXPIRED, type AccountSession, type AdminUser, type CloudAccountService, type SignupErrors,
} from '@/lib/cloudSync/account';

// Parcours de compte + sauvegarde cloud (étape 5 du plan), réutilisable : l'accueil du premier lancement
// l'affiche avec allowSignup ; l'onglet Amis (FriendsTab) l'affiche sans création de compte. Les données du téléphone restent la
// référence : l'envoi est à sens unique, rien ici ne modifie AppData.

type View =
  | 'loading' | 'home' | 'signup' | 'code' | 'login' | 'forgot' | 'forgotCode' | 'newPassword'
  | 'finishProfile' | 'upload' | 'resume' | 'ready' | 'account' | 'privacy' | 'leave' | 'import' | 'delete' | 'admin' | 'backups';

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

// Dans la feuille « Mon compte » de l'onglet Amis, l'écran n'occupe pas toute la page.
const EmbeddedContext = createContext(false);

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  const embedded = useContext(EmbeddedContext);
  return (
    <div className={embedded ? 'pt-2 pb-4 flex flex-col gap-4' : 'px-4 pt-screen pb-24 max-w-lg mx-auto min-h-[100dvh] flex flex-col gap-4'}>
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-accent-blue/10 border border-accent-blue/30 flex items-center justify-center">
          <Users size={20} className="text-accent-blue" />
        </div>
        <h1 className="text-xl font-bold text-foreground">{embedded && title === 'Amis' ? 'Mon compte' : title}</h1>
      </div>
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
  onAccountReady?: () => void;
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
  /** Affiché dans une feuille (onglet Amis) : sans marges de page entière. */
  embedded?: boolean;
  onRestore?: (cloud: AppData) => void;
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

const AccountFlowInner = ({ data, isDemoMode = false, service, available, allowSignup = true, deferUpload = false, onAccountReady, uploadNow = false, initialView, onUploadDone, restoreOnLogin = false, variant, embedded = false, onRestore = defaultRestore, onLeft = eraseDeviceAndRestart, showImport = currentChannel() === 'dev', onSaveFile = (d) => exportBackup(d) }: Props) => {
  const isAvailable = available ?? cloudAccountsAvailable();
  const svc = useMemo<CloudAccountService | null>(() => {
    if (service) return service;
    if (!isAvailable) return null;
    return getSharedAccountService();
  }, [service, isAvailable]);

  const [view, setView] = useState<View>('loading');
  const [privacyBack, setPrivacyBack] = useState<View>('signup');
  const [session, setSession] = useState<AccountSession | null>(null);
  const [pseudo, setPseudo] = useState('');
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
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

  // Envoi
  const [progress, setProgress] = useState<{ sent: number; total: number } | null>(null);
  const [uploadState, setUploadState] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploadCount, setUploadCount] = useState(0);
  const [snapshots, setSnapshots] = useState<string[]>([]);
  const [source, setSource] = useState<CloudSource>({ kind: 'live' });
  const [fileReady, setFileReady] = useState<AppData | null>(null);
  const [restoreInfo, setRestoreInfo] = useState<{ plan: RestorePlan; cloud: AppData } | null>(null);
  const [resume, setResume] = useState<AppData | null>(null);
  const [imported, setImported] = useState<AppData | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [admin, setAdmin] = useState(false);
  const [adminUsers, setAdminUsers] = useState<AdminUser[] | null>(null);
  const uploadRunning = useRef(false);
  const lastSignup = useRef<{ email: string; password: string; at: number } | null>(null);
  const deferRef = useRef({ deferUpload, onAccountReady, uploadNow, content: hasContent(data) });
  deferRef.current = { deferUpload, onAccountReady, uploadNow, content: hasContent(data) };
  const runUploadRef = useRef<() => void>(() => {});
  // Étape « envoi » : différée si l'accueil le demande et que l'historique n'est pas encore prêt.
  const uploadStep = (): View => {
    const d = deferRef.current;
    if (d.deferUpload && (!d.uploadNow || !d.content)) { d.onAccountReady?.(); return 'ready'; }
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
      if (!s) { setView(homeView); return; }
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
      setView(p.value.importCompletedAt ? await resumeOrAccount() : uploadStep());
    })();
    const off = svc.onSessionChange((s) => { if (alive && !s) { setSession(null); setView(initialView ?? 'login'); } });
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
      <div className="px-4 pt-screen pb-24 max-w-lg mx-auto min-h-[100dvh] flex flex-col items-center justify-center text-center gap-4">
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
    if (await finishAccountSetup(signupPseudo)) { setUploadState('idle'); reset(uploadStep()); }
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
    reset(p.value.importCompletedAt ? await resumeOrAccount() : uploadStep());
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
      reset(p.value.importCompletedAt ? await resumeOrAccount() : uploadStep());
    } else { setSignupPseudo(p.ok && p.value?.pseudo ? p.value.pseudo : suggestPseudo(email)); reset('finishProfile'); }
  });

  const doFinishProfile = () => guarded(async () => {
    const errs = validateSignup({ email: session?.email || email || 'x@x.xx', password: 'x'.repeat(MIN_PASSWORD_LENGTH), pseudo: signupPseudo, consent });
    setErrors({ pseudo: errs.pseudo, consent: errs.consent });
    if (errs.pseudo || errs.consent) return;
    if (await finishAccountSetup(signupPseudo)) { setUploadState('idle'); reset(uploadStep()); }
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

  const openBackupsNow = async () => {
    const r = await svc.listSnapshots();
    setSnapshots(r.ok ? (r as { value: string[] }).value : []);
    setSource({ kind: 'live' }); setFileReady(null); setRestoreInfo(null);
    setView('backups');
  };
  const openBackups = () => guarded(openBackupsNow);

  // Deux temps pour le fichier : l'envoi à la feuille de partage iOS doit suivre le toucher directement (aucun await avant).
  const prepareFile = () => guarded(async () => {
    const r = await svc.readCloud({ kind: 'live' });
    if (!r.ok) { setMessage(errMsg(r)); return; }
    setFileReady((r as { value: AppData }).value);
  });

  const inspectRestore = () => guarded(async () => {
    const r = await svc.readCloud(source);
    if (!r.ok) { setMessage(errMsg(r)); return; }
    const cloud = (r as { value: AppData }).value;
    setRestoreInfo({ plan: planRestore(data, cloud), cloud });
  });

  const doDelete = () => guarded(async () => {
    const r = await svc.deleteAccount();
    if (!r.ok) { setMessage(errMsg(r)); return; }
    if (data.setupComplete) { onLeft(); return; }
    setSession(null); setPassword(''); setAdmin(false); setLastSyncAt(null); reset(homeView);
  });

  const openAdmin = () => guarded(async () => {
    const r = await svc.adminListUsers();
    if (!r.ok) { setMessage(errMsg(r)); return; }
    setAdminUsers((r as { value: AdminUser[] }).value);
    setView('admin');
  });

  const doSignOut = () => guarded(async () => {
    const r = await svc.signOut();
    if (!r.ok) { setMessage(errMsg(r)); return; }
    setSession(null); setPassword(''); reset(homeView);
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
        code={code} setCode={setCode} allowSignup={allowSignup}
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

  if (view === 'backups') {
    const when = (iso: string) => formatWhen(iso);
    const plan = restoreInfo?.plan;
    const blockText = plan?.reason === 'cloud-empty'
      ? 'Cette copie ne contient aucune séance : il n’y a rien à restaurer.'
      : plan?.reason === 'phone-newer'
        ? `Ce téléphone contient des données plus récentes ou différentes de cette copie (${plan.localOnly} séance${plan.localOnly > 1 ? 's' : ''} absente${plan.localOnly > 1 ? 's' : ''} de la copie, ${plan.modifiedLocally} modifiée${plan.modifiedLocally > 1 ? 's' : ''}${plan.settingsDiffer ? ', réglages différents' : ''}). La restauration les perdrait : elle est bloquée. Fais d’abord « Sauvegarder maintenant » depuis la page du compte, ou télécharge le fichier et importe-le toi-même depuis les Réglages si tu veux vraiment revenir en arrière.`
        : '';
    return (
      <Shell title="Sauvegarde et restauration">
        <section className="tech-frame rounded-xl p-4 flex flex-col gap-3" aria-label="Télécharger">
          <h2 className="font-semibold text-foreground">Télécharger ma sauvegarde</h2>
          <p className="text-sm text-muted-foreground">Crée un fichier de ta copie en ligne. Ça ne change rien sur ton téléphone.</p>
          {fileReady ? (
            <>
              <p role="status" className="text-sm text-foreground">Fichier prêt : {countOf(fileReady)} séance{countOf(fileReady) > 1 ? 's' : ''}.</p>
              <button type="button" className={primaryBtn} onClick={() => { void onSaveFile(fileReady); }}>Enregistrer le fichier</button>
            </>
          ) : (
            <button type="button" className={primaryBtn} disabled={busy} onClick={prepareFile}>{busy ? 'Préparation…' : 'Préparer le fichier'}</button>
          )}
        </section>

        <section className="tech-frame rounded-xl p-4 flex flex-col gap-3" aria-label="Restaurer">
          <h2 className="font-semibold text-foreground">Restaurer sur ce téléphone</h2>
          <p className="text-sm text-muted-foreground">Remplace les données de ce téléphone par une copie en ligne. Rien n’est remplacé sans ton accord, et jamais si ça te ferait perdre quelque chose.</p>
          <div role="radiogroup" aria-label="Copie à restaurer" className="flex flex-col gap-2">
            {[{ kind: 'live' } as CloudSource, ...snapshots.map((c) => ({ kind: 'snapshot', createdAt: c }) as CloudSource)].map((src) => {
              const selected = src.kind === source.kind && (src.kind === 'live' || (source.kind === 'snapshot' && source.createdAt === src.createdAt));
              const label = src.kind === 'live' ? 'Copie en ligne actuelle' : `Instantané du ${when(src.createdAt)}`;
              return (
                <button key={src.kind === 'live' ? 'live' : src.createdAt} type="button" role="radio" aria-checked={selected}
                  className={`touch-target rounded-lg border px-3 text-left text-sm ${selected ? 'border-primary text-foreground' : 'border-border text-muted-foreground'}`}
                  onClick={() => { setSource(src); setRestoreInfo(null); }}>
                  {label}
                </button>
              );
            })}
          </div>
          <button type="button" className={linkBtn} disabled={busy} onClick={inspectRestore}>{busy ? 'Lecture…' : 'Comparer avec ce téléphone'}</button>
          {plan && (
            <div className="flex flex-col gap-2" role="status">
              <p className="text-sm text-foreground">
                Copie : {plan.cloudCount} séance{plan.cloudCount > 1 ? 's' : ''}{plan.cloudLatest ? ` (dernière : ${plan.cloudLatest})` : ''}.
                {' '}Ce téléphone : {plan.localCount} séance{plan.localCount > 1 ? 's' : ''}{plan.localLatest ? ` (dernière : ${plan.localLatest})` : ''}.
              </p>
              {plan.allowed ? (
                <button type="button" className="btn-neon touch-target w-full rounded-lg px-4 text-sm font-semibold !bg-destructive !text-destructive-foreground"
                  onClick={() => onRestore(restoreInfo!.cloud)}>
                  Remplacer les données de ce téléphone par cette copie
                </button>
              ) : (
                <p role="alert" className="text-sm text-destructive">{blockText}</p>
              )}
            </div>
          )}
        </section>
        <ErrorLine message={message} />
        <button type="button" className={linkBtn} onClick={() => reset('account')}>Retour</button>
      </Shell>
    );
  }

  if (view === 'leave') {
    return (
      <Shell title="Te déconnecter ?">
        <ErrorLine message={message} />
        <button type="button" className={primaryBtn} disabled={busy} onClick={doLeave}>{busy ? 'Vérification…' : 'Oui, me déconnecter'}</button>
        <button type="button" className={linkBtn} disabled={busy} onClick={() => reset('account')}>Annuler</button>
      </Shell>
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

  if (view === 'delete') {
    return (
      <Shell title="Supprimer mon compte">
        <div className="flex flex-col gap-3 text-sm text-foreground leading-relaxed">
          {DELETE_ACCOUNT_TEXT.map((t) => <p key={t}>{t}</p>)}
          <p className="font-semibold">Cette action est définitive.</p>
        </div>
        <ErrorLine message={message} />
        {data.setupComplete && (
          <button type="button" className={linkBtn} disabled={busy} onClick={() => onSaveFile(data)}>Télécharger mes données d’abord</button>
        )}
        <button type="button" className="btn-neon touch-target w-full rounded-lg px-4 text-sm font-semibold disabled:opacity-50 !bg-destructive !text-destructive-foreground" disabled={busy} onClick={doDelete}>
          {busy ? 'Suppression…' : 'Supprimer définitivement mon compte'}
        </button>
        <button type="button" className={linkBtn} disabled={busy} onClick={() => reset('account')}>Annuler</button>
      </Shell>
    );
  }

  if (view === 'admin') {
    return (
      <Shell title="Espace admin">
        <p className="text-sm text-muted-foreground">{adminUsers?.length ?? 0} inscrit{(adminUsers?.length ?? 0) > 1 ? 's' : ''}. Jamais le contenu des séances.</p>
        <ul className="flex flex-col gap-2">
          {(adminUsers ?? []).map((u) => {
            const status = !u.importCompletedAt ? 'compte créé' : u.declaredSessionCount != null && u.cloudSessionCount === u.declaredSessionCount ? 'sauvegarde à jour' : 'à vérifier';
            return (
              <li key={u.userId} className="tech-frame rounded-xl p-3 text-sm flex flex-col gap-0.5">
                <span className="font-semibold text-foreground">{u.pseudo || '(sans pseudo)'} — {status}</span>
                <span className="text-muted-foreground">{u.email}</span>
                <span className="text-muted-foreground">Inscrit le {formatWhen(u.createdAt)} · dernière sauvegarde {formatWhen(u.lastSyncAt)}</span>
                <span className="text-muted-foreground">Séances : {u.declaredSessionCount ?? '?'} sur le téléphone, {u.cloudSessionCount} dans le cloud</span>
              </li>
            );
          })}
        </ul>
        <button type="button" className={linkBtn} onClick={() => reset('account')}>Retour</button>
      </Shell>
    );
  }

  if (view === 'ready') return null;

  if (view === 'privacy') {
    return (
      <Shell title="Tes données personnelles">
        <div className="flex flex-col gap-3 text-sm text-foreground leading-relaxed">
          <p><strong>Ce qui est enregistré :</strong> ton adresse e-mail, ton pseudo, tes séances (muscu et cardio), tes pesées, tes objectifs et tes réglages.</p>
          <p><strong>Où :</strong> dans l’Union européenne, chez Supabase. Seule ta connexion permet de lire tes données.</p>
          <p><strong>Qui voit quoi :</strong> Lisa voit uniquement ton adresse e-mail et ton pseudo. Plus tard, tes amis pourront voir tes séances, jamais tes pesées. On te redemandera un clic au lancement de cette fonction.</p>
          <p><strong>À quoi ça sert :</strong> retrouver tes séances si ton téléphone casse ou si tu en changes. Ton compte fait référence : l’app peut mettre ton téléphone à jour depuis le compte, avec des protections pour ne rien perdre.</p>
          <p><strong>Tes droits :</strong> tu peux télécharger ta sauvegarde et supprimer ton compte, ce qui efface tes données en ligne. Pour toute question, écris à Lisa.</p>
        </div>
        <button type="button" className={primaryBtn} onClick={() => setView(privacyBack)}>Retour</button>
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
      <Shell title="Mot de passe oublié">
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); doForgot(); }} noValidate>
          {emailField}
          <ErrorLine message={message} />
          <button type="submit" className={primaryBtn} disabled={busy}>{busy ? 'Envoi…' : 'Recevoir un code'}</button>
        </form>
        <button type="button" className={linkBtn} onClick={() => reset('login')}>Retour</button>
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

  // account
  return (
    <Shell title="Mon compte">
      <div className="tech-frame rounded-xl p-4 flex flex-col gap-2">
        <p className="text-foreground font-semibold">{pseudo || 'Mon compte'}</p>
        <p className="text-sm text-muted-foreground">{session?.email}</p>
        <p className="text-sm text-foreground">Dernière sauvegarde : {formatWhen(lastSyncAt)}</p>
      </div>
      <ErrorLine message={message} />
      {info && <p role="status" className="text-sm text-success">{info}</p>}
      {removals > 0 && (
        <section className="tech-frame rounded-xl p-4 flex flex-col gap-3" aria-label="Séances manquantes">
          <p className="text-sm text-foreground">
            {removals} séance{removals > 1 ? 's' : ''} de ton compte {removals > 1 ? 'ne sont' : 'n’est'} plus sur ce téléphone.
          </p>
          {!askRemoval ? (
            <>
              <button type="button" className={primaryBtn} disabled={busy} onClick={recoverMissing}>Récupérer mes séances</button>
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
      <button type="button" className={primaryBtn} disabled={busy} onClick={doSyncNow}>{busy ? 'Sauvegarde…' : 'Sauvegarder maintenant'}</button>
      <button type="button" className={linkBtn} disabled={busy} onClick={askSignOut}>Me déconnecter</button>
      <button type="button" className={linkBtn} disabled={busy} onClick={openBackups}>Sauvegarde et restauration</button>
      {data.setupComplete && (
        <>
          <button type="button" className={linkBtn} disabled={busy} onClick={doExport}>Exporter mes données</button>
          {showImport && (
            <>
              <button type="button" className="touch-target text-xs text-muted-foreground underline-offset-2 hover:underline" disabled={busy} onClick={() => fileRef.current?.click()}>Importer un fichier</button>
              <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Fichier à importer" onChange={pickImport} />
            </>
          )}
        </>
      )}
      <button type="button" className={linkBtn} onClick={() => openPrivacy('account')}>Mes données personnelles</button>
      {admin && <button type="button" className={linkBtn} disabled={busy} onClick={openAdmin}>Espace admin</button>}
      <button type="button" className="touch-target text-sm text-destructive underline-offset-2 hover:underline" onClick={() => reset('delete')}>Supprimer mon compte</button>
    </Shell>
  );
};

const AccountFlow = (props: Props) => (
  <EmbeddedContext.Provider value={!!props.embedded}>
    <AccountFlowInner {...props} />
  </EmbeddedContext.Provider>
);

export default AccountFlow;
