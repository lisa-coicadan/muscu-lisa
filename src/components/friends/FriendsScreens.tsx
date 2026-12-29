// Écrans de l'onglet Amis (version « Muscu DEV »). La source des données est donnée en propriété :
// les vrais comptes (FriendsLive) ou les personnes inventées (demoModel).
import { SupersetTitle } from '../SupersetRecap';
import DeloadBadge from '@/components/DeloadBadge';
import SessionCardioLines from '@/components/SessionCardioLines';
import { cardioPhrase } from '@/lib/sessionCardio';
import { clearTarget, onTarget, peekTarget } from '@/lib/notifOpen';
import { formatCardioDuration, formatKm, formatSessionDuration, postPace } from '@/lib/cardio';
import { MutableRefObject, ReactNode, createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Bell, BellRing, Trophy, Pin as PinGlyph, User, Target, SlidersHorizontal, BarChart3, Dumbbell, ListFilter, CalendarDays, ChevronLeft, ChevronRight, Heart, Medal as MedalIcon, MessageCircle, Pencil, Plus, Settings, Trash2, UserMinus, X } from 'lucide-react';
import SwipeBackScreen from '@/components/SwipeBackScreen';
import UndoToast from '@/components/UndoToast';
import SessionBody from '@/components/SessionBody';
import ProfileAvatar from '@/components/ProfileAvatar';
import ProfileIconPopup from '@/components/ProfileIconPopup';
import { Duel, MonthBody, ProgramSessions, ProgramTalk, Records } from './FriendProfileParts';
import { duel, toSpecify } from '@/lib/social/profile';
import { withProfileColor, withProfileIcon } from '@/lib/profileIcons';
import type { AppData } from '@/lib/types';
import { rememberScreen, type ScreenId } from '@/lib/screenMemory';
import {
  groupTotals, lastActivityLabel, myChallenge, needsMotivation, postAge, rank, timeAgo, togglePin, type Ranked,
} from '@/lib/friends';
import { NOTIF_KINDS, readNotifPrefs, writeNotifPref, type NotifKind } from '@/lib/social/notifPrefs';
import { withTimeout } from '@/lib/social/withTimeout';
import { TOO_MANY, daysSinceLast, monthProgress, notifications, type Comment, periodEntries, periodRange, periodsBack, type Period, type Note, type FriendRecord, type Person, type Pin, type Post, type PostExercise, type SocialActions, type SocialModel } from '@/lib/social/model';

type View =
  | { name: 'session'; post: string } | { name: 'profile'; who: string } | { name: 'friendsOf'; who: string }
  | { name: 'program'; who: string } | { name: 'duel'; who: string }
  | { name: 'add' } | { name: 'requests' } | { name: 'friends' } | { name: 'week' } | { name: 'inbox' } | { name: 'pins' }
  | { name: 'account' } | { name: 'notifs' };

const card = 'rounded-3xl bg-card border border-border/60';
const pill = 'min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform';
const PINK = `${pill} bg-primary text-primary-foreground`;
const GREY = `${pill} bg-foreground/10 text-foreground`;
const GREEN = `${pill} bg-success text-success-foreground`;
const RED = `${pill} bg-destructive/15 text-destructive`;
const h2 = 'mt-6 mb-2 px-1 text-lg font-bold text-foreground';
const small = 'text-[13px] text-muted-foreground';

// Teintes douces et transparentes, jamais rose ni bleu (ces couleurs sont celles des boutons).
const COLORS = ['bg-amber-400/25 text-amber-200', 'bg-emerald-400/25 text-emerald-200', 'bg-orange-400/25 text-orange-200', 'bg-lime-400/25 text-lime-200', 'bg-stone-400/25 text-stone-200'];
const colorOf = (id: string) => COLORS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
const tonnes = (kg: number) => (kg >= 10000 ? `${Math.round(kg / 1000)} t` : `${kg.toLocaleString('fr-FR')} kg`);
const FEED_MAX = 8;
const postKey = (p: Post) => `${p.userId}/${p.id}`;

// Mon icône de profil, partagée avec tous les Avatar de l'écran (les amis gardent leur initiale).
const MyAvatarContext = createContext<{ icon?: string; color?: string } | null>(null);

const Avatar = ({ who, big, small: mini }: { who: Person; big?: boolean; small?: boolean }) => {
  const mine = useContext(MyAvatarContext);
  if (mine && who.relation === 'me') {
    return <span className="shrink-0"><ProfileAvatar icon={mine.icon} name={who.name} color={mine.color} size={big ? 80 : mini ? 32 : 44} /></span>;
  }
  if (who.icon) {
    return <span className="shrink-0"><ProfileAvatar icon={who.icon} name={who.name} color={who.iconColor} size={big ? 80 : mini ? 32 : 44} /></span>;
  }
  return (
    <span aria-hidden="true" className={`shrink-0 rounded-full grid place-items-center font-bold ${colorOf(who.id)} ${big ? 'h-20 w-20 text-3xl' : mini ? 'h-8 w-8 text-xs' : 'h-11 w-11'}`}>
      {who.name[0]?.toUpperCase()}
    </span>
  );
};

// Médaille or, argent, bronze pour les trois premiers ; un simple numéro ensuite.
const MEDALS = ['text-[#f5c542]', 'text-[#c9d1dc]', 'text-[#d08a4e]'];
// Titre d'une période passée : tous les premiers ex æquo sont nommés.
function winners(ranked: (Ranked & { id: string })[], me: string) {
  const first = ranked.filter((r) => r.place === 1);
  if (!first.length) return 'Personne n’a gagné';
  const others = first.filter((r) => r.id !== me).map((r) => r.name);
  const names = others.length > 1 ? `${others.slice(0, -1).join(', ')} et ${others[others.length - 1]}` : others[0];
  if (others.length < first.length) return names ? `Tu as gagné avec ${names}` : 'Tu as gagné';
  return `${names} ${others.length > 1 ? 'ont' : 'a'} gagné`;
}

const Medal = ({ place }: { place: number }) => (!place ? <span className="w-9 shrink-0" /> : place <= 3 ? (
  <span className={`flex w-9 shrink-0 flex-col items-center text-xs font-bold ${MEDALS[place - 1]}`}>
    <MedalIcon size={22} aria-hidden="true" />{place === 1 ? '1er' : `${place}e`}
  </span>
) : <span className="w-9 shrink-0 text-center text-base font-bold text-muted-foreground">{place}</span>);

// Épingles : le titre en petit au-dessus, la valeur dessous, tout aligné à gauche.
const PinList = ({ pins }: { pins: Pin[] }) => (
  <div className={`${card} divide-y divide-border/60 px-4`}>
    {pins.map(([title, value, record]) => (
      <div key={title} className="py-3">
        <span className={`block ${small}`}>{title}</span>
        <b className={`block ${record ? 'text-success' : 'text-foreground'}`}>{value}</b>
      </div>
    ))}
  </div>
);

// Composant à part : son texte ne doit pas se perdre quand le reste de l'écran se redessine.
const CommentForm = ({ id, onSend }: { id: string; onSend: (text: string) => Promise<boolean> }) => {
  const [draft, setDraft] = useState('');
  const form = useRef<HTMLFormElement>(null);
  // Clavier ouvert : le champ se place juste au-dessus du clavier (l'iPhone le laisse sinon à moitié caché).
  const lift = () => { form.current?.scrollIntoView({ block: 'end' }); };
  useEffect(() => {
    const vv = window.visualViewport;
    const onResize = () => { if (form.current?.contains(document.activeElement)) lift(); };
    vv?.addEventListener('resize', onResize);
    vv?.addEventListener('scroll', onResize);
    return () => { vv?.removeEventListener('resize', onResize); vv?.removeEventListener('scroll', onResize); };
  }, []);
  return (
    <form ref={form} className="mt-2 flex gap-2 scroll-mb-2" onSubmit={async (e) => {
      e.preventDefault();
      if (draft.trim() && await onSend(draft.trim())) setDraft('');
    }}>
      <input id={id} aria-label="Commentaire" value={draft} maxLength={500} onChange={(e) => setDraft(e.target.value)} placeholder="Ajouter un commentaire" className="min-h-11 min-w-0 flex-1 rounded-2xl bg-foreground/10 px-4 text-base text-foreground" />
      {draft.trim() && <button type="submit" className={PINK}>Envoyer</button>}
    </form>
  );
};

// `onAvatar` : l'icône devient un bouton à part (profil de la personne), le reste de la ligne garde son action.
const Row = ({ who, sub, title, children, onOpen, onAvatar }: { who: Person; sub?: ReactNode; title?: ReactNode; children?: ReactNode; onOpen?: () => void; onAvatar?: () => void }) => (
  <div className="flex items-center gap-3 px-4 py-2.5 min-h-16">
    {onAvatar && <button type="button" aria-label={`Profil de ${who.name}`} onClick={onAvatar} className="grid min-h-11 min-w-11 shrink-0 place-items-center"><Avatar who={who} /></button>}
    <button type="button" onClick={onOpen} disabled={!onOpen} className="flex flex-1 min-w-0 min-h-11 items-center gap-3 text-left">
      {!onAvatar && <Avatar who={who} />}
      <span className="min-w-0">
        <b className="block text-foreground">{title ?? who.name}</b>
        {sub && <span className={`block ${small}`}>{sub}</span>}
      </span>
    </button>
    {children}
  </div>
);

