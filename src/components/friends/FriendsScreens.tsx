// Écrans de l'onglet Amis (version « Muscu DEV »). La source des données est donnée en propriété :
// les vrais comptes (FriendsLive) ou les personnes inventées (demoModel).
import { SupersetTitle } from '../SupersetRecap';
import DeloadBadge from '@/components/DeloadBadge';
import SessionCardioLines from '@/components/SessionCardioLines';
import { clearTarget, onTarget, peekTarget } from '@/lib/notifOpen';
import { formatKm } from '@/lib/cardio';
import { flushSync } from 'react-dom';
import { MutableRefObject, ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Weight, Bell, BellRing, ClipboardList, Copy, Ellipsis, Megaphone, Send, Share, Star, Trophy, UserPlus, Pin as PinGlyph, User, Target, SlidersHorizontal, BarChart3, Dumbbell, ListFilter, CalendarDays, ChevronLeft, ChevronRight, Heart, MessageCircle, Pencil, Plus, Settings, Trash2, UserMinus, X } from 'lucide-react';
import ExerciseHistory from '@/components/ExerciseHistory';
import SwipeBackScreen from '@/components/SwipeBackScreen';
import { MyLevelBig, MyLevels, ShareLevel } from './MyLevels';
import { inMyLevels, myLevels, type MyLevel } from '@/lib/strengthStandards';
import SessionDetailView from '@/components/SessionDetailView';
import CardioDetailView from '@/components/CardioDetailView';
import MyPseudo from './MyPseudo';
import UndoToast from '@/components/UndoToast';
import SessionBody from '@/components/SessionBody';
import ProfileAvatar from '@/components/ProfileAvatar';
import ProfileIconPopup from '@/components/ProfileIconPopup';
import { Duel, FriendSessions, MonthBody, PinTiles, ProgramSessions, ProgramTalk, Records } from './FriendProfileParts';
import {
  Accept, BTN_GREY, BTN_PINK, Bubble, CARD, MonthRace, Nudge, PostFacts, ReplyForm, SQUARE, SessionPanel, TILE, Tip, Together, WeekBoard, placeColor, type BoardRow,
} from './FriendCards';
import { byDay, groupLikes, mergePosts, nameList, shortLine, type GroupedNote } from '@/lib/social/board';
import { myPosts } from '@/lib/social/publish';
import { shareInvite } from '@/lib/invite';
import { lastRecords } from '@/lib/social/publish';
import { duel, toSpecify } from '@/lib/social/profile';
import { withProfileColor, withProfileIcon } from '@/lib/profileIcons';
import type { AppData, CardioSession, SessionLog } from '@/lib/types';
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
  | { name: 'account' } | { name: 'notifs' } | { name: 'level'; exercise: string; equipment: string } | { name: 'exercise'; exercise: string }
  | { name: 'mine'; post: string } | { name: 'pseudo' };

const card = 'rounded-3xl bg-card border border-border/60';
const pill = 'min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform';
const PINK = `${pill} bg-primary text-primary-foreground`;
const GREY = `${pill} bg-foreground/10 text-foreground`;
const GREEN = `${pill} bg-success/15 text-success`;
const HISTORY_PAGE = 30;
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

const Avatar = ({ who, big, small: mini, size = big ? 80 : mini ? 32 : 44, ring }: { who: Person; big?: boolean; small?: boolean; size?: number; /** Couleur de l'anneau (podium). */ ring?: string }) => {
  const mine = useContext(MyAvatarContext);
  const inner = ring ? size - 5 : size;
  const shown = mine && who.relation === 'me' ? { icon: mine.icon, color: mine.color } : who.icon ? { icon: who.icon, color: who.iconColor } : null;
  const face = shown
    ? <span className="shrink-0"><ProfileAvatar icon={shown.icon} name={who.name} color={shown.color} size={inner} className="align-top" /></span>
    : (
      <span aria-hidden="true" style={{ width: inner, height: inner, fontSize: inner * 0.38 }} className={`shrink-0 rounded-full grid place-items-center font-bold ${colorOf(who.id)}`}>
        {who.name[0]?.toUpperCase()}
      </span>
    );
  // L'anneau cache la ligne de progression qui passe derrière une pastille transparente.
  return ring || size === 36 || size === 42
    ? <span className="grid shrink-0 place-items-center rounded-full bg-[#17171d]" style={{ width: size, height: size, boxShadow: ring ? `inset 0 0 0 2.5px ${ring}` : undefined }}>{face}</span>
    : face;
};
const avatar = (p: Person, size: number, ring?: string) => <Avatar who={p} size={size} ring={ring} />;

// Titre d'une période passée : tous les premiers ex æquo sont nommés.
function winners(ranked: (Ranked & { id: string })[], me: string) {
  const first = ranked.filter((r) => r.place === 1);
  if (!first.length) return 'Personne n’a gagné';
  const others = first.filter((r) => r.id !== me).map((r) => r.name);
  const names = others.length > 1 ? `${others.slice(0, -1).join(', ')} et ${others[others.length - 1]}` : others[0];
  if (others.length < first.length) return names ? `Tu as gagné avec ${names}` : 'Tu as gagné';
  return `${names} ${others.length > 1 ? 'ont' : 'a'} gagné`;
}

// La phrase du défi, sans point final : « Encore 1 séance pour passer devant Alice ».
const challengeLine = ({ title, detail }: { title: string; detail: string }) =>
  `${title.replace(' de muscu', '')}${detail ? `${title.startsWith('Encore') ? '' : '.'} ${detail.replace(/\.$/, '')}` : ''}`;

