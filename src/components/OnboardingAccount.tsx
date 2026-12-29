import { useEffect, useRef, useState } from 'react';
import { Check, Cloud } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { CONSENT_TEXT, TERMS_NOTE, MIN_PASSWORD_LENGTH, type SignupErrors } from '@/lib/cloudSync/account';

// Écrans de compte du premier démarrage, fidèles à la maquette docs/maquettes/parcours-modele-1-v2.html
// (écrans « Compte », « Code », « Connexion », « Mot de passe oublié », « Nouveau mot de passe », « En savoir plus »).
// Purement visuel : toute la logique (envoi, codes, erreurs) reste dans AccountFlow, qui passe ses états et actions.

export type OnbView = 'signup' | 'code' | 'login' | 'forgot' | 'forgotCode' | 'newPassword' | 'finishProfile' | 'upload' | 'resume';
export const ONB_VIEWS: string[] = ['signup', 'code', 'login', 'forgot', 'forgotCode', 'newPassword', 'finishProfile', 'upload', 'resume'];

/** « E-mail ou mot de passe incorrect. Vérifie-les… » → un titre et une sous-ligne, comme les messages de la maquette. */
export const splitMessage = (m: string): { title: string; detail: string } => {
  const i = m.search(/[.!?]\s+\S/);
  return i < 0 ? { title: m, detail: '' } : { title: m.slice(0, i + 1), detail: m.slice(i + 1).trim() };
};

export const Notice = ({ message, tone = 'error' }: { message: string | null; tone?: 'error' | 'ok' }) => {
  if (!message) return null;
  const { title, detail } = splitMessage(message);
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`onb-notice ${tone}`}>
      <b>{title}</b>
      {detail && <span>{detail}</span>}
    </div>
  );
};

const Screen = ({ title, sub, icon, children }: { title: string; sub?: React.ReactNode; icon?: React.ReactNode; children: React.ReactNode }) => (
  <div className="flex flex-col">
    {icon && <div className="onb-icon" aria-hidden="true">{icon}</div>}
    <h2 className="text-center mb-2">{title}</h2>
    {sub && <p className="onb-sub">{sub}</p>}
    {children}
  </div>
);

/** Champ « étiquette flottante » de la maquette : petite étiquette en capitales, valeur en gras, « Voir » pour un mot de passe. */
export const FloatField = ({
  label, value, onChange, type = 'text', error, secret, autoFocus, ...rest
}: {
  label: string; value: string; onChange: (v: string) => void; type?: string; error?: string; secret?: boolean; autoFocus?: boolean;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>) => {
  const [shown, setShown] = useState(false);
  return (
    <div className="mb-2.5">
      <div className="relative">
      <label className={`onb-field ${secret ? 'secret' : ''}`}>
        <span className="lab">{label}</span>
        <input {...rest} {...(secret && shown ? { autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'none', spellCheck: false } : {})} key={secret ? (shown ? 'clair' : 'masque') : 'champ'} type={secret ? (shown ? 'text' : 'password') : type} value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
      </label>
        {/* Hors de l'étiquette, et le champ garde le focus : sur iPhone, le clavier qui se refermait avalait le toucher. */}
        {secret && (
          <button type="button" className="see" aria-pressed={shown} onMouseDown={(e) => e.preventDefault()} onTouchEnd={(e) => { e.preventDefault(); setShown((s) => !s); }} onClick={() => setShown((s) => !s)}>{shown ? 'Masquer' : 'Voir'}</button>
        )}
      </div>
      {error && <p role="alert" className="onb-warn">{error}</p>}
    </div>
  );
};

/** « ✓ 8 caractères minimum » en vert, ou combien il en manque. Rien tant que rien n'est tapé. */
const PasswordHint = ({ password, error }: { password: string; error?: string }) => {
  if (error) return <p role="alert" className="onb-warn">{error}</p>;
  if (password.length === 0) return <p className="onb-hint">{MIN_PASSWORD_LENGTH} caractères minimum.</p>;
  const missing = MIN_PASSWORD_LENGTH - password.length;
  return missing <= 0
    ? <p className="onb-ok"><Check size={14} className="inline -mt-0.5 mr-1" />{MIN_PASSWORD_LENGTH} caractères minimum</p>
    : <p className="onb-warn">{MIN_PASSWORD_LENGTH} caractères minimum (il en manque {missing}).</p>;
};

/** Six cases : un vrai champ invisible reçoit la frappe (et le code SMS/e-mail proposé par l'iPhone). */
const CodeBoxes = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="onb-code" onClick={() => ref.current?.focus()}>
      {Array.from({ length: 6 }).map((_, i) => (
        <span key={i} className={`onb-digit${i === value.length ? ' cur' : ''}`} aria-hidden="true">{value[i] ?? ''}</span>
      ))}
      <input
        ref={ref} aria-label="Code à 6 chiffres reçu par e-mail" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]*"
        value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
    </div>
  );
};