// Durées en minutes et secondes (« 33min20 »), jamais de minute à virgule.
const Stats = ({ items }: { items: [string, string][] }) => (
  // À trois, chaque colonne prend la largeur de son chiffre (« 1h 21min », « 10 848 kg ») : jamais coupé sur deux lignes.
  <div className={`mt-3 grid gap-2 ${items.length === 3 ? 'grid-cols-[auto_auto_auto] justify-between' : 'grid-cols-3'}`}>
    {items.map(([v, l]) => (
      <div key={l}>
        <b className="block whitespace-nowrap text-xl tabular-nums text-foreground">{v}</b>
        <span className="text-xs text-muted-foreground">{l}</span>
      </div>
    ))}
  </div>
);

// Une seule jauge : un morceau par séance faite, dans l'ordre ; le reste en transparence.
const Gauge = ({ r, big }: { r: Ranked; big?: boolean }) => (
  <div role="img" aria-label={`${r.name} : ${r.total} séances sur ${r.goal}`} className={`mt-2 flex gap-[2px] ${big ? 'h-4' : 'h-2.5'}`}>
    {r.done.map((t, i) => (
      <i key={i} className={`flex-1 rounded-sm ${t === 'm' ? 'bg-primary' : 'bg-accent-blue'}`} />
    ))}
    {Array.from({ length: r.missingMuscu }, (_, i) => <i key={`m${i}`} className="flex-1 rounded-sm border border-primary/35" />)}
    {Array.from({ length: r.missingCardio }, (_, i) => <i key={`c${i}`} className="flex-1 rounded-sm border border-accent-blue/35" />)}
  </div>
);

// Rose : seulement les méthodes de force ; le dropset est en bleu (choix de Lisa).
const methodColor = (method: string) => (method === 'Dropset' ? 'bg-accent-blue/15 text-accent-blue' : 'bg-primary/15 text-primary');