// Composant à part : son texte ne doit pas se perdre quand le reste de l'écran se redessine.
const CommentForm = ({ id, unfold, onSend }: { id: string; /** S'ouvre sous la séance du fil, au lieu d'être déjà là. */ unfold?: boolean; onSend: (text: string) => Promise<boolean> }) => {
  const [draft, setDraft] = useState('');
  const form = useRef<HTMLFormElement>(null);
  // Clavier ouvert : le champ glisse juste au-dessus (l'iPhone le laisse sinon à moitié caché), en un seul mouvement une fois le clavier en place.
  useEffect(() => {
    const vv = window.visualViewport;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let wait: ReturnType<typeof setTimeout>;
    const settle = (e?: Event) => {
      if (!form.current?.contains(document.activeElement)) return;
      clearTimeout(wait);
      wait = setTimeout(() => form.current?.scrollIntoView({ block: 'end', behavior: calm ? 'auto' : 'smooth' }), e?.type === 'focusin' ? 350 : 90);
    };
    const box = form.current;
    box?.addEventListener('focusin', settle); // clavier déjà ouvert : aucun changement de taille ne le dirait
    vv?.addEventListener('resize', settle);
    return () => { clearTimeout(wait); box?.removeEventListener('focusin', settle); vv?.removeEventListener('resize', settle); };
  }, []);
  return (
    <form ref={form} className={`mt-2 flex gap-2 scroll-mb-2 ${unfold ? 'motion-safe:animate-field-in' : ''}`} onSubmit={async (e) => {
      e.preventDefault();
      if (draft.trim() && await onSend(draft.trim())) setDraft('');
    }}>
      <input id={id} aria-label="Commentaire" value={draft} maxLength={500} onChange={(e) => setDraft(e.target.value)} placeholder="Ajouter un commentaire" className={`min-h-12 min-w-0 flex-1 rounded-2xl px-4 text-base text-foreground placeholder:text-muted-foreground ${TILE}`} />
      {draft.trim() && <button type="submit" className={BTN_PINK}>Envoyer</button>}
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

/** Modifier ou supprimer une séance ouverte depuis mon profil, comme dans le Calendrier. */
export interface SessionEdits {
  onUpdateSession?: (s: SessionLog) => void;
  onDeleteSession?: (id: string) => void;
  onUpdateCardioSession?: (s: CardioSession) => void;
  onDeleteCardioSession?: (id: string) => void;
  /** « Ajouter une autre séance ce jour » : ouvre ce jour dans le Calendrier. */
  onAddOnDay?: (date: string) => void;
}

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
  /** Mon poids actuel, jamais envoyé : il sert à calculer les kilos restants au poids du corps. */
  bodyweight?: number | null;
  /** Ma meilleure série par rapport à ma charge affichée, jamais envoyée. */
  boost?: Record<string, number>;
  onSpecify?: () => void;
  /** Onglet Moi : mes données, pour « Mes niveaux » et la fiche d'un exercice. Rien n'en part vers mes amis. */
  mine?: { data: AppData; onUpdate: (partial: Partial<AppData>) => void } & SessionEdits;
  advancedSections?: [group: string, rows: [key: string, label: string][]][];
  /** Mes séances prévues sont cachées à mes amis, et le changement du réglage. */
  planned?: { hidden: boolean; onChange: (hidden: boolean) => void };
}

const FriendsScreens = ({ model, actions, pinChoices, pins, onPins, notice, bells, push, account, accountReady, accountBack, accountSub, startOnAccount, onAccountClosed, withMe, meRoot, onAdvanced, advancedSections, myAvatar, onOpenMe, unsorted, bodyweight, boost, onSpecify, planned, mine: own }: FriendsScreensProps) => {
  const ownData = meRoot ? own?.data : undefined;
  const levels = useMemo(() => (ownData ? myLevels(ownData) : []), [ownData]);
  const [sharedLevel, setSharedLevel] = useState<MyLevel | null>(null);
  // Chez moi, les records qui ont un niveau sont déjà dans « Mes niveaux » : il reste les autres (machines, poulies…).
  const otherRecords = useMemo(() => (ownData && levels?.length ? lastRecords(ownData, (session, name) => inMyLevels(levels, session, name)) : undefined), [ownData, levels]);
  const levelOf = (v: { exercise: string; equipment: string }) => levels?.find((l) => l.name === v.exercise && l.equipment === v.equipment);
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
  // Une de mes séances ouverte depuis mon profil : la même page que dans le Calendrier.
  const profileRef = useRef<HTMLDivElement>(null);
  const profileScroll = useRef(0);
  // Mes séances viennent du téléphone, comme dans le Calendrier : celles restées en ligne après une suppression
  // ou un import n'y sont pas, et toutes se modifient. En ligne, on ne lit que les j'aime et les commentaires.
  const [mineCount, setMineCount] = useState(HISTORY_PAGE);
  const canEdit = !!own?.onUpdateSession;
  const ownPosts = useMemo(() => {
    if (!ownData || !canEdit) return undefined;
    const { posts, more } = myPosts(ownData, mineCount);
    return { more, posts: posts.map((p): Post => ({ userId: model.me, id: p.id, date: p.post_date, data: p.data, likedBy: [], comments: [] })) };
  }, [ownData, canEdit, mineCount, model.me]);
  const openMine = (post: Post) => {
    if (!ownPosts) { go({ name: 'session', post: postKey(post) }); return; }
    profileScroll.current = window.scrollY;
    if (profileRef.current) rememberScreen('moi:profil', profileRef.current);
    go({ name: 'mine', post: postKey(post) });
  };
  const mineView = stack.find((v) => v.name === 'mine');
  const mineOpen = !!mineView;
  const wasMine = useRef(false);
  useLayoutEffect(() => {
    // La séance s'ouvre en haut ; en revenant, le profil est là où on l'avait laissé.
    if (wasMine.current !== mineOpen) {
      feedY.current = mineOpen ? 0 : profileScroll.current;
      window.scrollTo(0, feedY.current);
    }
    wasMine.current = mineOpen;
  }, [mineOpen]);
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
  const commitDelete = (u: { post: Post; comment: Comment }) => { void actions.removeComment?.(u.post, u.comment).then(() => syncOlder(u.post)).catch(() => setFailed(true)); };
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
  const [tabs, setTabs] = useState<Record<string, 'Séances' | 'Records' | 'Muscles'>>({});
  const [menu, setMenu] = useState(false);
  const [removing, setRemoving] = useState<Person | null>(null);
  // Séances du fil dont le champ de commentaire est ouvert.
  const [commenting, setCommenting] = useState<string[]>([]);
  // Séances plus anciennes que celles du fil, lues en faisant défiler le profil d'un ami.
  const [older, setOlder] = useState<Record<string, { posts: Post[]; done?: boolean; failed?: boolean }>>({});
  // Mon lien, lu dès l'ouverture de la page : l'iPhone n'ouvre son menu de partage que juste après l'appui.
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [theirs, setTheirs] = useState<Record<string, string[]>>({});

  const view = stack[stack.length - 1];
  // Un écran ouvert par-dessus : la page de dessous ne défile plus (sinon deux barres de défilement).
  // Ma séance prend la place du profil au lieu de le couvrir : elle défile normalement.
  const covered = stack.some((v) => v.name !== 'mine');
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
  const adding = view?.name === 'add';
  const { invite, postsOf } = actions;
  useEffect(() => {
    if (!adding || !invite) return;
    let live = true;
    setCopied(false);
    withTimeout(invite()).then((l) => { if (live) setLink(l); }).catch(() => {});
    return () => { live = false; };
  }, [adding, invite]);
  const visited = [...stack].reverse().find((v): v is Extract<View, { name: 'profile' }> => v.name === 'profile')?.who;
  const isFriend = !!visited && model.people.some((p) => p.id === visited && p.relation === 'friend');
  const loading = useRef(new Set<string>());
  // Reprend quelques séances déjà lues : une séance publiée ou retirée entre deux lectures n'en fait sauter aucune.
  const loadOlder = useCallback(async (who: string, count: number, restart?: boolean) => {
    if (!postsOf || loading.current.has(who)) return;
    loading.current.add(who);
    try {
      const page = await withTimeout(postsOf(who, Math.max(0, count - 3), HISTORY_PAGE));
      setOlder((o) => {
        const now = restart ? undefined : o[who];
        const done = page.length < HISTORY_PAGE;
        // Première page relue en revenant sur le profil : elle rafraîchit, la fin de liste déjà connue reste vraie.
        return { ...o, [who]: count ? { posts: mergePosts(page, now?.posts), done } : { posts: mergePosts(now?.posts, page), done: done || !!now?.done } };
      });
    } catch { setOlder((o) => ({ ...o, [who]: { posts: o[who]?.posts ?? [], done: o[who]?.done, failed: true } })); }
    loading.current.delete(who);
  }, [postsOf]);
  const before = useRef<string>();
  useEffect(() => {
    // Revenir d'un autre profil : la liste et l'onglet sont restés là où on les a laissés.
    const arriving = !before.current;
    before.current = visited;
    setMenu(false);
    if (arriving) setTabs((all) => (all[model.me] ? { [model.me]: all[model.me] } : {}));
    if (visited && isFriend) void loadOlder(visited, 0, arriving);
  }, [visited, isFriend, loadOlder]); // eslint-disable-line react-hooks/exhaustive-deps
  // Onglet Moi : toutes mes séances partagées, comme sur le profil d'un ami.
  useEffect(() => { if (meRoot) void loadOlder(model.me, 0); }, [meRoot, model.me, loadOlder]);
  // Une séance ancienne n'est pas dans la lecture habituelle : on la relit après un j'aime ou un commentaire.
  const syncOlder = async (post: Post) => {
    const at = older[post.userId]?.posts.findIndex((p) => postKey(p) === postKey(post)) ?? -1;
    if (!postsOf || at < 0 || model.posts.some((p) => postKey(p) === postKey(post))) return;
    const page = await withTimeout(postsOf(post.userId, Math.max(0, at - 3), 7)).catch(() => null);
    if (page) setOlder((o) => ({ ...o, [post.userId]: { ...o[post.userId], posts: mergePosts(o[post.userId]?.posts, page) } }));
  };
  const findPost = (key: string) => model.posts.find((p) => postKey(p) === key) ?? Object.values(older).flatMap((o) => o.posts).find((p) => postKey(p) === key);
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
  const grouped = groupLikes(news.filter((n) => n.kind !== 'request'));
  const unseen = requests.length + grouped.filter((n) => n.at > seen || n.id === banner?.id).length;
  // Le point « nouveau » reste le temps de la visite : on garde l'heure d'avant l'ouverture.
  const [seenBefore, setSeenBefore] = useState(seen);
  const openNews = () => { const now = Date.now(); localStorage.setItem('friends-seen', String(now)); setSeenBefore(seen); setSeen(now); go({ name: 'inbox' }); };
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
    void run(actions.like({ ...post, likedBy: before }).then(() => syncOlder(post))).then(() =>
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
    void run(actions.likeComment!(post, { ...c, likedBy: before }).then(() => syncOlder(post))).then(() =>
      setLikeNow((o) => { if (o[key] !== next) return o; const { [key]: _, ...rest } = o; return rest; }));
  };
  const likers = (post: Post) => {
    const names = likedBy(post).map((u) => (u === me.id ? 'moi' : person(u).name));
    if (!names.length) return '';
    return `Aimé par ${names.length > 2 ? `${names[0]} et ${names.length - 1} autres` : names.join(' et ')}`;
  };
  // Fonction et non composant : le bouton reste en place, l'animation ne joue qu'à l'appui.
  const visibleComments = (post: Post) => post.comments.filter((c) => !(undoing && c.userId === undoing.comment.userId && c.at === undoing.comment.at));
  const like = (post: Post, commentField: string, limit?: number) => {
    const on = likedBy(post).includes(me.id);
    const count = post.comments.length;
    const more = limit !== undefined && visibleComments(post).length > limit;
    // L'iPhone n'ouvre le clavier que si le champ existe déjà au moment de l'appui.
    const write = () => {
      flushSync(() => setCommenting((c) => (c.includes(commentField) ? c : [...c, commentField])));
      // Sans saut de page : c'est CommentForm qui fait glisser le champ au-dessus du clavier.
      document.getElementById(commentField)?.focus({ preventScroll: true });
    };
    return (
      <div className="mt-2 pt-1">
        <div className="flex gap-2">
          <button type="button" aria-label="J’aime" aria-pressed={on} onClick={() => toggleLike(post)}
            className={`inline-flex min-h-12 min-w-[84px] items-center justify-center gap-2 rounded-2xl px-4 transition-transform active:scale-95 ${on ? 'bg-primary/15 text-primary' : 'bg-[#26262d] text-foreground'}`}>
            <Heart size={21} strokeWidth={1.9} className={`${on ? 'fill-current' : ''} ${on && popped === postKey(post) ? 'motion-safe:animate-like' : ''}`} />
            {likedBy(post).length > 0 && <span className="font-mono text-[15px] font-semibold tabular-nums">{likedBy(post).length}</span>}
          </button>
          <button type="button" aria-label={count ? `Commenter, ${count} commentaire${count > 1 ? 's' : ''}` : 'Commenter'} onClick={write} className={`${BTN_GREY} flex-1`}>
            <MessageCircle size={20} strokeWidth={1.9} className="-scale-x-100" />Commenter
            {count > 0 && <span className="font-mono tabular-nums text-muted-foreground">{count}</span>}
          </button>
        </div>
        {(likedBy(post).length > 0 || more) && (
          <div className={`-mb-1 flex flex-wrap items-center justify-between gap-x-3 font-medium ${small}`}>
            {likedBy(post).length > 0 && <button type="button" onClick={() => setLikersOf(likedBy(post))} className="flex min-h-11 items-center text-left">{likers(post)}</button>}
            {more && <button type="button" onClick={() => go({ name: 'session', post: postKey(post) })} className="min-h-11 text-left">Voir les {visibleComments(post).length} commentaires</button>}
          </div>
        )}
      </div>
    );
  };

  const comments = (post: Post, limit?: number) => {
    const visible = visibleComments(post);
    const shown = limit ? visible.slice(-limit) : visible;
    return (
      <>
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
                    <div className="min-w-0 rounded-2xl rounded-tl-md bg-[#212129] px-3 py-2">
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
  const sendComment = (post: Post) => (text: string) => run(actions.comment(post, text).then(() => syncOlder(post)));

  const NoteAvatar = ({ who }: { who: Person }) => <button type="button" aria-label={`Profil de ${who.name}`} onClick={() => openProfile(who)} className="grid min-h-11 min-w-11 shrink-0 place-items-center"><Avatar who={who} /></button>;
  const noteTitle = (n: Note) => (n.kind === 'reply' ? 't’a répondu' : n.kind === 'program' ? 't’a écrit sur ton programme' : 'te motive');
  // Fonctions et non composants : le texte en cours de frappe survit aux mises à jour.
  const talkCard = (n: GroupedNote) => {
    const who = person(n.userId);
    const open = (n.kind === 'motivation' || n.kind === 'program') && !n.answered;
    return (
      <div key={n.id} data-note={n.kind} className={`${CARD} flex flex-col gap-2 p-3.5`}>
        <div className="flex items-center gap-3">
          <NoteAvatar who={who} />
          <b className="min-w-0 flex-1 text-base text-foreground">{who.name} {noteTitle(n)}</b>
          {n.at > seenBefore && <span role="img" aria-label="Nouveau" className="h-[9px] w-[9px] shrink-0 rounded-full bg-primary" />}
        </div>
        {n.original && <>
          {n.original.program && <p className={`self-end ${small}`}>Ton message sur son programme</p>}
          <Bubble mine text={n.original.text} at={n.original.at} />
        </>}
        <Bubble text={n.text} at={n.at} />
        {n.answer && <Bubble mine text={n.answer.text} at={n.answer.at} />}
        {n.answered && <p className={`self-end ${small}`}>Réponse envoyée ✓</p>}
        {open && <ReplyForm name={who.name} onSend={(text) => run(actions.motivate(who.id, text, n.id))} />}
      </div>
    );
  };
  const noteCard = (n: GroupedNote) => {
    if (n.kind === 'motivation' || n.kind === 'program' || n.kind === 'reply') return talkCard(n);
    const who = person(n.userId);
    const session = n.post ? findPost(n.post)?.data.title : undefined;
    const names = n.users.map((u) => person(u).name);
    const label = n.kind === 'like' ? <><b>{nameList(names)}</b> {names.length > 1 ? 'ont' : 'a'} aimé ta séance <b>{n.text}</b></>
      : n.kind === 'commentLike' ? <><b>{who.name}</b> a aimé ton commentaire «{'\u00a0'}{n.text}{'\u00a0'}»</>
        : n.kind === 'comment' ? <><b>{who.name}</b> a commenté ta séance <b>{session}</b></>
          : n.kind === 'friend' ? <><b>{who.name}</b> est maintenant ton ami</>
            : <><b>{who.name}</b> te félicite pour ton record</>;
    const Icon = n.kind === 'comment' ? MessageCircle : n.kind === 'friend' ? UserPlus : n.kind === 'bravo' ? Star : Heart;
    const open = n.post ? () => go({ name: 'session', post: n.post! }) : n.kind === 'friend' ? () => openProfile(who) : undefined;
    const record = n.kind === 'bravo' ? /^(.*), (\S.*)$/.exec(n.text) : null;
    return (
      <div key={n.id} data-note={n.kind} className={`${CARD} p-3.5`}>
        <div className="flex items-center gap-3">
          <NoteAvatar who={who} />
          <button type="button" onClick={open} disabled={!open} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
            <span className="min-w-0 flex-1">
              <span className="block break-words text-[15px] leading-snug text-foreground">{label}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{postAge('', n.at)}</span>
            </span>
            <Icon size={20} aria-hidden="true" className={`shrink-0 ${n.kind === 'comment' ? 'text-foreground' : n.kind === 'bravo' ? 'fill-current text-success' : n.kind === 'friend' ? 'text-success' : 'fill-current text-primary'}`} />
          </button>
        </div>
        {n.kind === 'comment' && <div className="mt-2.5 flex flex-col"><Bubble text={n.text} /></div>}
        {n.kind === 'bravo' && (
          <p className={`mt-2.5 flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 ${TILE}`}>
            <span className="min-w-0 break-words text-[15px] font-semibold text-foreground">{record ? record[1] : n.text}</span>
            {record && <span className="shrink-0 font-mono text-base font-semibold tabular-nums text-success">{shortLine(record[2])}</span>}
          </p>
        )}
      </div>
    );
  };

  // Le fil montre les séances du dernier mois, huit au plus ; « Voir tout » ouvre le reste.
  const monthAgo = Date.now() - 31 * 86400000;
  const recentPosts = model.posts.filter((p) => Date.parse(p.date) >= monthAgo);
  const entries = periodEntries(model, 'week');
  const top3 = rank(entries).slice(0, 3) as (Ranked & { id: string })[];
  const challenge = me.stats ? myChallenge(entries, me.name) : null;

  const profileName = (name: string) => <h1 className="max-w-full break-words text-center text-[26px] font-bold leading-tight tracking-tight text-foreground">{name}</h1>;
  // Le profil d'un ami et le mien : la même page. Sur le mien, rien pour me motiver ou me féliciter, et mes épingles se modifient.
  const profileBody = (who: Person) => {
    const stats = who.stats;
    const mine = who.id === me.id;
    const records = (mine && otherRecords) || stats?.records;
    const common = !mine ? duel(me.stats?.lifts, stats?.lifts).length : 0;
    const missing = !mine && onSpecify ? toSpecify(unsorted, me.stats?.lifts, stats?.lifts).length : 0;
    const tool = (Icon: typeof Bell, text: string, label: string, onClick: () => void, pink?: boolean) => (
      <button type="button" aria-label={label} onClick={onClick} className={`flex min-h-[66px] min-w-0 flex-1 flex-col items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl text-[13px] font-semibold transition-transform active:scale-[0.97] ${pink ? 'bg-primary text-primary-foreground' : 'bg-[#26262d] text-foreground'}`}>
        <Icon size={20} aria-hidden="true" className={pink ? '' : 'text-accent-blue'} />{text}
      </button>
    );
    const stat = (value: string, label: string) => (
      <span className="block text-center"><b className="block whitespace-nowrap font-mono text-[17px] font-semibold tabular-nums text-foreground">{value}</b><span className="block text-xs text-muted-foreground">{label}</span></span>
    );
    const goal = stats ? monthProgress(stats) : null;
    const known = model.posts.filter((p) => p.userId === who.id);
    const past = older[who.id];
    const tab = tabs[who.id] ?? 'Séances';
    const keys = new Set(known.map(postKey));
    const count = mine ? friends.length : who.friendCount;
    return (
      <>
        <div className="mt-3 flex items-start justify-around">
          {stats && <>{stat(String(stats.sessions), 'séances')}{stat(tonnes(stats.tonnage), 'soulevées')}{stat(formatKm(stats.distanceKm), 'parcourus')}</>}
          <button type="button" onClick={() => go(mine ? { name: 'friends' } : { name: 'friendsOf', who: who.id })} className="flex min-h-11 min-w-11 items-start justify-center active:opacity-60">{stat(String(count), count > 1 ? 'amis' : 'ami')}</button>
        </div>
        {goal && (
          // Objectif du mois, comme dans son Calendrier.
          <div className="mt-3" role="group" aria-label={`Objectif du mois : ${goal.percent} %, ${goal.done} séances sur ${goal.goal}`}>
            <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
              <span className="text-muted-foreground">Objectif du mois</span>
              <b className="font-mono font-semibold tabular-nums text-success">{goal.done}/{goal.goal} · {goal.percent} %</b>
            </div>
            <div className="flex gap-[3px]" aria-hidden="true">
              {Array.from({ length: goal.goal }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-[3px] ${i < goal.done ? 'bg-success' : 'bg-[#2a2a33]'}`} />)}
            </div>
          </div>
        )}
        <div className="mt-3 flex gap-2">
          {!mine && tool(Megaphone, 'Motiver', `Motiver ${who.name}`, () => motivate(who), true)}
          {stats?.program && tool(ClipboardList, 'Programme', mine ? 'Mon programme' : 'Son programme', () => go({ name: 'program', who: who.id }))}
          {(common > 0 || missing > 0) && tool(Trophy, 'Le plus fort ?', 'Qui est le plus fort ?', () => go({ name: 'duel', who: who.id }))}
          {mine && tool(PinGlyph, 'Épingles', 'Choisir mes épingles', () => go({ name: 'pins' }))}
        </div>
        <div role="tablist" aria-label={mine ? 'Mon profil' : `Profil de ${who.name}`} className="mt-4 flex">
          {(['Séances', 'Records', 'Muscles'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTabs((all) => ({ ...all, [who.id]: t }))} className={`min-h-12 flex-1 border-b-2 text-[15px] font-semibold ${tab === t ? 'border-foreground text-foreground' : 'border-[#2a2a33] text-muted-foreground'}`}>{t}</button>
          ))}
        </div>
        <div role="tabpanel" aria-label={tab} className="mt-4">
          {tab === 'Séances' && (
            mine && ownPosts ? (
              <FriendSessions posts={ownPosts.posts} more={ownPosts.more} loaded={mineCount} onOpen={openMine}
                onMore={() => { setMineCount((n) => n + HISTORY_PAGE); if (!past?.done) void loadOlder(who.id, past?.posts.length ?? 0); }} />
            ) :
            <FriendSessions posts={[...known, ...(past?.posts ?? []).filter((p) => !keys.has(postKey(p)))]} more={!!postsOf && !past?.done} failed={past?.failed}
              onMore={() => { void loadOlder(who.id, past?.posts.length ?? 0); }} loaded={past?.posts.length ?? 0} onOpen={(p) => go({ name: 'session', post: postKey(p) })} />
          )}
          {tab === 'Records' && (
            <>
              {(mine || !!stats?.pins.length) && <>
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-base font-bold text-foreground">Épinglé</h2>
                  {mine && <button type="button" className="-my-2 min-h-11 px-2 text-sm font-semibold text-accent-blue" onClick={() => go({ name: 'pins' })}>Modifier</button>}
                </div>
                {stats?.pins.length ? <PinTiles pins={stats.pins} /> : <p className={small}>Rien d’épinglé pour l’instant.</p>}
              </>}
              {mine && <MyLevels levels={levels} onOpen={(l) => go({ name: 'level', exercise: l.name, equipment: l.equipment })} />}
              {!!records?.length && <>
                <h2 className="mb-2 mt-5 text-base font-bold text-foreground">{mine && levels?.length ? 'Autres records' : 'Derniers records'}</h2>
                <Records records={records} cheered={(r) => hasCheered(`${who.id}/${r.id}`)} onCheer={!mine && actions.cheer && ((r) => cheer(who, r))} />
              </>}
              {!records?.length && !(mine && levels?.length) && (mine || !stats?.pins.length) && <p className={`mt-5 text-center ${small}`}>Pas encore de record.</p>}
            </>
          )}
          {tab === 'Muscles' && (stats?.muscles && Object.keys(stats.muscles).length
            ? <><h2 className="mb-2 text-base font-bold text-foreground">Muscles travaillés sur 30 jours</h2><MonthBody muscles={stats.muscles} female={stats.female} /></>
            : <p className={`text-center ${small}`}>Pas de séance de muscu ces 30 derniers jours.</p>)}
        </div>
      </>
    );
  };

  // Onglet Moi : la même page que le profil d'un ami, avec la roue des réglages en haut à droite.
  const myName = me.pseudo ?? me.name;
  const profile = (
    <div ref={profileRef} className="px-4 pt-screen pb-28 max-w-lg mx-auto">
      <div className="relative z-10 flex min-h-[46px] justify-end">
        <button type="button" aria-label="Réglages" onClick={() => go({ name: 'account' })} className={SQUARE}><Settings size={20} /></button>
      </div>
      <div className="-mt-7 flex flex-col items-center gap-2.5">
        {myAvatar ? (
          <button type="button" onClick={() => setAvatarOpen(true)} aria-haspopup="dialog" aria-label="Changer mon icône de profil"
            className="relative min-h-[92px] min-w-[92px] rounded-full active:scale-95 transition-transform">
            <ProfileAvatar icon={myAvatar.icon} name={myName} color={myAvatar.color} size={92} />
            <span aria-hidden="true" className="absolute -right-1 bottom-0 grid h-8 w-8 place-items-center rounded-full bg-[#26262d] text-accent-blue">
              <Pencil size={15} />
            </span>
          </button>
        ) : <Avatar who={{ ...me, name: myName }} size={92} />}
        {profileName(myName)}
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
      {notice && <p className={`mt-3 text-center ${small}`}>{notice}</p>}
      {profileBody(me)}
    </div>
  );

  const minePage = (key: string): ReactNode => {
    const post = findPost(key);
    const id = key.slice(key.indexOf('/') + 1);
    const session = ownData?.sessions.find((s) => s.id === id);
    const cardio = ownData?.cardioSessions?.find((s) => s.id === id);
    const shared = {
      data: ownData!, backLabel: 'Moi', under: 'moi:profil' as const, onClose: () => setStack([]),
      onAddAnother: own!.onAddOnDay && (() => own!.onAddOnDay!((session ?? cardio)!.date)),
      social: post && (
        <div className="mt-6">
          {like(post, `d-${key}`)}
          {comments(post)}
          <CommentForm id={`d-${key}`} onSend={sendComment(post)} />
        </div>
      ),
    };
    const gone = (remove?: (id: string) => void) => remove && ((x: string) => { remove(x); setStack([]); });
    if (session) return <SessionDetailView key={id} session={session} {...shared} onUpdate={own!.onUpdateSession!} onDelete={gone(own!.onDeleteSession)} />;
    if (cardio) return <CardioDetailView key={id} cardio={cardio} {...shared} onUpdate={own!.onUpdateCardioSession!} onDelete={gone(own!.onDeleteCardioSession)} />;
    return null;
  };

  const feed = meRoot ? profile : (
    <div className="px-4 pt-screen pb-28 max-w-lg mx-auto">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-3xl font-bold text-foreground">Amis</h1>
        <button type="button" aria-label="Ajouter des amis" onClick={() => { setQuery(''); go({ name: 'add' }); }} className={SQUARE}><Plus size={20} /></button>
        <button type="button" aria-label="Notifications" onClick={openNews} className={SQUARE}>
          <Bell size={20} />
          {unseen > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 min-w-[21px] rounded-lg bg-primary px-1 text-center font-mono text-xs font-bold leading-[21px] text-primary-foreground">{unseen}</span>}
        </button>
        {!withMe && <button type="button" className={GREY} onClick={() => go({ name: 'account' })}>Mon compte</button>}
      </div>
      {requests.length > 0 && (
        <button type="button" className={`${BTN_GREY} mt-3 w-full`} onClick={() => go({ name: 'requests' })}>
          Demandes d’ami
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary text-[11px] text-primary-foreground">{requests.length}</span>
        </button>
      )}
      {notice && <p className={`mt-3 text-center ${small}`}>{notice}</p>}

      {banner && (
        <div className={`${CARD} mt-3 flex items-center gap-3 p-3.5`}>
          <button type="button" aria-label={`Profil de ${person(banner.userId).name}`} onClick={() => openProfile(person(banner.userId))} className="grid min-h-11 min-w-11 shrink-0 place-items-center"><Avatar who={person(banner.userId)} /></button>
          <div className="min-w-0 flex-1">
            <b className="block text-[15px] leading-snug text-foreground">{person(banner.userId).name} {noteTitle(banner)}</b>
            <p className="line-clamp-3 break-words text-[15px] leading-snug text-foreground">« {banner.text} »</p>
          </div>
          <button type="button" className={`${BTN_PINK} shrink-0 !px-3`} onClick={() => motivate(person(banner.userId), banner.id)}>Répondre</button>
          <button type="button" aria-label="Fermer" onClick={() => setClosed(banner.id)} className="-ml-2 -mr-2.5 grid h-11 w-11 shrink-0 place-items-center text-muted-foreground"><X size={18} /></button>
        </div>
      )}

      {challenge && (
        // Chaque personne du podium ouvre son profil ; le titre et la phrase ouvrent le classement.
        <div className={`${CARD} mt-3 p-4`}>
          <button type="button" onClick={() => go({ name: 'week' })} className="-mt-2 flex min-h-11 w-full items-center justify-between text-left text-base font-bold text-foreground">Classement de la semaine<ChevronRight size={20} className="text-muted-foreground" aria-hidden="true" /></button>
          <div className="mt-1 flex items-end justify-center gap-2">
            {[1, 0, 2].filter((i) => top3[i]).map((i) => {
              const r = top3[i];
              const who = person(r.id);
              const tone = r.place ? placeColor(r.place) : undefined;
              return (
                <div key={r.id} className="flex min-w-0 max-w-[33%] flex-1 flex-col items-center">
                  <button type="button" aria-label={`Profil de ${who.name}${r.place ? `, ${r.place === 1 ? '1er' : `${r.place}e`}` : ''}`} onClick={() => openProfile(who)} className="flex min-h-11 w-full flex-col items-center gap-1.5">
                    <Avatar who={who} size={r.place === 1 ? 58 : 46} ring={tone} />
                    <span className="max-w-full truncate text-sm font-bold text-foreground">{r.name}</span>
                  </button>
                  {/* Sans séance : la personne reste là, sans marche ni chiffre. */}
                  {tone && (
                    <span aria-hidden="true" className={`mt-1.5 flex w-full flex-col items-center justify-center rounded-t-xl ${['h-20', 'h-[58px]', 'h-[52px]'][r.place - 1]}`} style={{ background: `linear-gradient(${tone}40, ${tone}1a)` }}>
                      <span className="font-mono text-2xl font-bold leading-none" style={{ color: tone }}>{r.place}</span>
                      <span className="mt-1 font-mono text-[13px] font-semibold leading-none tabular-nums text-foreground">{r.total}/{r.goal}</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <button type="button" onClick={() => go({ name: 'week' })} className={`mt-3 flex min-h-12 w-full items-center rounded-2xl px-3 py-2 text-left ${TILE}`}><Tip tight>{challengeLine(challenge)}</Tip></button>
        </div>
      )}

      {model.posts.length === 0 && <p className={`mt-6 text-center ${small}`}>Aucune séance pour l’instant. Ajoute des amis avec le bouton « + ».</p>}
      {(allPosts ? model.posts : recentPosts.slice(0, FEED_MAX)).map((post) => {
        const who = person(post.userId);
        const open = () => go({ name: 'session', post: postKey(post) });
        return (
          <div key={postKey(post)} className={`${CARD} mt-3 p-4`}>
            <div className="-mx-4 -mt-2"><Row who={who} title={who.relation === 'me' ? <span className="text-accent-blue">Ta séance</span> : undefined} sub={postAge(post.date, post.data.at)} onAvatar={() => openProfile(who)} onOpen={open} /></div>
            {post.data.caption && <button type="button" onClick={open} className="block w-full break-words text-left text-[17px] font-medium leading-snug text-foreground">{post.data.caption}</button>}
            <SessionPanel post={post} onOpen={open} />
            {like(post, `c-${postKey(post)}`, 2)}
            {comments(post, 2)}
            {commenting.includes(`c-${postKey(post)}`) && <CommentForm unfold id={`c-${postKey(post)}`} onSend={sendComment(post)} />}
          </div>
        );
      })}
      {!allPosts && model.posts.length > Math.min(FEED_MAX, recentPosts.length) && (
        <button type="button" className={`${BTN_GREY} mt-3 w-full`} onClick={() => setAllPosts(true)}>Voir tout ({model.posts.length} séances)</button>
      )}
    </div>
  );

  const requestCard = (p: Person) => (
    <div key={p.id} className={`${CARD} p-3.5`}>
      <button type="button" onClick={() => go({ name: 'profile', who: p.id })} className="flex min-h-11 w-full items-center gap-3 text-left">
        <Avatar who={p} />
        <span className="min-w-0"><b className="block truncate text-base text-foreground">{p.name}</b><span className={`block ${small}`}>veut devenir ton ami</span></span>
      </button>
      <div className="mt-3 flex gap-2">
        <button type="button" aria-label={`Refuser ${p.name}`} className={`${BTN_GREY} flex-1`} onClick={() => run(actions.remove(p.id))}>Refuser</button>
        <Accept onClick={() => run(actions.accept(p.id))} />
      </div>
    </div>
  );
  // Envoyer mon lien : le menu de partage de l'iPhone, ou la copie quand il n'existe pas.
  const copyLink = async () => {
    try {
      const l = link || await withTimeout(invite!());
      await navigator.clipboard.writeText(l);
      setLink(l); setCopied(true); setTimeout(() => setCopied(false), 2500);
    } catch { setFailed(true); }
  };
  const shareLink = async () => {
    setFailed(false);
    if (!navigator.share) { await copyLink(); return; }
    try {
      const l = link || await withTimeout(invite!());
      setLink(l);
      await shareInvite(l);
    } catch (e) { if ((e as Error)?.name !== 'AbortError') setFailed(true); }
  };
  const inviteCard = invite && (
    <div className={`${CARD} mb-4 p-4`}>
      <b className="block text-base text-foreground">Ton pote n’a pas encore l’app ?</b>
      <p className={small}>Vous serez amis dès son arrivée</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={copyLink} className={`${BTN_GREY} flex-1 !px-2`}><Copy size={18} aria-hidden="true" /><span aria-live="polite">{copied ? 'Copié' : 'Copier'}</span></button>
        <button type="button" onClick={shareLink} className={`${BTN_PINK} flex-[2] !px-2`}><Share size={18} aria-hidden="true" />Envoyer mon lien</button>
      </div>
    </div>
  );
  // Recherche par pseudo, au fil de la frappe. Aucune liste de tout le monde : la base ne l'envoie plus.
  const directory = () => (
    <>
      <input aria-label="Rechercher" type="search" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={60} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un pseudo" className={`min-h-12 w-full rounded-2xl px-4 text-base text-foreground placeholder:text-muted-foreground ${TILE}`} />
      {query.trim() && (searched.error && searched.q === query.trim()
        ? <p role="alert" className={`mt-3 text-center ${small}`}>{searched.error === 'tooMany' ? 'Trop de recherches. Réessaie dans une heure.' : 'La recherche ne répond pas. Vérifie ta connexion et réessaie.'}</p>
        : searched.ids.length > 0
          ? <div className={`${CARD} mt-2 divide-y divide-[#26262f]`}>{searched.ids.map(person).map((p) => <Row key={p.id} who={p} sub={`${p.friendCount} ami${p.friendCount > 1 ? 's' : ''}`} onOpen={() => go({ name: 'profile', who: p.id })}><Relation who={p} /></Row>)}</div>
          : <p role="status" className={`mt-3 text-center ${small}`}>{searched.q !== query.trim() ? 'Recherche…' : 'Personne avec ce pseudo.'}</p>)}
    </>
  );

  // Titre et boutons sur la ligne de la flèche. Rien pour les pages du compte, qui gardent les leurs.
  const header = (view: View): { title?: string; right?: ReactNode } | null => {
    switch (view.name) {
      case 'week': return { title: 'Classement' };
      case 'inbox': return { title: 'Notifications', right: <button type="button" aria-label="Régler les notifications" onClick={() => go({ name: 'notifs' })} className={SQUARE}><SlidersHorizontal size={20} /></button> };
      case 'notifs': return { title: 'Notifications' };
      case 'level': {
        const level = levelOf(view);
        return { right: level && <button type="button" onClick={() => setSharedLevel(level)} className={`${BTN_PINK} !px-4`}><Share size={18} aria-hidden="true" />Partager</button> };
      }
      case 'pseudo': return { title: 'Mon pseudo' };
      case 'requests': return { title: 'Demandes d’ami' };
      case 'add': return { title: 'Ajouter des amis' };
      case 'friends': return { title: 'Mes amis' };
      case 'friendsOf': return { title: `Amis de ${person(view.who).name}` };
      case 'duel': return { title: 'Qui est le plus fort ?' };
      case 'session': case 'program': return {};
      case 'profile': {
        const who = person(view.who);
        if (who.relation !== 'friend') return {};
        const on = alerts.includes(who.id);
        return { right: (
          <>
            {bells && (
              <button type="button" role="switch" aria-checked={on} aria-label={`Notifications des séances de ${who.name}`} onClick={() => toggleBell(who.id)} className={`${SQUARE} ${on ? '!bg-foreground !text-background' : ''}`}>
                {on ? <BellRing size={20} /> : <Bell size={20} />}
              </button>
            )}
            <div className="relative">
              <button type="button" aria-label="Plus d’options" aria-expanded={menu} onClick={() => setMenu(!menu)} className={SQUARE}><Ellipsis size={20} /></button>
              {menu && (
                <>
                  <button type="button" aria-label="Fermer le menu" tabIndex={-1} onClick={() => setMenu(false)} className="fixed inset-0 z-10 cursor-default" />
                  <div className="absolute right-0 top-[calc(100%+6px)] z-20 w-[250px] rounded-2xl bg-[#2c2c35] shadow-[0_18px_44px_-10px_#000] animate-fade-in">
                    <button type="button" onClick={() => { setMenu(false); setRemoving(who); }} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-[15px] font-semibold text-destructive"><UserMinus size={19} aria-hidden="true" />Retirer de mes amis</button>
                  </div>
                </>
              )}
            </div>
          </>
        ) };
      }
      default: return null;
    }
  };

  const toggle = (label: string, on: boolean, onClick: () => void) => (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick} className="flex min-h-11 items-center">
      <span className={`flex h-8 min-w-[52px] items-center rounded-full p-0.5 ${on ? 'justify-end bg-success' : 'justify-start bg-foreground/15'}`}><span className="h-7 w-7 rounded-full bg-foreground" /></span>
    </button>
  );

  const screen = (view: View): ReactNode => {
    switch (view.name) {
      case 'session': {
        const post = findPost(view.post);
        if (!post) return <p className={small}>Cette séance n’est plus disponible.</p>;
        const who = person(post.userId);
        const d = post.data;
        return (
          <>
            <div className="-mx-4"><Row who={who} sub={postAge(post.date, post.data.at)} onAvatar={() => openProfile(who)} /></div>
            <h1 className="mt-2 text-3xl font-bold text-foreground">{d.title}{d.deload && <DeloadBadge className="ml-2" />}</h1>
            {d.caption && <p className="mt-1 break-words text-[17px] font-medium leading-snug text-foreground">{d.caption}</p>}
            <PostFacts post={post} />
            <SessionBody muscles={d.muscles} female={d.female} />
            {d.compare && (
              <p className={`${CARD} mt-3 whitespace-nowrap px-3 py-3 text-[13px] font-semibold text-foreground`}>
                <span className={d.compare.verdict === 'better' ? 'text-success' : d.compare.verdict === 'below' ? 'text-destructive' : 'text-muted-foreground'}>{VERDICT[d.compare.verdict]}</span>
                {' · Volume '}<span className={d.compare.volume > 0 ? 'text-success' : d.compare.volume < 0 ? 'text-destructive' : 'text-muted-foreground'}>{signed(d.compare.volume)}</span>
                {' · 1RM moy. '}<span className={d.compare.rm > 0 ? 'text-success' : d.compare.rm < 0 ? 'text-destructive' : 'text-muted-foreground'}>{signed(d.compare.rm)}</span>
              </p>
            )}
            {like(post, `d-${postKey(post)}`)}
            {comments(post)}
            <CommentForm id={`d-${postKey(post)}`} onSend={sendComment(post)} />
            {d.blocks?.map((block, n) => (
              <div key={n} className={`${CARD} mt-2 p-4`}>
                {block.superset ? <Superset items={block.items} /> : block.items.map((ex) => <Exercise key={ex.name} ex={ex} />)}
              </div>
            ))}
            {!!d.cardio?.length && (
              <div className={`${CARD} mt-2 p-4`}>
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
        return (
          <>
            <div className={`flex flex-col items-center gap-2.5 ${friend ? '-mt-10' : ''}`}>
              <Avatar who={who} size={92} />
              {profileName(who.name)}
            </div>
            {!friend && <><p className={`mt-1 text-center ${small}`}>{who.friendCount} ami{who.friendCount > 1 ? 's' : ''}</p><div className="mt-3 flex justify-center"><Relation who={who} /></div><p className={`mt-3 text-center ${small}`}>Ses séances apparaîtront quand vous serez amis.</p></>}
            {friend && profileBody(who)}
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
            <p className={`mb-4 ${small}`}>{who.id === me.id ? 'Mon programme' : `Programme de ${who.name}`} · semaine {p.week} · {p.sessions.length} séance{p.sessions.length > 1 ? 's' : ''}</p>
            <ProgramSessions program={p} />
            {who.id !== me.id && actions.askProgram && (
              <>
                <button type="button" className={`${BTN_PINK} mt-4 w-full`} onClick={() => { setMessage(''); setWriting({ who, program: true }); }}>Question ou conseil</button>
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
            <Duel gender={me.stats?.gender} theirGender={who.stats?.gender ?? (who.stats?.female ? 'F' : undefined)} female={me.stats?.female} sessions={me.stats?.sessions} bodyweight={bodyweight} boost={boost} mine={me.stats?.lifts} theirs={who.stats?.lifts} name={who.name} me={<Avatar who={me} />} them={<Avatar who={who} />} compare={actions.compare && (() => actions.compare!(who.id))}
              specify={toSpecify(unsorted, me.stats?.lifts, who.stats?.lifts)} onSpecify={onSpecify} />
          </>
        );
      }
      case 'friendsOf': {
        const list = (theirs[view.who] ?? []).map(person);
        return (
          <>
            <div className={`${CARD} divide-y divide-[#26262f]`}>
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
            {requests.length === 0 && <p className={small}>Aucune demande en attente.</p>}
            <div className="space-y-2">{requests.map(requestCard)}</div>
          </>
        );
      case 'add':
        return (
          <>
            {inviteCard}
            {requests.length > 0 && <div className="mb-4 space-y-2">{requests.map(requestCard)}</div>}
            {directory()}
          </>
        );
      case 'friends': {
        return (
          <>
            {friends.length === 0 && <p className={small}>Pas encore d’ami : ajoute quelqu’un ci-dessous.</p>}
            <div className={`${CARD} divide-y divide-[#26262f]`}>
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
        const title = unit === 'month' ? monthName[0].toUpperCase() + monthName.slice(1) : ago === 0 ? 'Cette semaine' : ago === 1 ? 'Semaine dernière' : `Il y a ${ago} semaines`;
        const list = periodEntries(model, period);
        const ranked = rank(list) as BoardRow[];
        const group = groupTotals(ranked);
        const mine = myChallenge(list, me.name, unit);
        const left = (() => {
          const now = new Date();
          return unit === 'month' ? new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() : (7 - now.getDay()) % 7;
        })();
        const when = [unit === 'week' ? `${day(from, false)} au ${day(to)}` : '', past ? '' : `${left} j restants`].filter(Boolean).join(' · ');
        const named = (name: string) => ranked.find((r) => r.name === name)!;
        const late = past ? [] : group.lagging.map((l) => named(l.name)).filter((r) => r.id !== me.id);
        const board = { rows: ranked, person, onOpen: openProfile, avatar };
        return (
          <div className="space-y-3.5">
            <div className={`flex gap-1 rounded-[17px] p-1 ${TILE}`}>
              {([['week', 'Semaine'], ['month', 'Mois']] as const).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={unit === key} onClick={() => { setUnit(key); setAgo(0); }}
                  className={`min-h-11 flex-1 rounded-[14px] text-[15px] font-semibold ${unit === key ? 'bg-[#33333d] text-foreground' : 'text-muted-foreground'}`}>{label}</button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2">
              <button type="button" aria-label="Période précédente" disabled={ago >= oldest} onClick={() => setAgo(ago + 1)} className={`${SQUARE} disabled:opacity-35`}><ChevronLeft size={20} /></button>
              <span className="text-center">
                <b className="block text-base text-foreground">{title}</b>
                {when && <span className={`block ${small}`}>{when}</span>}
              </span>
              <button type="button" aria-label="Période suivante" disabled={ago === 0} onClick={() => setAgo(ago - 1)} className={`${SQUARE} disabled:opacity-35`}><ChevronRight size={20} /></button>
            </div>
            {past && <p className="px-1 text-xl font-bold text-foreground">{winners(ranked, me.id)}</p>}
            {unit === 'week' ? <WeekBoard {...board} from={from} /> : <MonthRace {...board} />}
            {!past && <Tip>{challengeLine(mine)}</Tip>}
            {late.length > 0 && <Nudge people={late.map((r) => person(r.id))} onMotivate={(p) => motivate(p)} avatar={avatar} />}
            <Together done={group.done} goal={group.goal} past={past} />
            {past && group.lagging.length > 0 && (
              <div className={`${CARD} px-4 py-3`}>
                <h2 className="text-base font-bold text-foreground">Qui a fait perdre le groupe</h2>
                <ul className="mt-1 divide-y divide-[#26262f]">
                  {group.lagging.map((l) => {
                    const n = `${l.missing} séance${l.missing > 1 ? 's' : ''}`;
                    return <li key={named(l.name).id} className="flex min-h-11 items-center text-foreground"><span>{named(l.name).id === me.id ? <><b>Tu</b> as manqué {n}</> : <><b>{l.name}</b> a manqué {n}</>}</span></li>;
                  })}
                </ul>
              </div>
            )}
          </div>
        );
      }
      case 'inbox': {
        const fresh = grouped.filter((n) => (n.kind === 'motivation' || n.kind === 'program') && !n.answered && n.at > seenBefore);
        const rest = grouped.filter((n) => !fresh.includes(n));
        return (
          <div className="space-y-2.5">
            {news.length === 0 && <p className={small}>Rien pour l’instant.</p>}
            {requests.map(requestCard)}
            {fresh.map(noteCard)}
            {byDay(rest).map(([label, list]) => (
              <section key={label} className="space-y-2.5">
                <h2 className="px-1 pt-2 text-sm font-semibold text-muted-foreground">{label}</h2>
                {list.map(noteCard)}
              </section>
            ))}
          </div>
        );
      }
      case 'level': {
        const level = levelOf(view);
        // Le matériel de ses séries vient d'être changé dans la fiche.
        return level ? <MyLevelBig level={level} onHistory={() => go({ name: 'exercise', exercise: level.name })} /> : <p className={`text-center ${small}`}>Ce record a changé de matériel. Reviens à la liste pour le retrouver.</p>;
      }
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
            <div className={`${CARD} divide-y divide-[#26262f]`}>
              {NOTIF_KINDS.map(([kind, label]) => (
                <div key={kind} className="flex min-h-14 items-center gap-3 px-4 py-1">
                  <b className="flex-1 text-foreground">{label}</b>
                  {toggle(label, prefs[kind], () => choose(kind, !prefs[kind]))}
                </div>
              ))}
            </div>
            {push?.state === 'off' && <button type="button" className={`${BTN_PINK} mt-4 w-full`} onClick={push.enable}>Autoriser les notifications</button>}
            {push?.state === 'denied' && <p className={`mt-4 px-1 ${small}`}>Bloquées : autorise-les dans les Réglages du téléphone.</p>}
            {push?.state === 'unsupported' && <p className={`mt-4 px-1 ${small}`}>Pour les notifications, ajoute l’app à l’écran d’accueil puis ouvre-la depuis son icône.</p>}
            {planned && (
              <>
                <h2 className="mb-2 mt-6 px-1 text-sm font-semibold text-muted-foreground">Ce que tes amis voient</h2>
                <div className={`${CARD} flex min-h-14 items-center gap-3 px-4 py-2.5`}>
                  <span className="flex-1"><b className="block text-foreground">Mes séances prévues</b><span className={`block ${small}`}>Le jour et le type : muscu, course, vélo…</span></span>
                  {toggle('Mes séances prévues', !planned.hidden, () => planned.onChange(!planned.hidden))}
                </div>
              </>
            )}
          </>
        );
      case 'pseudo':
        return <MyPseudo now={me.pseudo ?? ''} check={actions.pseudoFree} onSave={async (p) => { await actions.rename!(p); setStack((s) => (s[s.length - 1]?.name === 'pseudo' ? s.slice(0, -1) : s)); }} />;
      case 'account': {
        const line = 'flex min-h-[48px] w-full items-center gap-3 px-3 text-left text-sm text-foreground active:bg-secondary/60';
        // Une icône par ligne, une couleur par groupe : violet (épingles, notifications), rose (profil), bleu (entraînement).
        const TILE = { purple: 'bg-accent-purple/15 text-accent-purple', pink: 'bg-primary/15 text-primary', blue: 'bg-accent-blue/15 text-accent-blue' };
        const tile = (tone: keyof typeof TILE, Icon: typeof Bell) => (
          <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TILE[tone]}`}><Icon size={18} /></span>
        );
        const ICONS: Record<string, [typeof Bell, keyof typeof TILE]> = {
          profile: [Weight, 'pink'], goals: [Target, 'pink'], mode: [SlidersHorizontal, 'pink'], rpe: [BarChart3, 'pink'],
          force: [Dumbbell, 'blue'], deload: [CalendarDays, 'blue'], machines: [ListFilter, 'blue'],
        };
        const go2 = (name: 'friends' | 'pins' | 'notifs' | 'pseudo', icon: ReactNode, label: ReactNode) => (
          <button type="button" onClick={() => go({ name })} className={line}>
            {icon}
            <span className="flex-1">{label}</span>
            <ChevronRight size={16} aria-hidden="true" className="text-muted-foreground" />
          </button>
        );
        const rows = withMe ? (
          // Comme les réglages d'Instagram : des groupes, chaque ligne ouvre sa page.
          <div className="space-y-5">
            {/* Les notifications se règlent dans Amis (la cloche), les épingles sur le profil. */}
            {advancedSections?.map(([group, items], g) => (
              <div key={group}>
                <h3 className="mb-2 px-1 text-sm font-bold text-foreground">{group}</h3>
                <div className="glass-card divide-y divide-border overflow-hidden">
                  {g === 0 && me.pseudo && actions.rename && go2('pseudo', tile('pink', User), <>Mon pseudo<span className="block text-xs text-muted-foreground">{me.pseudo}</span></>)}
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
            {go2('pins', null, 'Mes épingles')}
            {go2('notifs', null, 'Notifications')}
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
      {mineView?.name === 'mine' ? minePage(mineView.post) ?? feed : feed}
      {failed && <p role="alert" className="fixed inset-x-4 bottom-24 z-[60] rounded-2xl bg-destructive p-3 text-center text-sm font-semibold text-destructive-foreground">Ça n’a pas marché. Réessaie.</p>}
      {stack.map((v, i) => v.name === 'mine' ? null : v.name === 'exercise' ? own && (
        <ExerciseHistory key={`${i}-${v.name}`} overlay focusLevel exerciseName={v.exercise} data={own.data} onUpdateData={own.onUpdate} onClose={() => back(true)} />
      ) : (
        <SwipeBackScreen key={`${i}-${v.name}`} fixed onClose={() => back(true)} under={v.name === 'account' && accountSub ? accountSub : undefined}
          className={`fixed inset-0 z-40 overflow-y-auto bg-background px-4 pt-screen pb-24 ${leavingTop && i === stack.length - 1 ? 'animate-page-out' : 'animate-page-in'} motion-reduce:animate-none`}>
          <div className="max-w-lg mx-auto" onClickCapture={v.name === 'account' ? (e) => { if (!accountBack?.current) rememberScreen('compte:main', e.currentTarget.parentElement!); } : undefined}>
            {(() => {
              const top = header(v);
              if (!top) return <button type="button" aria-label="Retour" onClick={leave} className="touch-target -ml-2 mb-1 p-2 text-muted-foreground"><ChevronLeft size={22} /></button>;
              return (
                // Au-dessus du contenu : le menu « … » s'ouvre par-dessus le profil.
                <div className="relative z-10 mb-3 flex min-h-[46px] items-center gap-2">
                  <button type="button" aria-label="Retour" onClick={leave} className="-ml-2.5 grid h-11 w-11 shrink-0 place-items-center text-foreground"><ArrowLeft size={22} /></button>
                  {top.title ? <h1 className="min-w-0 flex-1 text-[23px] font-bold leading-tight tracking-tight text-foreground">{top.title}</h1> : <span className="flex-1" />}
                  {top.right}
                </div>
              );
            })()}
            {screen(v)}
          </div>
        </SwipeBackScreen>
      ))}
      {sharedLevel && <ShareLevel level={sharedLevel} onClose={() => setSharedLevel(null)} />}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 animate-fade-in" onClick={() => setWriting(null)}>
          <div role="dialog" aria-modal="true" aria-label={writingTitle!} className="w-full max-w-sm rounded-[22px] bg-[#17171d] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <Avatar who={writing.who} />
              <h3 className="min-w-0 flex-1 text-lg font-bold leading-tight text-foreground">{writingTitle}</h3>
              <button type="button" aria-label="Annuler" onClick={() => setWriting(null)} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center text-muted-foreground"><X size={20} /></button>
            </div>
            {writing.reply && <p className={`mt-1 ${small}`}>Une seule réponse, envoyée en notification</p>}
            {writing.program && <p className={`mt-1 ${small}`}>Vous seuls le verrez, avec une réponse possible</p>}
            <textarea aria-label="Ton message" rows={5} value={message} maxLength={300} onChange={(e) => setMessage(e.target.value)} placeholder="Écris ton message" className={`mt-3 w-full resize-none rounded-2xl p-3.5 text-base leading-snug text-foreground placeholder:text-muted-foreground ${TILE}`} />
            <div className="mt-3 flex items-center gap-3">
              <span className="flex-1 font-mono text-[13px] tabular-nums text-muted-foreground">{message.length}/300</span>
              <button type="button" className={`${BTN_PINK} flex-[2] disabled:opacity-40`} disabled={!message.trim()} onClick={send}><Send size={18} aria-hidden="true" />Envoyer</button>
            </div>
          </div>
        </div>
      )}
      {removing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6 animate-fade-in" onClick={() => setRemoving(null)}>
          <div role="dialog" aria-modal="true" aria-label={`Retirer ${removing.name} de tes amis ?`} className="popup-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="popup-title">Retirer {removing.name} de tes amis ?</h3>
            <p className="popup-text">Vous ne verrez plus vos séances.</p>
            <div className="popup-actions">
              <button type="button" className="popup-main bg-destructive text-destructive-foreground" onClick={async () => { const who = removing; setRemoving(null); if (await run(actions.remove(who.id))) back(); }}>Retirer</button>
              <button type="button" className="popup-quiet" onClick={() => setRemoving(null)}>Annuler</button>
            </div>
          </div>
        </div>
      )}
      <UndoToast open={!!undoing} message="Commentaire supprimé" onUndo={cancelDelete} />
    </MyAvatarContext.Provider>
  );
};

export default FriendsScreens;