/** Compte à rebours avant de pouvoir redemander un code (« Renvoyer dans 0:42 »). */
const useCooldown = (seconds: number, key: string) => {
  const [left, setLeft] = useState(seconds);
  useEffect(() => { setLeft(seconds); }, [key, seconds]);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return { left, restart: () => setLeft(seconds) };
};
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const PrivacySheet = ({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl ease-[cubic-bezier(0.32,0.72,0,1)]">
      <SheetHeader>
        <SheetTitle>Conditions générales d’utilisation</SheetTitle>
        <SheetDescription className="sr-only">Ce qui est enregistré, où, et pour combien de temps.</SheetDescription>
      </SheetHeader>
      <h3 className="mt-4 text-sm font-bold text-foreground">En créant ton compte, tu acceptes</h3>
      <ul className="text-sm text-foreground/90 leading-relaxed mt-2 list-disc pl-5 space-y-1">
        <li>Tes séances et tes réglages sont enregistrés en ligne, dans l’Union européenne.</li>
        <li>Tes amis peuvent voir tes séances.</li>
        <li>L’app est réservée aux personnes de 15 ans et plus.</li>
      </ul>
      <h3 className="mt-4 text-sm font-bold text-foreground">Tes données, en bref</h3>
      <ul className="text-sm text-foreground/90 leading-relaxed mt-2 space-y-3">
        <li><b>Qui voit quoi :</b> L’équipe de l’app voit ton pseudo, ton adresse e-mail et des logs d’utilisation. Jamais tes notes, ton ressenti ni tes pesées.</li>
        <li><b>Ce qui est sauvegardé :</b> e-mail, pseudo, séances, poids de corps, pour que tu les retrouves sur un autre téléphone.</li>
        <li><b>Où :</b> serveurs en Europe.</li>
        <li><b>Combien de temps :</b> jusqu’à la suppression de ton compte.</li>
        <li><b>Tes droits :</b> télécharger ta sauvegarde ou supprimer ton compte, à tout moment.</li>
      </ul>
    </SheetContent>
  </Sheet>
);

export interface OnbAccountProps {
  view: OnbView;
  email: string; setEmail: (v: string) => void;
  /** « Pas de compte ? » sur l'écran de connexion : à l'onboarding, on repart d'abord créer ses séances. */
  onNoAccount?: () => void;
  password: string; setPassword: (v: string) => void;
  pseudo: string; setPseudo: (v: string) => void; pseudoHint?: React.ReactNode;
  consent: boolean; setConsent: (v: boolean) => void;
  errors: SignupErrors;
  message: string | null;
  info: string | null;
  busy: boolean;
  code: string; setCode: (v: string) => void;
  allowSignup: boolean;
  /** Déjà connecté (changement de mot de passe depuis « Moi ») : ni « Changer d'adresse » ni « Retour à la connexion ». */
  signedIn?: boolean;
  actions: {
    signup: () => void; verifySignup: () => void; resend: (k: 'signup' | 'reset') => void; login: () => void;
    forgot: () => void; verifyReset: () => void; newPassword: () => void; finishProfile: () => void; go: (v: string) => void;
  };
  resume: { count: number; busy: boolean; restore: () => void };
  upload: {
    state: 'idle' | 'running' | 'done' | 'error'; sent: number; total: number; count: number; message: string | null;
    retry: () => void; done: () => void;
  };
}

const OnboardingAccount = (p: OnbAccountProps) => {
  const [sheet, setSheet] = useState(false);
  const cooldown = useCooldown(60, p.view);
  const submit = (fn: () => void) => (e: React.FormEvent) => { e.preventDefault(); fn(); };

  // « Rien reçu ? » : gris sans souligné tant que le compte à rebours tourne, bleu souligné (et cliquable) quand il est fini.
  // Un clic renvoie un code : « Code renvoyé » s'affiche avec un nouveau compte à rebours à droite.
  const [justSent, setJustSent] = useState(false);
  useEffect(() => { if (cooldown.left <= 0) setJustSent(false); }, [cooldown.left]);
  const [confirmChange, setConfirmChange] = useState(false);
  const resendRow = (kind: 'signup' | 'reset') => (
    <div className="flex items-center justify-between mt-3 mb-4 text-xs">
      {cooldown.left > 0 ? (
        <span className="onb-link idle">{justSent ? 'Code renvoyé' : 'Rien reçu ?'}</span>
      ) : (
        <button type="button" className="onb-link" disabled={p.busy}
          onClick={() => { p.actions.resend(kind); setJustSent(true); cooldown.restart(); }}>Rien reçu ?</button>
      )}
      <span className="text-muted-foreground">{cooldown.left > 0 ? `Renvoyer dans ${mmss(cooldown.left)}` : ''}</span>
    </div>
  );

  if (p.view === 'signup' || p.view === 'finishProfile') {
    const finishing = p.view === 'finishProfile';
    return (
      <Screen title={finishing ? 'Termine ton profil' : 'Crée ton compte'}
        sub={finishing ? 'Ton compte existe, il manque ton pseudo et ton accord.' : 'Pour garder tes séances, même si tu changes de téléphone.'}>
        <form onSubmit={submit(finishing ? p.actions.finishProfile : p.actions.signup)} noValidate>
          {!finishing && (
            <>
              <FloatField label="Adresse e-mail" value={p.email} onChange={p.setEmail} type="email" error={p.errors.email}
                inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" />
              <FloatField label="Mot de passe" value={p.password} onChange={p.setPassword} secret autoComplete="new-password" />
              <PasswordHint password={p.password} error={p.errors.password} />
            </>
          )}
          <div className="mt-2.5 mb-3">
            <FloatField label="Pseudo" value={p.pseudo} onChange={p.setPseudo} autoComplete="nickname" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={60} error={p.errors.pseudo} />
            {p.pseudoHint}
          </div>
          <div className="onb-consent">
            <button type="button" role="checkbox" aria-checked={p.consent} aria-label="J’accepte" className={`onb-box${p.consent ? ' on' : ''}`}
              onClick={() => p.setConsent(!p.consent)}>{p.consent && <Check size={16} strokeWidth={3} />}</button>
            <p>
              <span onClick={() => p.setConsent(!p.consent)}>{CONSENT_TEXT}</span>{' '}
              <button type="button" className="onb-link-inline" onClick={() => setSheet(true)}>En savoir plus</button>
            </p>
          </div>
          {p.errors.consent && <p role="alert" className="onb-warn">{p.errors.consent}</p>}
          <Notice message={p.message} />
          <button type="submit" className="btn-neon touch-target w-full px-4 mt-4" disabled={p.busy}>{p.busy ? 'Envoi…' : 'Continuer'}</button>
          <p className="onb-hint mt-2 text-center">{TERMS_NOTE}</p>
        </form>
        {!finishing && (
          <button type="button" className="onb-under" onClick={() => p.actions.go('login')}>J’ai déjà un compte</button>
        )}
        <PrivacySheet open={sheet} onOpenChange={setSheet} />
      </Screen>
    );
  }

  if (p.view === 'code' || p.view === 'forgotCode') {
    const reset = p.view === 'forgotCode';
    return (
      <Screen title="Regarde tes e-mails" icon="✉️"
        sub={<>On a envoyé un code à 6 chiffres à<br /><b className="text-foreground">{p.email}</b></>}>
        <form onSubmit={submit(reset ? p.actions.verifyReset : p.actions.verifySignup)}>
          <CodeBoxes value={p.code} onChange={p.setCode} />
          <Notice message={p.message} />
          <div className="onb-tip">
            <p>Regarde dans tes courriers indésirables.</p>
          </div>
          {resendRow(reset ? 'reset' : 'signup')}
          <button type="submit" className="btn-neon touch-target w-full px-4" disabled={p.busy || p.code.length !== 6}>{p.busy ? 'Vérification…' : 'Confirmer'}</button>
        </form>
        {!p.signedIn && <button type="button" className="onb-under" onClick={() => setConfirmChange(true)}>Changer d’adresse</button>}
        <AlertDialog open={confirmChange} onOpenChange={setConfirmChange}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Changer d’adresse e-mail ?</AlertDialogTitle>
              <AlertDialogDescription>
                Tu t’inscris avec une autre adresse. Le code envoyé à {p.email} ne servira plus : tu en recevras un nouveau.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Garder cette adresse</AlertDialogCancel>
              <AlertDialogAction onClick={() => p.actions.go(reset ? 'forgot' : 'signup')}>Changer d’adresse</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Screen>
    );
  }

  if (p.view === 'login') {
    return (
      <Screen title="Re-bonjour !" sub="Connecte-toi pour retrouver tes séances.">
        <form onSubmit={submit(p.actions.login)} noValidate>
          <FloatField label="Adresse e-mail" value={p.email} onChange={p.setEmail} type="email" error={p.errors.email}
            inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" />
          <FloatField label="Mot de passe" value={p.password} onChange={p.setPassword} secret autoComplete="current-password" />
          <Notice message={p.message} />
          <div className="flex justify-end mb-3 mt-1">
            <button type="button" className="onb-link" onClick={() => p.actions.go('forgot')}>Mot de passe oublié ?</button>
          </div>
          <button type="submit" className="btn-neon touch-target w-full px-4" disabled={p.busy}>{p.busy ? 'Connexion…' : 'Se connecter'}</button>
        </form>
        {p.allowSignup && (
          <p className="onb-foot">Pas de compte ? <button type="button" className="onb-link" onClick={() => (p.onNoAccount ? p.onNoAccount() : p.actions.go('signup'))}>Créer un compte</button></p>
        )}
      </Screen>
    );
  }

  if (p.view === 'forgot') {
    return (
      <Screen title="Mot de passe oublié" sub="Entre ton adresse : on t’envoie un code à 6 chiffres.">
        <form onSubmit={submit(p.actions.forgot)} noValidate>
          <FloatField label="Adresse e-mail" value={p.email} onChange={p.setEmail} type="email" error={p.errors.email}
            inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" />
          <p className="onb-hint mb-3">Le code arrive en quelques secondes. Pense à regarder tes courriers indésirables.</p>
          <Notice message={p.message} />
          <button type="submit" className="btn-neon touch-target w-full px-4 mt-3" disabled={p.busy}>{p.busy ? 'Envoi…' : 'Envoyer le code'}</button>
        </form>
        {!p.signedIn && <button type="button" className="onb-under" onClick={() => p.actions.go('login')}>Retour à la connexion</button>}
      </Screen>
    );
  }

  if (p.view === 'newPassword') {
    return (
      <Screen title="Nouveau mot de passe" sub="Code confirmé. Choisis un nouveau mot de passe.">
        <form onSubmit={submit(p.actions.newPassword)}>
          <FloatField label="Nouveau mot de passe" value={p.password} onChange={p.setPassword} secret autoComplete="new-password" />
          <PasswordHint password={p.password} />
          <Notice message={p.message} />
          <button type="submit" className="btn-neon touch-target w-full px-4 mt-4" disabled={p.busy}>{p.busy ? 'Enregistrement…' : 'Enregistrer et me connecter'}</button>
        </form>
      </Screen>
    );
  }

  // resume : le compte contient déjà des séances, c'est lui la référence : on les reprend sur ce téléphone.
  if (p.view === 'resume') {
    const r = p.resume;
    return (
      <Screen title="Compte retrouvé.">
        <p className="onb-pill" role="status"><Cloud size={16} className="inline -mt-0.5 mr-1.5" />
          {r.count} séance{r.count > 1 ? 's' : ''} dans ton compte</p>
        <button type="button" className="btn-neon touch-target w-full px-4 mt-4" disabled={r.busy} onClick={r.restore}>Continuer</button>
      </Screen>
    );
  }

  // upload : l'envoi démarre tout seul, la personne voit l'avancement puis « C'est sauvegardé. »
  const u = p.upload;
  const pct = u.total > 0 ? Math.min(100, Math.round((u.sent / u.total) * 100)) : 0;
  if (u.state === 'done') {
    return (
      <Screen title="C’est sauvegardé.">
        <p className="onb-pill" role="status"><Cloud size={16} className="inline -mt-0.5 mr-1.5" />
          {u.count > 0 ? `${u.count} séance${u.count > 1 ? 's' : ''} dans ton compte` : 'Ton programme est dans ton compte'}</p>
        <p className="onb-sub">Si tu changes de téléphone, il suffit de te connecter.</p>
        <button type="button" className="btn-neon touch-target w-full px-4 mt-4" onClick={u.done}>Continuer</button>
      </Screen>
    );
  }
  if (u.state === 'error') {
    return (
      <Screen title="Envoi interrompu">
        <Notice message={u.message} />
        <button type="button" className="btn-neon touch-target w-full px-4 mt-4" onClick={u.retry}>Réessayer</button>
      </Screen>
    );
  }
  return (
    <Screen title="On sauvegarde…">
      <div className="onb-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
    </Screen>
  );
};

export default OnboardingAccount;