const Exercise = ({ ex }: { ex: PostExercise }) => (
  <div>
    <b className="text-foreground">{ex.name}</b>
    {ex.record && <span className="ml-2 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-bold text-success">★ Record</span>}
    <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold">
      {ex.unilateral && <span className="rounded-full bg-accent-blue/15 px-2 py-0.5 text-accent-blue">Unilatéral</span>}
      <span className="ml-auto flex gap-1.5">
        {ex.method && <span className={`rounded-full px-2 py-0.5 ${methodColor(ex.method)}`}>{ex.method}</span>}
        {ex.equipment && <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-muted-foreground">{ex.equipment}</span>}
      </span>
    </div>
    {ex.lines.map((l, i) => <p key={i} className="mt-1 text-left tabular-nums text-foreground">{l}</p>)}
    {!!ex.missed && <p className="mt-1 text-left text-xs text-muted-foreground">{ex.missed > 1 ? `${ex.missed} séries non faites` : '1 série non faite'}</p>}
    {!!ex.pct && ex.pct > 0 && <p className="mt-2 text-left text-xs font-semibold text-success">↗ +{ex.pct} % depuis la dernière séance</p>}
  </div>
);

/** Un superset se lit comme un seul exercice : les deux noms en titre, puis le travail de chacun, dans le même ordre. */
const Superset = ({ items }: { items: PostExercise[] }) => (
  <div>
    <b className="text-foreground"><SupersetTitle names={items.map((ex) => ex.name)} /></b>
    <p className="mt-0.5 text-[11px] text-muted-foreground">Superset</p>
    {items.map((ex) => (
      <div key={ex.name} className="mt-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <span className="mr-auto text-base font-normal tabular-nums text-foreground">{ex.lines[0]}</span>
          {ex.record && <span className="rounded-full bg-success/15 px-2 py-0.5 text-success">★ Record</span>}
          {ex.unilateral && <span className="rounded-full bg-accent-blue/15 px-2 py-0.5 text-accent-blue">Unilatéral</span>}
          {ex.method && <span className={`rounded-full px-2 py-0.5 ${methodColor(ex.method)}`}>{ex.method}</span>}
          {ex.equipment && <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-muted-foreground">{ex.equipment}</span>}
        </div>
        {ex.lines.slice(1).map((l, i) => <p key={i} className="mt-1 text-left tabular-nums text-foreground">{l}</p>)}
        {!!ex.missed && <p className="mt-1 text-left text-xs text-muted-foreground">{ex.missed > 1 ? `${ex.missed} séries non faites` : '1 série non faite'}</p>}
        {!!ex.pct && ex.pct > 0 && <p className="mt-1 text-left text-xs font-semibold text-success">↗ +{ex.pct} % depuis la dernière séance</p>}
      </div>
    ))}
  </div>
);

const VERDICT = { better: '↗ Meilleure', similar: '= Similaire', below: '↘ En dessous' };
const signed = (n: number) => `${n > 0 ? '+' : ''}${n} %`;

export interface FriendsScreensProps {
  model: SocialModel;
  actions: SocialActions;
  /** Titres des épingles proposées (avec leur valeur) et celles que j'ai choisies. */
  pinChoices: Pin[];
  pins: string[];
  onPins: (pins: string[]) => void;
  notice?: string;
  /** Réglage des notifications par ami. */
  bells?: boolean;
  /** Notifications sur ce téléphone (vrais comptes seulement). */
  push?: { state: 'on' | 'off' | 'denied' | 'unsupported'; enable: () => void };
  /** La page du compte (connexion, sauvegardes, données…), affichée dans « Mon compte ». */
  account?: (extra: ReactNode) => ReactNode;
  /** Vrai quand la page principale du compte est affichée : elle place alors mes amis sous la sauvegarde. */
  accountReady?: boolean;
  /** Retour d'une sous-page du compte, s'il y en a une d'ouverte. */
  accountBack?: MutableRefObject<((immediate?: boolean) => void) | null>;
  accountSub?: ScreenId | null;
  /** Mon icône de profil (onglet Moi) : l'image se touche pour la changer. Absent = simple initiale, sans stylo. */
  /** Touche sur moi-même : va dans l'onglet Moi. */
  onOpenMe?: () => void;
  myAvatar?: { icon?: string; color?: string; onChange: (partial: Partial<AppData>) => void };
  startOnAccount?: boolean;
  onAccountClosed?: () => void;
  /** Onglet Moi : « Mon compte » n'est plus dans Amis. */
  withMe?: boolean;
  /** Cet écran est l'onglet Moi lui-même : mon profil, avec la roue des réglages en haut à droite. */
  meRoot?: boolean;
  /** Ouvre un réglage avancé (Profil, Objectifs…) ; `advancedSections` donne les lignes à afficher. */
  onAdvanced?: (section: string) => void;
  /** Mes exercices sans matériel, et la page des réglages où les préciser (« Qui est le plus fort ? »). */
  unsorted?: string[];
  onSpecify?: () => void;
  advancedSections?: [group: string, rows: [key: string, label: string][]][];
}

const FriendsScreens = ({ model, actions, pinChoices, pins, onPins, notice, bells, push, account, accountReady, accountBack, accountSub, startOnAccount, onAccountClosed, withMe, meRoot, onAdvanced, advancedSections, myAvatar, onOpenMe, unsorted, onSpecify }: FriendsScreensProps) => {
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [popped, setPopped] = useState('');
  // J'aime affiché tout de suite, sans attendre la réponse du serveur (retiré si l'envoi échoue).
  const [likeNow, setLikeNow] = useState<Record<string, boolean>>({});
  const [stack, setStack] = useState<View[]>(startOnAccount ? [{ name: 'account' }] : []);
  const go = (v: View) => setStack((s) => [...s, v]);
  // Me toucher moi-même ramène sur mon profil (onglet Moi), jamais sur une page d'ami.
  const openProfile = (p: Person) => {
    if (p.relation !== 'me') { go({ name: 'profile', who: p.id }); return; }
    if (meRoot) setStack([]); else onOpenMe?.();
  };
  // `immediate` : fermeture par glissement du doigt (la page est déjà partie), sans la faire repartir une seconde fois.
  const back = (immediate = false) => {
    const top = stack[stack.length - 1];
    if (top?.name === 'account' && accountBack?.current) { accountBack.current(immediate); return; }
    setStack((s) => s.slice(0, -1));
    if (top?.name === 'account') onAccountClosed?.();
  };
  // Flèche retour : la page repart vers la droite (200 ms) avant d'être retirée. Le glissement du doigt, lui, ferme tout de suite.
  const [leavingTop, setLeavingTop] = useState(false);
  const leave = () => {
    const top = stack[stack.length - 1];
    // Une page du compte : AccountFlow fait lui-même repartir la page.
    if ((top?.name === 'account' && accountBack?.current) || leavingTop) { if (!leavingTop) back(); return; }
    setLeavingTop(true);
    setTimeout(() => { setLeavingTop(false); back(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200);
  };
  // App laissée ouverte puis reprise un autre jour : on redessine, pour que la semaine reparte bien le lundi.
  const [, redraw] = useState(0);
  useEffect(() => {
    const wake = () => { if (document.visibilityState === 'visible') redraw((n) => n + 1); };
    document.addEventListener('visibilitychange', wake);
    return () => document.removeEventListener('visibilitychange', wake);
  }, []);
  const [query, setQuery] = useState('');
  const [searched, setSearched] = useState<{ q: string; ids: string[]; error?: 'tooMany' | 'failed' }>({ q: '', ids: [] });
  // Personnes trouvées, gardées pour ouvrir leur profil : elles ne sont pas dans la liste reçue de la base.
  const [found, setFound] = useState<Record<string, Person>>({});
  const [copied, setCopied] = useState(false);
  const copyPseudo = async (pseudo: string) => {
    try { await navigator.clipboard.writeText(pseudo); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setFailed(true); }
  };
  const { search } = actions;
  useEffect(() => {
    const q = query.trim();
    if (!q || !search) { setSearched({ q, ids: [], error: q ? 'failed' : undefined }); return; }
    // Une lettre de plus annule la recherche d'avant : une réponse lente ne remplace jamais une plus récente.
    let live = true;
    const wait = setTimeout(() => {
      withTimeout(search(q)).then((people) => {
        if (!live) return;
        setFound((f) => ({ ...f, ...Object.fromEntries(people.map((p) => [p.id, p])) }));
        setSearched({ q, ids: people.map((p) => p.id) });
      }).catch((e) => { if (live) setSearched({ q, ids: [], error: (e as Error)?.message === TOO_MANY ? 'tooMany' : 'failed' }); });
    }, 300);
    return () => { live = false; clearTimeout(wait); };
  }, [query, search]);
  const [likersOf, setLikersOf] = useState<string[]>();
  const [seen, setSeen] = useState(() => Number(localStorage.getItem('friends-seen')) || 0);
  // Classement : Semaine ou Mois, et les flèches pour reculer d'une période.
  const [unit, setUnit] = useState<'week' | 'month'>('week');
  const [ago, setAgo] = useState(0);
  const period: Period = { unit, ago };
  const oldest = periodsBack(model, unit);
  // Les choix sont gardés sur le compte (pour que le serveur les respecte) et sur ce téléphone.
  const [prefs, setPrefs] = useState(() => model.prefs ?? readNotifPrefs());
  useEffect(() => { if (model.prefs) setPrefs(model.prefs); }, [model.prefs]);
  const choose = (kind: NotifKind, on: boolean) => {
    setPrefs(writeNotifPref(kind, on));
    void actions.notifPref?.(kind, on)?.catch(() => {});
  };
  const [closed, setClosed] = useState<string>();
  const [allPosts, setAllPosts] = useState(false);
  // Suppression d'un commentaire : retardée de 5 s pour pouvoir annuler (même bandeau que dans le reste de l'app).
  const [undoing, setUndoing] = useState<{ post: Post; comment: Comment } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>();
  const commitDelete = (u: { post: Post; comment: Comment }) => { void actions.removeComment?.(u.post, u.comment).catch(() => setFailed(true)); };
  const removeLater = (post: Post, comment: Comment) => {
    if (undoing) { clearTimeout(undoTimer.current); commitDelete(undoing); }
    const u = { post, comment };
    setUndoing(u);
    undoTimer.current = setTimeout(() => { setUndoing(null); commitDelete(u); }, 5000);
  };
  const cancelDelete = () => { clearTimeout(undoTimer.current); setUndoing(null); };
  const [localAlerts, setAlerts] = useState<string[]>([]);
  const alerts = actions.bell ? model.bells ?? [] : localAlerts;
  const toggleBell = (id: string) => {
    if (actions.bell) void actions.bell(id, !alerts.includes(id));
    else setAlerts((a) => (a.includes(id) ? a.filter((n) => n !== id) : [...a, id]));
  };
  const [failed, setFailed] = useState(false);
  const [writing, setWriting] = useState<{ who: Person; reply?: string; program?: boolean } | null>(null);
  // Félicitations affichées tout de suite, retirées si l'envoi échoue.
  const [cheeredNow, setCheeredNow] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState('');
  const [theirs, setTheirs] = useState<Record<string, string[]>>({});

  const view = stack[stack.length - 1];
  // Un écran ouvert par-dessus : la page de dessous ne défile plus (sinon deux barres de défilement).
  const covered = stack.length > 0;
  // Fil : on retient où on en était. Une séance qui s'ouvre remet la page du dessous en haut ; à la fermeture on revient au même endroit.
  const feedY = useRef(0);
  const coveredNow = useRef(covered);
  coveredNow.current = covered;
  useEffect(() => {
    const keep = () => { if (!coveredNow.current) feedY.current = window.scrollY; };
    window.addEventListener('scroll', keep, { passive: true });
    return () => window.removeEventListener('scroll', keep);
  }, []);
  const wasCovered = useRef(false);
  useLayoutEffect(() => {
    // Une séance qui s'ouvre remet la page du dessous en haut : on la remet tout de suite, avant l'affichage, pour que le glissement de fermeture montre le bon endroit.
    if (covered && !wasCovered.current) window.scrollTo(0, feedY.current);
    if (wasCovered.current && !covered) {
      window.scrollTo(0, feedY.current);
      requestAnimationFrame(() => window.scrollTo(0, feedY.current));
    }
    wasCovered.current = covered;
  }, [covered]);
  useEffect(() => {
    if (!covered) return;
    const root = document.documentElement;
    const before = [root.style.overflow, document.body.style.overflow];
    root.style.overflow = document.body.style.overflow = 'hidden';
    return () => { [root.style.overflow, document.body.style.overflow] = before; };
  }, [covered]);
  const viewing = view?.name === 'friendsOf' ? view.who : undefined;
  useEffect(() => {
    if (viewing) actions.friendsOf(viewing).then((ids) => setTheirs((t) => ({ ...t, [viewing]: ids }))).catch(() => setFailed(true));
  }, [viewing, actions]);

  const run = async (task: Promise<void>) => {
    setFailed(false);
    try { await task; return true; } catch { setFailed(true); return false; }
  };

  const byId = new Map(model.people.map((p) => [p.id, p]));
  // Personne sortie de la liste (ami retiré à l'instant) : on garde son nom, jamais ses chiffres.
  const names = useRef<Record<string, Person>>({});
  for (const { stats: _, ...p } of model.people) names.current[p.id] = { ...p, relation: 'none' };
  const person = (id: string): Person => byId.get(id) ?? found[id] ?? names.current[id] ?? { id, name: '?', friendCount: 0, relation: 'none' };
  const me = person(model.me);
  const friends = model.people.filter((p) => p.relation === 'friend');
  const requests = model.people.filter((p) => p.relation === 'incoming');
  const latest = model.notes[0];
  const banner = latest && (latest.kind === 'motivation' || latest.kind === 'program') && !latest.answered && closed !== latest.id ? latest : undefined;
  const news: Note[] = [...requests.map((p): Note => ({ id: `r-${p.id}`, userId: p.id, kind: 'request', text: '', at: 0 })), ...notifications(model)];
  const unseen = !!banner || news.some((n) => n.at > seen);
  const openNews = () => { const now = Date.now(); localStorage.setItem('friends-seen', String(now)); setSeen(now); go({ name: 'inbox' }); };
  // Notification touchée : on ouvre l'écran qui montre ce qu'elle annonce. Une séance pas encore
  // chargée reste en attente jusqu'à la mise à jour suivante.
  useEffect(() => {
    let wait: ReturnType<typeof setTimeout> | undefined;
    const open = (late?: boolean) => {
      const target = peekTarget();
      if (!target) return;
      if (target.startsWith('session:')) {
        const post = target.slice('session:'.length);
        if (model.posts.some((p) => postKey(p) === post)) setStack([{ name: 'session', post }]);
        // Pas encore chargée : on attend la mise à jour ; si elle ne la contient pas, les notifications s'ouvrent.
        else if (!late) { wait = setTimeout(() => open(true), 6000); return; }
        else setStack([{ name: 'inbox' }]);
      } else if (target === 'inbox' || target === 'requests') setStack([{ name: target }]);
      clearTarget();
    };
    const off = onTarget(() => open());
    return () => { off?.(); if (wait) clearTimeout(wait); };
  }, [model.posts]);

  const motivate = (who: Person, reply?: string) => { setMessage(''); setWriting({ who, reply }); };
  const send = async () => {
    if (!message.trim() || !writing) return;
    const { who, reply, program } = writing;
    if (await run(program ? actions.askProgram!(who.id, message.trim()) : actions.motivate(who.id, message.trim(), reply))) setWriting(null);
  };
  const hasCheered = (key: string) => cheeredNow[key] ?? !!model.cheered?.includes(key);
  // Un second appui pendant l'envoi ne compte pas.
  const cheering = useRef(new Set<string>());
  const cheer = (who: Person, r: FriendRecord) => {
    const key = `${who.id}/${r.id}`;
    if (cheering.current.has(key)) return;
    cheering.current.add(key);
    const on = !hasCheered(key);
    setCheeredNow((c) => ({ ...c, [key]: on }));
    void run((on ? actions.cheer! : actions.uncheer!)(who.id, r)).then((ok) => {
      cheering.current.delete(key);
      if (!ok) setCheeredNow((c) => ({ ...c, [key]: !on }));
    });
  };
  const writingTitle = writing && (writing.reply ? `Répondre à ${writing.who.name}` : writing.program ? `Question ou conseil à ${writing.who.name}` : `Motiver ${writing.who.name}`);

  // Discret : du texte rose, sans fond (la zone de toucher reste à 44 px).
  const Motivate = ({ who }: { who: Person }) => <button type="button" aria-label={`Motiver ${who.name}`} className="min-h-11 shrink-0 px-2 text-sm font-semibold text-primary active:opacity-60" onClick={() => motivate(who)}>Motiver</button>;
  const Relation = ({ who }: { who: Person }) => {
    if (who.relation === 'me') return null;
    if (who.relation === 'friend') return <span className={small}>Amis ✓</span>;
    if (who.relation === 'incoming') return <button type="button" className={GREEN} onClick={() => run(actions.accept(who.id))}>Accepter</button>;
    const asked = who.relation === 'sent';
    return (
      <button type="button" className={asked ? GREY : PINK} onClick={() => run(asked ? actions.remove(who.id) : actions.ask(who.id))}>
        {asked ? 'Demande envoyée' : 'Ajouter'}
      </button>
    );
  };

  const likedBy = (post: Post) => {
    const want = likeNow[postKey(post)];
    if (want === undefined || want === post.likedBy.includes(me.id)) return post.likedBy;
    return want ? [...post.likedBy, me.id] : post.likedBy.filter((u) => u !== me.id);
  };
  const toggleLike = (post: Post) => {
    const key = postKey(post);
    const before = likedBy(post);
    const next = !before.includes(me.id);
    setLikeNow((o) => ({ ...o, [key]: next }));
    setPopped(next ? key : '');
    void run(actions.like({ ...post, likedBy: before })).then(() =>
      setLikeNow((o) => { if (o[key] !== next) return o; const { [key]: _, ...rest } = o; return rest; }));
  };
  // Même principe pour le cœur d'un commentaire : affiché tout de suite, retiré si l'envoi échoue.
  const commentKey = (post: Post, c: Comment) => `${postKey(post)}#${c.id ?? `${c.userId}-${c.at}`}`;
  const commentLikes = (post: Post, c: Comment) => {
    const others = (c.likedBy ?? []).filter((u) => u !== me.id);
    return (likeNow[commentKey(post, c)] ?? c.likedBy?.includes(me.id)) ? [...others, me.id] : others;
  };
  const toggleCommentLike = (post: Post, c: Comment) => {
    const key = commentKey(post, c);
    const before = commentLikes(post, c);
    const next = !before.includes(me.id);
    setLikeNow((o) => ({ ...o, [key]: next }));
    setPopped(next ? key : '');
    void run(actions.likeComment!(post, { ...c, likedBy: before })).then(() =>
      setLikeNow((o) => { if (o[key] !== next) return o; const { [key]: _, ...rest } = o; return rest; }));
  };
  const likers = (post: Post) => {
    const names = likedBy(post).map((u) => (u === me.id ? 'moi' : person(u).name));
    if (!names.length) return '';
    return `Aimé par ${names.length > 2 ? `${names[0]} et ${names.length - 1} autres` : names.join(' et ')}`;
  };
  // Fonction et non composant : le bouton reste en place, l'animation ne joue qu'à l'appui.
  // Comme Instagram ou Strava : cœur et bulle sans fond, alignés à gauche, puis « Aimé par … » juste en dessous.
  const like = (post: Post, commentField: string) => {
    const on = likedBy(post).includes(me.id);
    const icon = 'inline-flex h-11 min-w-11 items-center justify-center gap-1.5 px-2.5 text-foreground transition-transform active:scale-90';
    return (
      <div className="mt-2">
        <div className="-ml-2.5 flex items-center">
          <button type="button" aria-label="J’aime" aria-pressed={on} onClick={() => toggleLike(post)} className={`${icon} ${on ? 'text-primary' : ''}`}>
            <Heart size={24} strokeWidth={1.8} className={`${on ? 'fill-current' : ''} ${on && popped === postKey(post) ? 'motion-safe:animate-like' : ''}`} />
          </button>
          <button type="button" aria-label="Commentaires" onClick={() => document.getElementById(commentField)?.focus()} className={icon}>
            <MessageCircle size={24} strokeWidth={1.8} className="-scale-x-100" />
            {post.comments.length > 0 && <span className="text-sm font-semibold tabular-nums">{post.comments.length}</span>}
          </button>
        </div>
        {likedBy(post).length > 0 && (
          <button type="button" onClick={() => setLikersOf(likedBy(post))} className="-my-2 flex min-h-11 w-full items-center text-left text-[13px] font-semibold text-foreground">{likers(post)}</button>
        )}
      </div>
    );
  };

  const comments = (post: Post, limit?: number) => {
    const visible = post.comments.filter((c) => !(undoing && c.userId === undoing.comment.userId && c.at === undoing.comment.at));
    const shown = limit ? visible.slice(-limit) : visible;
    return (
      <>
        {visible.length > shown.length && (
          <button type="button" onClick={() => go({ name: 'session', post: postKey(post) })} className={`min-h-11 ${small}`}>Voir les {visible.length} commentaires</button>
        )}
        {shown.length > 0 && (
          <ul aria-label="Commentaires" className="mt-1 space-y-2">
            {shown.map((c, i) => {
              const who = person(c.userId);
              const hearts = commentLikes(post, c);
              const loved = hearts.includes(me.id);
              return (
                <li key={i} className="flex items-start gap-2 animate-slide-up">
                  {/* Bulle grise (choix de Lisa) : nom et heure en haut, le texte dessous, sans guillemets. */}
                  <button type="button" aria-label={`Profil de ${who.name}`} onClick={() => openProfile(who)} className="flex min-w-0 items-start gap-2 text-left">
                    <Avatar who={who} small />
                    <div className="min-w-0 rounded-2xl rounded-tl-md bg-foreground/10 px-3 py-2">
                      <p className="text-[13px]"><b className="text-foreground">{who.name}</b> <span className="text-muted-foreground">· {timeAgo(c.at)}</span></p>
                      <p className="break-words text-sm text-foreground">{c.text}</p>
                    </div>
                  </button>
                  <span className="-mr-3 ml-auto flex shrink-0">
                  {/* Le nombre (à gauche, pour que le cœur ne bouge pas sous le doigt) ouvre la liste de qui a aimé.
                      Sa zone de 44 px déborde sur le bord de la bulle (-ml-8) : il ne prend que la largeur du chiffre.
                      Mon propre commentaire ne s'aime pas : nombre et cœur gris forment ce seul bouton. */}
                  {hearts.length > 0 && (
                    <button type="button" aria-label={`Voir qui a aimé le commentaire de ${who.name}, ${hearts.length} j’aime`} onClick={() => setLikersOf(hearts)}
                      className={`inline-flex min-h-11 min-w-11 items-center gap-1.5 text-xs font-semibold tabular-nums active:opacity-60 ${c.userId === model.me ? 'justify-center text-muted-foreground' : '-ml-8 justify-end text-foreground'}`}>
                      {hearts.length}{c.userId === model.me && <Heart size={16} className="fill-current" />}
                    </button>
                  )}
                  {actions.likeComment && c.userId !== model.me && (
                    <button type="button" aria-pressed={loved} aria-label={`Aimer le commentaire de ${who.name}`}
                      onClick={() => toggleCommentLike(post, c)}
                      className={`grid min-h-11 min-w-11 place-items-center transition-transform active:scale-90 ${loved ? 'text-primary' : 'text-muted-foreground'}`}>
                      <Heart size={16} className={`${loved ? 'fill-current' : ''} ${loved && popped === commentKey(post, c) ? 'motion-safe:animate-like' : ''}`} />
                    </button>
                  )}
                  {actions.removeComment && (c.userId === model.me || post.userId === model.me) && (
                    <button type="button" aria-label="Supprimer ce commentaire" onClick={() => removeLater(post, c)}
                      className="grid min-h-11 min-w-11 shrink-0 place-items-center text-muted-foreground"><Trash2 size={16} /></button>
                  )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </>
    );
  };
  const sendComment = (post: Post) => (text: string) => run(actions.comment(post, text));

  const NoteCard = ({ n, onClose }: { n: Note; onClose?: () => void }) => {
    const who = person(n.userId);
    if (n.kind === 'like' || n.kind === 'commentLike' || n.kind === 'comment' || n.kind === 'request') {
      const label = n.kind === 'like' ? `a aimé ta séance « ${n.text} »` : n.kind === 'commentLike' ? `a aimé ton commentaire «\u00a0${n.text}\u00a0»` : n.kind === 'comment' ? `a commenté : « ${n.text} »` : 'veut devenir ton ami';
      return (
        <div className={card}>
          <Row who={who} title={<span className="font-normal"><b>{who.name}</b> {label}</span>} sub={n.at ? postAge('', n.at) : undefined}
            onAvatar={() => openProfile(who)} onOpen={() => go(n.post ? { name: 'session', post: n.post } : { name: 'requests' })} />
        </div>
      );
    }
    return (
      <div className={`${card} p-4`}>
        <div className="flex items-center gap-3">
          <button type="button" aria-label={`Profil de ${who.name}`} onClick={() => openProfile(who)} className="grid min-h-11 min-w-11 shrink-0 place-items-center"><Avatar who={who} /></button>
          <span className="flex-1">
            <b className="block text-foreground">{who.name} {n.kind === 'reply' ? 't’a répondu' : n.kind === 'program' ? 't’a écrit sur ton programme' : n.kind === 'bravo' ? 'te félicite 👏' : 'te motive'}</b>
            <span className={small}>{postAge('', n.at)}</span>
          </span>
        </div>
        {n.original && (
          <p className={`mt-2 break-words border-l-2 border-border pl-3 ${small}`}>
            <span className="block text-xs">{n.original.program ? 'Ton message sur son programme' : 'Ton message'}</span>« {n.original.text} »
          </p>
        )}
        <p className="mt-2 break-words text-foreground">{n.kind === 'bravo' ? <>Ton record : <b className="text-success">{n.text}</b></> : `« ${n.text} »`}</p>
        <div className="mt-3 flex gap-2">
          {(n.kind === 'motivation' || n.kind === 'program') && (n.answered
            ? <span className={`${small} self-center`}>Réponse envoyée ✓</span>
            : <button type="button" className={`${PINK} flex-1`} onClick={() => motivate(who, n.id)}>Répondre</button>)}
          {onClose && <button type="button" className={GREY} onClick={onClose}>Fermer</button>}
        </div>
      </div>
    );
  };

  const PostStats = ({ post }: { post: Post }) => {
    const d = post.data;
    if (d.kind === 'c') {
      const pace = postPace(d.title, d.duration, d.distanceKm);
      return <Stats items={[[d.distanceKm ? formatKm(d.distanceKm) : '—', 'distance'], ...(pace ? [pace] : []), [formatCardioDuration(d.duration ?? 0), 'durée']]} />;
    }
    // Les séries ; une séance publiée par une ancienne version n'a que ses répétitions.
    const count: [string, string] = d.sets != null ? [String(d.sets), d.sets > 1 ? 'séries' : 'série'] : [String(d.reps ?? 0), 'répétitions'];
    return (
      <>
      <Stats items={[[formatSessionDuration(d.duration), 'durée'], count, [`${(d.tonnage ?? 0).toLocaleString('fr-FR')} kg`, 'soulevés']]} />
      {d.cardio?.length ? <p className="mt-2 text-sm font-semibold text-accent-blue">+ {cardioPhrase(d.cardio)}</p> : null}
      </>
    );
  };

  // Le fil montre les séances du dernier mois, huit au plus ; « Voir tout » ouvre le reste.
  const monthAgo = Date.now() - 31 * 86400000;
  const recentPosts = model.posts.filter((p) => Date.parse(p.date) >= monthAgo);
  const entries = periodEntries(model, 'week');
  const top3 = rank(entries).slice(0, 3) as (Ranked & { id: string })[];
  const challenge = me.stats ? myChallenge(entries, me.name) : null;

  // Onglet Moi : mon profil, comme celui d'un ami, avec la roue des réglages en haut à droite.
  const mine = me.stats;
  const myName = me.pseudo ?? me.name;
  const myPosts = model.posts.filter((p) => p.userId === me.id).slice(0, 5);
  const profile = (
    <div className="px-4 pt-screen pb-28 max-w-lg mx-auto">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-3xl font-bold text-foreground">Moi</h1>
        <button type="button" aria-label="Réglages" onClick={() => go({ name: 'account' })} className={`${GREY} w-11 !px-0`}><Settings size={20} /></button>
      </div>
      {notice && <p className={`mt-3 text-center ${small}`}>{notice}</p>}
      <div className={`${card} mt-3 flex flex-col items-center gap-2 p-5`}>
        {myAvatar ? (
          <button type="button" onClick={() => setAvatarOpen(true)} aria-haspopup="dialog" aria-label="Changer mon icône de profil"
            className="relative min-h-[80px] min-w-[80px] rounded-full active:scale-95 transition-transform">
            <ProfileAvatar icon={myAvatar.icon} name={myName} color={myAvatar.color} size={80} />
            <span aria-hidden="true" className="absolute -top-0.5 -right-1 grid h-8 w-8 place-items-center rounded-full border border-border bg-background text-accent-blue shadow-md">
              <Pencil size={15} />
            </span>
          </button>
        ) : <Avatar who={{ ...me, name: myName }} big />}
        {/* Sans pseudo (pas connectée), le titre « Moi » suffit. */}
        {me.pseudo && <h2 className="text-3xl font-bold text-foreground">{me.pseudo}</h2>}
        <button type="button" className={GREY} onClick={() => go({ name: 'friends' })}>{friends.length} amis ›</button>
      </div>
      {avatarOpen && myAvatar && (
        <ProfileIconPopup
          value={myAvatar.icon || null}
          name={myName}
          color={myAvatar.color}
          // Initiale choisie : icône vide enregistrée (et non absente), pour la distinguer d'une icône perdue.
          onChange={(icon) => myAvatar.onChange({ profileIcon: withProfileIcon<{ profileIcon?: string }>({}, icon).profileIcon ?? '' })}
          onColorChange={(c) => myAvatar.onChange({ profileColor: withProfileColor<{ profileColor?: string }>({}, c).profileColor })}
          onClose={() => setAvatarOpen(false)}
        />
      )}
      {mine && <div className={`${card} mt-3 px-4 pb-4 pt-1`}><Stats items={[[String(mine.sessions), 'séances'], [tonnes(mine.tonnage), 'soulevées'], [formatKm(mine.distanceKm), 'parcourus']]} /></div>}
      <div className="mt-6 mb-2 flex items-center justify-between px-1">
        <h2 className="text-lg font-bold text-foreground">Épinglé</h2>
        <button type="button" className="min-h-11 px-2 text-sm font-semibold text-accent-blue" onClick={() => go({ name: 'pins' })}>Modifier</button>
      </div>
      {mine?.pins.length ? <PinList pins={mine.pins} /> : <p className={`px-1 ${small}`}>Rien d’épinglé pour l’instant.</p>}
      <h2 className={h2}>Mes dernières séances</h2>
      {myPosts.length ? (
        <div className={`${card} divide-y divide-border/60`}>
          {myPosts.map((p) => (
            <button key={p.id} type="button" onClick={() => go({ name: 'session', post: postKey(p) })} className="flex min-h-14 w-full items-center justify-between gap-2 px-4 text-left"><b className="text-foreground">{p.data.title}{p.data.deload && <DeloadBadge className="ml-2" />}</b><span className={small}>{postAge(p.date, p.data.at)} ›</span></button>
          ))}
        </div>
      ) : <p className={`px-1 ${small}`}>Tes séances partagées apparaîtront ici.</p>}
    </div>
  );

  const feed = meRoot ? profile : (
    <div className="px-4 pt-screen pb-28 max-w-lg mx-auto">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-3xl font-bold text-foreground">Amis</h1>
        <button type="button" aria-label="Ajouter des amis" onClick={() => { setQuery(''); go({ name: 'add' }); }} className={`${GREY} w-11 !px-0`}><Plus size={20} /></button>
        <button type="button" aria-label="Notifications" onClick={openNews} className={`${GREY} relative w-11 !px-0`}>
          <Bell size={20} />
          {unseen && <span aria-hidden="true" className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-primary" />}
        </button>
        {!withMe && <button type="button" className={GREY} onClick={() => go({ name: 'account' })}>Mon compte</button>}
      </div>
      {requests.length > 0 && (
        <button type="button" className={`${GREY} mt-2 w-full`} onClick={() => go({ name: 'requests' })}>
          Demandes d’ami
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary text-[11px] text-primary-foreground">{requests.length}</span>
        </button>
      )}
      {notice && <p className={`mt-3 text-center ${small}`}>{notice}</p>}

      {banner && <div className="mt-3"><NoteCard n={banner} onClose={() => setClosed(banner.id)} /></div>}

      {challenge && (
        // Le cadre n'est plus un seul bouton : chaque personne du podium ouvre son profil (icône + nom),
        // le titre, la phrase et « Voir qui mène » ouvrent le classement.
        <div className={`${card} mt-3 w-full p-4 text-left`}>
          <button type="button" onClick={() => go({ name: 'week' })} className="block min-h-11 w-full text-left text-lg font-bold text-foreground">Classement de la semaine</button>
          <span className="flex items-end justify-center gap-2">
            {[1, 0, 2].filter((i) => top3[i]).map((i) => {
              const who = person(top3[i].id);
              return (
                <span key={top3[i].id} className="flex w-16 flex-col items-center gap-0.5 text-xs font-bold text-foreground">
                  <button type="button" aria-label={`Profil de ${who.name}${top3[i].place ? `, ${top3[i].place === 1 ? '1er' : `${top3[i].place}e`}` : ''}`} onClick={() => openProfile(who)}
                    className="flex min-h-11 w-full flex-col items-center gap-0.5">
                    <Avatar who={who} small />
                    <span className="max-w-full truncate">{top3[i].name}</span>
                  </button>
                  {/* Sans séance : la personne reste là, sans marche ni chiffre. */}
                  {top3[i].place > 0 && <span aria-hidden="true" className={`grid w-full place-items-center rounded-t-lg bg-secondary text-base ${['h-8', 'h-6', 'h-5'][top3[i].place - 1]} ${MEDALS[top3[i].place - 1]}`}>{top3[i].place}</span>}
                </span>
              );
            })}
          </span>
          {/* Sur une ligne : « de muscu » est retiré ici, le reste du classement le précise. */}
          <button type="button" onClick={() => go({ name: 'week' })} className="mt-3 block w-full text-left">
            <span className="block text-center text-[13px] text-muted-foreground">{challenge.title.replace(' de muscu', '')} {challenge.detail}</span>
            <span className="mt-3 flex min-h-11 items-center justify-center rounded-2xl bg-primary font-bold text-primary-foreground">Voir qui mène ›</span>
          </button>
        </div>
      )}

      {model.posts.length === 0 && <p className={`mt-6 text-center ${small}`}>Aucune séance pour l’instant. Ajoute des amis avec le bouton « + ».</p>}
      {(allPosts ? model.posts : recentPosts.slice(0, FEED_MAX)).map((post) => {
        const who = person(post.userId);
        const open = () => go({ name: 'session', post: postKey(post) });
        return (
          <div key={postKey(post)} className={`${card} mt-3 p-4 ${who.relation === 'me' ? '!border-accent-blue/60 !bg-accent-blue/10' : ''}`}>
            <div className="-mx-4 -mt-2"><Row who={who} title={who.relation === 'me' ? <span className="text-accent-blue">Ta séance</span> : undefined} sub={postAge(post.date, post.data.at)} onAvatar={() => openProfile(who)} onOpen={open} /></div>
            <button type="button" onClick={open} className="w-full text-left">
              <b className="block text-lg text-foreground">{post.data.title}{post.data.deload && <DeloadBadge className="ml-2" />}</b>
              {post.data.caption && <span className="text-foreground">« {post.data.caption} »</span>}
              <PostStats post={post} />
              {post.data.record && <span className="mt-3 block text-sm font-semibold text-success">★ Record : {post.data.record}</span>}
            </button>
            {like(post, `c-${postKey(post)}`)}
            {comments(post, 2)}
            <CommentForm id={`c-${postKey(post)}`} onSend={sendComment(post)} />
          </div>
        );
      })}
      {!allPosts && model.posts.length > Math.min(FEED_MAX, recentPosts.length) && (
        <button type="button" className={`${GREY} mt-3 w-full`} onClick={() => setAllPosts(true)}>Voir tout ({model.posts.length} séances)</button>
      )}
    </div>
  );

  const requestCard = (p: Person) => (
    <div key={p.id} className={card}>
      <Row who={p} sub="veut devenir ton ami" onOpen={() => go({ name: 'profile', who: p.id })}>
        <button type="button" aria-label={`Refuser ${p.name}`} className={`${RED} w-11 !px-0`} onClick={() => run(actions.remove(p.id))}><X size={18} /></button>
        <Relation who={p} />
      </Row>
    </div>
  );
  // Recherche par pseudo, au fil de la frappe. Aucune liste de tout le monde : la base ne l'envoie plus.
  const directory = () => (
    <>
      <input aria-label="Rechercher" type="search" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={60} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un pseudo" className="min-h-11 w-full rounded-2xl bg-foreground/10 px-4 text-base text-foreground" />
      {query.trim() && (searched.error && searched.q === query.trim()
        ? <p role="alert" className={`mt-3 text-center ${small}`}>{searched.error === 'tooMany' ? 'Trop de recherches. Réessaie dans une heure.' : 'La recherche ne répond pas. Vérifie ta connexion et réessaie.'}</p>
        : searched.ids.length > 0
          ? <div className={`${card} mt-2 divide-y divide-border/60`}>{searched.ids.map(person).map((p) => <Row key={p.id} who={p} sub={`${p.friendCount} ami${p.friendCount > 1 ? 's' : ''}`} onOpen={() => go({ name: 'profile', who: p.id })}><Relation who={p} /></Row>)}</div>
          : <p role="status" className={`mt-3 text-center ${small}`}>{searched.q !== query.trim() ? 'Recherche…' : 'Personne avec ce pseudo.'}</p>)}
      {me.pseudo && (
        <div className={`${card} mt-4 flex items-center gap-3 px-4 py-3`}>
          <p className="min-w-0 flex-1"><span className={`block ${small}`}>Ton pseudo, à donner à tes amis</span><b className="block break-words text-foreground">{me.pseudo}</b></p>
          <button type="button" className={`${GREY} shrink-0`} onClick={() => { void copyPseudo(me.pseudo!); }}>{copied ? 'Copié ✓' : 'Copier'}</button>
        </div>
      )}
    </>
  );

  const screen = (view: View): ReactNode => {
    switch (view.name) {
      case 'session': {
        const post = model.posts.find((p) => postKey(p) === view.post);
        if (!post) return <p className={small}>Cette séance n’est plus disponible.</p>;
        const who = person(post.userId);
        const d = post.data;
        return (
          <>
            <div className="-mx-4"><Row who={who} sub={postAge(post.date, post.data.at)} onAvatar={() => openProfile(who)} /></div>
            <h1 className="mt-2 text-3xl font-bold text-foreground">{d.title}{d.deload && <DeloadBadge className="ml-2" />}</h1>
            {d.caption && <p className="mt-1 text-foreground">« {d.caption} »</p>}
            <PostStats post={post} />
            <SessionBody muscles={d.muscles} female={d.female} />
            {d.compare && (
              <p className={`${card} mt-3 whitespace-nowrap px-3 py-3 text-[13px] font-semibold text-foreground`}>
                <span className={d.compare.verdict === 'better' ? 'text-success' : d.compare.verdict === 'below' ? 'text-destructive' : 'text-muted-foreground'}>{VERDICT[d.compare.verdict]}</span>
                {' · Volume '}<span className={d.compare.volume > 0 ? 'text-success' : d.compare.volume < 0 ? 'text-destructive' : 'text-muted-foreground'}>{signed(d.compare.volume)}</span>
                {' · 1RM moy. '}<span className={d.compare.rm > 0 ? 'text-success' : d.compare.rm < 0 ? 'text-destructive' : 'text-muted-foreground'}>{signed(d.compare.rm)}</span>
              </p>
            )}
            {like(post, `d-${postKey(post)}`)}
            {comments(post)}
            <CommentForm id={`d-${postKey(post)}`} onSend={sendComment(post)} />
            {d.blocks?.map((block, n) => (
              <div key={n} className={`${card} mt-2 p-4`}>
                {block.superset ? <Superset items={block.items} /> : block.items.map((ex) => <Exercise key={ex.name} ex={ex} />)}
              </div>
            ))}
            {!!d.cardio?.length && (
              <div className={`${card} mt-2 p-4`}>
                <SessionCardioLines list={d.cardio.map((c, i) => ({ ...c, id: String(i) }))} />
              </div>
            )}
            {!!d.skipped && <p className={`mt-3 text-center ${small}`}>{d.skipped > 1 ? `${d.skipped} exercices non faits` : '1 exercice non fait'}</p>}
          </>
        );
      }
      case 'profile': {
        const who = person(view.who);
        const friend = who.relation === 'friend';
        const stats = who.stats;
        const common = friend ? duel(me.stats?.lifts, stats?.lifts).length : 0;
        const missing = friend && onSpecify ? toSpecify(unsorted, me.stats?.lifts, stats?.lifts).length : 0;
        const link = (name: 'program' | 'duel', Icon: typeof Bell, title: string, sub: string) => (
          <button type="button" onClick={() => go({ name, who: who.id })} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left">
            <Icon size={20} className="shrink-0 text-accent-blue" aria-hidden="true" />
            <span className="min-w-0 flex-1"><b className="block text-foreground">{title}</b><span className={small}>{sub}</span></span>
            <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        );
        return (
          <>
            <div className={`${card} flex flex-col items-center gap-2 p-5`}>
              <Avatar who={who} big />
              {/* La cloche à côté du nom ; la marge à gauche garde le nom au milieu. */}
              <div className={`flex max-w-full items-center gap-2 ${friend && bells ? 'pl-[52px]' : ''}`}>
                <h1 className="min-w-0 break-words text-3xl font-bold text-foreground">{who.name}</h1>
                {friend && bells && (
                  <button type="button" role="switch" aria-checked={alerts.includes(who.id)} aria-label={`Notifications des séances de ${who.name}`} onClick={() => toggleBell(who.id)}
                    className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-transform active:scale-90 ${alerts.includes(who.id) ? 'bg-foreground text-background' : 'bg-foreground/10 text-foreground'}`}>
                    {alerts.includes(who.id) ? <BellRing size={20} fill="currentColor" /> : <Bell size={20} />}
                  </button>
                )}
              </div>
              {friend && stats && (() => {
                // Objectif du mois, comme dans son Calendrier : barre fine sous le nom.
                const goal = monthProgress(stats);
                if (!goal) return null;
                return (
                  <div className="w-full" role="group" aria-label={`Objectif du mois : ${goal.percent} %, ${goal.done} séances sur ${goal.goal}`}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="text-muted-foreground">Objectif du mois</span>
                      <b className="tabular-nums text-success">{goal.percent} % · {goal.done}/{goal.goal}</b>
                    </div>
                    <div className="flex gap-0.5" aria-hidden="true">
                      {Array.from({ length: goal.goal }, (_, i) => (
                        <span key={i} className={`h-2 flex-1 rounded-sm ${i < goal.done ? 'bg-success' : 'bg-progress-track'}`} />
                      ))}
                    </div>
                  </div>
                );
              })()}
              {friend
                ? <button type="button" className={GREY} onClick={() => go({ name: 'friendsOf', who: who.id })}>{who.friendCount} amis ›</button>
                : <p className={small}>{who.friendCount} amis</p>}
            </div>
            {!friend && <><div className="mt-3 flex justify-center"><Relation who={who} /></div><p className={`mt-3 text-center ${small}`}>Ses séances apparaîtront quand vous serez amis.</p></>}
            {friend && (
              <>
                {stats && <div className={`${card} mt-3 px-4 pb-4 pt-1`}><Stats items={[[String(stats.sessions), 'séances'], [tonnes(stats.tonnage), 'soulevées'], [formatKm(stats.distanceKm), 'parcourus']]} /></div>}
                <button type="button" className={`${PINK} mt-3 w-full`} onClick={() => motivate(who)}>Motiver</button>
                {stats && (stats.program || common > 0 || missing > 0) && (
                  <div className={`${card} mt-3 divide-y divide-border/60`}>
                    {stats.program && link('program', Dumbbell, 'Son programme', `${stats.program.name} · semaine ${stats.program.week} · ${stats.program.sessions.length} séance${stats.program.sessions.length > 1 ? 's' : ''}`)}
                    {(common > 0 || missing > 0) && link('duel', Trophy, 'Qui est le plus fort ?', common ? `${common} exercice${common > 1 ? 's' : ''} en commun` : `${missing} exercice${missing > 1 ? 's' : ''} à préciser`)}
                  </div>
                )}
                {!!stats?.records?.length && (
                  <>
                    <h2 className={h2}>Derniers records</h2>
                    <Records records={stats.records} cheered={(r) => hasCheered(`${who.id}/${r.id}`)} onCheer={actions.cheer && ((r) => cheer(who, r))} />
                  </>
                )}
                {stats?.muscles && (
                  <>
                    <h2 className={h2}>Muscles travaillés <span className={`font-normal ${small}`}>30 derniers jours</span></h2>
                    <MonthBody muscles={stats.muscles} female={stats.female} />
                  </>
                )}
                {!!stats?.pins.length && (
                  <>
                    <h2 className={h2}>Épinglé</h2>
                    <PinList pins={stats.pins} />
                  </>
                )}
                <h2 className={h2}>Séances</h2>
                <div className={`${card} divide-y divide-border/60`}>
                  {model.posts.filter((p) => p.userId === who.id).slice(0, 5).map((p) => (
                    <button key={p.id} type="button" onClick={() => go({ name: 'session', post: postKey(p) })} className="flex min-h-14 w-full items-center justify-between gap-2 px-4 text-left"><b className="text-foreground">{p.data.title}{p.data.deload && <DeloadBadge className="ml-2" />}</b><span className={small}>{postAge(p.date, p.data.at)} ›</span></button>
                  ))}
                </div>
                <button type="button" className="mx-auto mt-4 flex min-h-11 items-center gap-2 font-semibold text-destructive"
                  onClick={async () => { if (await run(actions.remove(who.id))) back(); }}>
                  <UserMinus size={20} />Retirer de mes amis
                </button>
              </>
            )}
          </>
        );
      }
      case 'program': {
        const who = person(view.who);
        const p = who.stats?.program;
        if (!p) return <p className={small}>{who.name} n’a plus de programme en cours.</p>;
        const talk = (model.programNotes ?? []).filter((n) => n.to === who.id && n.from === model.me);
        return (
          <>
            <h1 className="text-3xl font-bold text-foreground">{p.name}</h1>
            <p className={`mb-4 ${small}`}>Programme de {who.name} · semaine {p.week} · {p.sessions.length} séance{p.sessions.length > 1 ? 's' : ''}</p>
            <ProgramSessions program={p} />
            {actions.askProgram && (
              <>
                <button type="button" className={`${PINK} mt-4 w-full`} onClick={() => { setMessage(''); setWriting({ who, program: true }); }}>Question ou conseil</button>
                <p className={`mt-2 text-center ${small}`}>Visible seulement par {who.name} et toi</p>
              </>
            )}
            <ProgramTalk notes={talk} nameOf={(id) => (id === model.me ? 'Toi' : person(id).name)} />
          </>
        );
      }
      case 'duel': {
        const who = person(view.who);
        return (
          <>
            <h1 className="text-3xl font-bold text-foreground">Qui est le plus fort ?</h1>
            <Duel female={me.stats?.female} mine={me.stats?.lifts} theirs={who.stats?.lifts} name={who.name} me={<Avatar who={me} />} them={<Avatar who={who} />} compare={actions.compare && (() => actions.compare!(who.id))}
              specify={toSpecify(unsorted, me.stats?.lifts, who.stats?.lifts)} onSpecify={onSpecify} />
          </>
        );
      }
      case 'friendsOf': {
        const list = (theirs[view.who] ?? []).map(person);
        return (
          <>
            <h1 className="mb-3 text-3xl font-bold text-foreground">Amis de {person(view.who).name}</h1>
            <div className={`${card} divide-y divide-border/60`}>
              {list.map((p) => (
                <Row key={p.id} who={p} onOpen={() => openProfile(p)}><Relation who={p} /></Row>
              ))}
            </div>
          </>
        );
      }
      case 'requests':
        return (
          <>
            <h1 className="mb-3 text-3xl font-bold text-foreground">Demandes d’ami</h1>
            {requests.length === 0 && <p className={small}>Aucune demande en attente.</p>}
            {requests.map(requestCard)}
          </>
        );
      case 'add':
        return (
          <>
            <h1 className="mb-3 text-3xl font-bold text-foreground">Ajouter des amis</h1>
            {requests.length > 0 && <div className="mb-4 space-y-2">{requests.map(requestCard)}</div>}
            {directory()}
          </>
        );
      case 'friends': {
        return (
          <>
            <h1 className="mb-3 text-3xl font-bold text-foreground">Mes amis</h1>
            {friends.length === 0 && <p className={small}>Pas encore d’ami : ajoute quelqu’un ci-dessous.</p>}
            <div className={`${card} divide-y divide-border/60`}>
              {friends.map((p) => {
                const days = daysSinceLast(p);
                return (
                  <Row key={p.id} who={p} sub={days === null ? 'Aucune séance' : `Dernière activité : ${lastActivityLabel(days)}`} onOpen={() => go({ name: 'profile', who: p.id })}>
                    {(days === null || needsMotivation(days)) && <Motivate who={p} />}
                  </Row>
                );
              })}
            </div>
            <h2 className={h2}>Tous les utilisateurs</h2>
            {directory()}
          </>
        );
      }
      case 'week': {
        const past = ago > 0;
        const [from, to] = periodRange(period);
        const day = (iso: string, withMonth = true) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', withMonth ? { day: 'numeric', month: 'short' } : { day: 'numeric' });
        const monthName = new Date(`${from}T12:00:00`).toLocaleDateString('fr-FR', ago > 11 ? { month: 'long', year: 'numeric' } : { month: 'long' });
        const rangeLabel = unit === 'week'
          ? `${ago === 0 ? 'Cette semaine' : ago === 1 ? 'Semaine dernière' : 'Semaine'} · ${day(from, false)} au ${day(to)}`
          : `${ago === 0 ? 'Ce mois' : ago === 1 ? 'Mois dernier' : 'Mois'} · ${monthName}`;
        const list = periodEntries(model, period);
        const ranked = rank(list) as (Ranked & { id: string })[];
        const group = groupTotals(ranked);
        const whole: Ranked = {
          name: 'Le groupe', place: 0, muscuGoal: 0, cardioGoal: 0, muscu: 0, cardio: 0, reached: group.missing === 0, total: group.done, goal: group.goal,
          done: ranked.flatMap((r) => r.done.slice(0, r.goal - r.missingMuscu - r.missingCardio)).sort().reverse(),
          missingMuscu: ranked.reduce((n, r) => n + r.missingMuscu, 0), missingCardio: ranked.reduce((n, r) => n + r.missingCardio, 0),
        };
        const mine = myChallenge(list, me.name, unit);
        const left = (() => {
          const now = new Date();
          return unit === 'month' ? new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() : (7 - now.getDay()) % 7;
        })();
        const named = (name: string) => ranked.find((r) => r.name === name)!;
        return (
          <>
            <h1 className="text-3xl font-bold text-foreground">Classement</h1>
            <div className="mt-3 flex gap-2">
              {([['week', 'Semaine'], ['month', 'Mois']] as const).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={unit === key} onClick={() => { setUnit(key); setAgo(0); }}
                  className={`${pill} ${unit === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>{label}</button>
              ))}
            </div>
            {/* Une seule ligne pour la période : flèches, dates, jours restants. Pas de cadre. */}
            <div className="mt-2 flex items-center justify-between">
              <button type="button" aria-label="Période précédente" disabled={ago >= oldest} onClick={() => setAgo(ago + 1)} className="grid h-11 w-11 place-items-center text-accent-blue disabled:text-muted-foreground/30"><ChevronLeft size={22} /></button>
              <span className="text-center">
                <span className="block text-[15px] font-semibold text-foreground">{rangeLabel}</span>
                {!past && <span className={`block ${small}`}>{left} j restants{unit === 'month' ? ' dans ce mois' : ''}</span>}
              </span>
              <button type="button" aria-label="Période suivante" disabled={ago === 0} onClick={() => setAgo(ago - 1)} className="grid h-11 w-11 place-items-center text-accent-blue disabled:text-muted-foreground/30"><ChevronRight size={22} /></button>
            </div>
            <div className="mt-4">
              {past ? (
                <p className="text-2xl font-bold text-foreground">{winners(ranked, me.id)}</p>
              ) : (
                <><p className="text-2xl font-bold leading-tight text-foreground">{mine.title}</p>
                  <p className="text-foreground">{mine.detail}</p></>
              )}
            </div>
            {/* Une ligne par personne, séparées d'un simple trait : rang, nom, score, jauge. */}
            <ol className="mt-4 divide-y divide-border/50 border-y border-border/50">
              {ranked.map((r) => (
                <li key={r.id} className={`flex items-center gap-3 py-3 ${r.id === me.id ? 'font-semibold' : ''}`}>
                  {/* Personne n'a de rang : pas de colonne vide à gauche. */}
                  {ranked.some((x) => x.place) && <Medal place={r.place} />}
                  {/* Rang (médaille), puis la personne : icône + nom + jauge forment un seul bouton vers son profil. */}
                  <button type="button" aria-label={`Profil de ${person(r.id).name}`} onClick={() => openProfile(person(r.id))} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
                    <Avatar who={person(r.id)} small />
                    <span className="block min-w-0 flex-1">
                      <span className="flex justify-between gap-2"><span className="truncate text-foreground">{r.name}</span><span className={`shrink-0 ${small}`}>{r.reached && '✓ '}{r.total}/{r.goal}</span></span>
                      <Gauge r={r} />
                    </span>
                  </button>
                  {!past && !r.reached && r.id !== me.id && <Motivate who={person(r.id)} />}
                </li>
              ))}
            </ol>
            <h2 className={h2}>Objectif de groupe</h2>
            <p className="flex justify-between text-foreground"><span><b className="text-2xl">{group.done}</b> <span className={small}>sur {group.goal} séances</span></span><span className={small}>{group.missing ? `il en manque ${group.missing}` : 'réussi'}</span></p>
            <Gauge r={whole} big />
            {group.lagging.length > 0 && (
              <>
                <h2 className={h2}>{past ? 'Qui a fait perdre le groupe' : 'Qui fait perdre le groupe'}</h2>
                <ul className="divide-y divide-border/50 border-y border-border/50">
                  {group.lagging.map((l) => (
                    <li key={named(l.name).id} className="flex min-h-12 items-center justify-between gap-3 py-1 text-foreground">
                      <span>{(() => {
                        const n = `${l.missing} séance${l.missing > 1 ? 's' : ''}`;
                        if (named(l.name).id === me.id) return past ? <><b>Tu</b> as manqué {n}</> : <>Il <b>te</b> manque {n}</>;
                        return past ? <><b>{l.name}</b> a manqué {n}</> : <>Il manque {n} à <b>{l.name}</b></>;
                      })()}</span>
                      {!past && named(l.name).id !== me.id && <Motivate who={person(named(l.name).id)} />}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        );
      }
      case 'inbox':
        return (
          <>
            <h1 className="mb-3 text-3xl font-bold text-foreground">Notifications</h1>
            {news.length === 0 && <p className={small}>Rien pour l’instant.</p>}
            <div className="space-y-2">{news.map((n) => <NoteCard key={n.id} n={n} />)}</div>
          </>
        );
      case 'pins': {
        const chosen = pinChoices.flatMap((p, i) => (pins.includes(p[0]) ? [i] : []));
        return (
          <>
            <h1 className="text-center text-2xl font-bold text-foreground">Mes épingles</h1>
            <p className={`text-center ${small}`}>Choisis-en 3 · {chosen.length} sur 3</p>
            <div className={`${card} mt-3 divide-y divide-border/60`}>
              {pinChoices.map(([title, value, record], i) => (
                <button key={title} type="button" aria-pressed={chosen.includes(i)} onClick={() => onPins(togglePin(chosen, i).map((x) => pinChoices[x][0]))} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left">
                  <span className="flex-1"><b className="block text-foreground">{title}</b><span className={record ? 'text-[13px] text-success' : small}>{value}</span></span>
                  <span className={`text-xl font-bold ${chosen.includes(i) ? 'text-success' : 'text-muted-foreground'}`}>{chosen.includes(i) ? '✓' : '+'}</span>
                </button>
              ))}
            </div>
          </>
        );
      }
      case 'notifs':
        return (
          <>
            <h1 className="text-center text-2xl font-bold text-foreground">Notifications</h1>
            <div className={`${card} mt-3 divide-y divide-border/60`}>
              {NOTIF_KINDS.map(([kind, label]) => (
                <div key={kind} className="flex min-h-14 items-center gap-3 px-4 py-1">
                  <b className="flex-1 text-foreground">{label}</b>
                  <button type="button" role="switch" aria-checked={prefs[kind]} aria-label={label}
                    onClick={() => choose(kind, !prefs[kind])} className="flex min-h-11 items-center">
                    <span className={`flex h-8 min-w-[52px] items-center rounded-full p-0.5 ${prefs[kind] ? 'justify-end bg-success' : 'justify-start bg-foreground/15'}`}><span className="h-7 w-7 rounded-full bg-foreground" /></span>
                  </button>
                </div>
              ))}
            </div>
            {push?.state === 'off' && <button type="button" className={`${PINK} mt-4 w-full`} onClick={push.enable}>Autoriser les notifications</button>}
            {push?.state === 'denied' && <p className={`mt-4 px-1 ${small}`}>Bloquées : autorise-les dans les Réglages du téléphone.</p>}
            {push?.state === 'unsupported' && <p className={`mt-4 px-1 ${small}`}>Pour les notifications, ajoute l’app à l’écran d’accueil puis ouvre-la depuis son icône.</p>}
          </>
        );
      case 'account': {
        const line = 'flex min-h-[48px] w-full items-center gap-3 px-3 text-left text-sm text-foreground active:bg-secondary/60';
        // Une icône par ligne, une couleur par groupe : violet (épingles, notifications), rose (profil), bleu (entraînement).
        const TILE = { purple: 'bg-accent-purple/15 text-accent-purple', pink: 'bg-primary/15 text-primary', blue: 'bg-accent-blue/15 text-accent-blue' };
        const tile = (tone: keyof typeof TILE, Icon: typeof Bell) => (
          <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TILE[tone]}`}><Icon size={18} /></span>
        );
        const ICONS: Record<string, [typeof Bell, keyof typeof TILE]> = {
          profile: [User, 'pink'], goals: [Target, 'pink'], mode: [SlidersHorizontal, 'pink'], rpe: [BarChart3, 'pink'],
          force: [Dumbbell, 'blue'], deload: [CalendarDays, 'blue'], machines: [ListFilter, 'blue'],
        };
        const go2 = (name: 'friends' | 'pins' | 'notifs', icon: ReactNode, label: ReactNode) => (
          <button type="button" onClick={() => go({ name })} className={line}>
            {icon}
            <span className="flex-1">{label}</span>
            <ChevronRight size={16} aria-hidden="true" className="text-muted-foreground" />
          </button>
        );
        const pinsRow = go2('pins', withMe ? tile('purple', PinGlyph) : null, 'Mes épingles');
        const notifsRow = go2('notifs', withMe ? tile('purple', Bell) : null, 'Notifications');
        const rows = withMe ? (
          // Comme les réglages d'Instagram : des groupes, chaque ligne ouvre sa page.
          <div className="space-y-5">
            <div className="glass-card divide-y divide-border overflow-hidden">{pinsRow}{notifsRow}</div>
            {advancedSections?.map(([group, items]) => (
              <div key={group}>
                <h3 className="mb-2 px-1 text-sm font-bold text-foreground">{group}</h3>
                <div className="glass-card divide-y divide-border overflow-hidden">
                  {items.map(([key, label]) => (
                    <button key={key} type="button" onClick={() => onAdvanced?.(key)} className={line}>
                      {ICONS[key] && tile(ICONS[key][1], ICONS[key][0])}
                      <span className="flex-1">{label}</span>
                      <ChevronRight size={16} aria-hidden="true" className="text-muted-foreground" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="glass-card divide-y divide-border overflow-hidden">
            <button type="button" onClick={() => go({ name: 'friends' })} className={`${line} py-3`}>
              <span className="flex-1">
                <b className="block text-lg">Mes amis · {friends.length}</b>
                <span className="mt-1 flex -space-x-2">{friends.slice(0, 6).map((p) => <Avatar key={p.id} who={p} />)}</span>
              </span>
              <ChevronRight size={16} aria-hidden="true" className="text-muted-foreground" />
            </button>
            {pinsRow}
            {notifsRow}
          </div>
        );
        return (
          <>
            {!accountSub && <h1 className={`mb-3 font-bold text-foreground ${withMe ? 'text-center text-2xl' : 'text-3xl'}`}>{withMe ? 'Réglages' : 'Mon compte'}</h1>}
            {/* Avant que le compte soit prêt, les lignes ont déjà le style et la place qu'elles auront après (même cadre « .onb »),
                sinon tout se redessine une seconde plus tard avec d'autres couleurs et un léger décalage. */}
            {!accountReady && !accountSub && (withMe ? <div className="onb mt-3"><div className="pt-2">{rows}</div></div> : rows)}
            {account?.(accountReady ? rows : null)}
          </>
        );
      }
    }
  };

  return (
    <MyAvatarContext.Provider value={myAvatar ? { icon: myAvatar.icon, color: myAvatar.color } : null}>
      {feed}
      {failed && <p role="alert" className="fixed inset-x-4 bottom-24 z-[60] rounded-2xl bg-destructive p-3 text-center text-sm font-semibold text-destructive-foreground">Ça n’a pas marché. Réessaie.</p>}
      {stack.map((v, i) => (
        <SwipeBackScreen key={`${i}-${v.name}`} fixed onClose={() => back(true)} under={v.name === 'account' && accountSub ? accountSub : undefined}
          className={`fixed inset-0 z-40 overflow-y-auto bg-background px-4 pt-screen pb-24 ${leavingTop && i === stack.length - 1 ? 'animate-page-out' : 'animate-page-in'} motion-reduce:animate-none`}>
          <div className="max-w-lg mx-auto" onClickCapture={v.name === 'account' ? (e) => { if (!accountBack?.current) rememberScreen('compte:main', e.currentTarget.parentElement!); } : undefined}>
            <button type="button" aria-label="Retour" onClick={leave} className="touch-target -ml-2 mb-1 p-2 text-muted-foreground"><ChevronLeft size={22} /></button>
            {screen(v)}
          </div>
        </SwipeBackScreen>
      ))}
      {likersOf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6 animate-fade-in" onClick={() => setLikersOf(undefined)}>
          <div role="dialog" aria-modal="true" aria-label="Qui a aimé" className="popup-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="popup-title">Qui a aimé</h3>
            <div className="max-h-[50dvh] overflow-y-auto">
              {likersOf.map((u) => <Row key={u} who={person(u)} onOpen={() => { setLikersOf(undefined); openProfile(person(u)); }} />)}
            </div>
            <div className="popup-actions"><button type="button" className="popup-quiet" onClick={() => setLikersOf(undefined)}>Fermer</button></div>
          </div>
        </div>
      )}
      {writing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6 animate-fade-in" onClick={() => setWriting(null)}>
          <div role="dialog" aria-modal="true" aria-label={writingTitle!} className="popup-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="popup-title">{writingTitle}</h3>
            {writing.reply && <p className="popup-text">Une seule réponse, envoyée en notification</p>}
            {writing.program && <p className="popup-text">Vous seuls le verrez, avec une réponse possible</p>}
            <textarea aria-label="Ton message" rows={3} value={message} maxLength={300} onChange={(e) => setMessage(e.target.value)} placeholder="Écris ton message" className="mt-3 w-full rounded-2xl bg-foreground/10 p-3 text-base text-foreground" />
            <div className="popup-actions">
              <button type="button" className="popup-main bg-primary text-primary-foreground disabled:opacity-40" disabled={!message.trim()} onClick={send}>Envoyer</button>
              <button type="button" className="popup-quiet" onClick={() => setWriting(null)}>Annuler</button>
            </div>
          </div>
        </div>
      )}
      <UndoToast open={!!undoing} message="Commentaire supprimé" onUndo={cancelDelete} />
    </MyAvatarContext.Provider>
  );
};

export default FriendsScreens;
