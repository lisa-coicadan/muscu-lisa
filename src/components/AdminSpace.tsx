// Espace admin (comptes cloud) : comment chaque personne utilise l'app, avec des vues croisées
// (statut, mode, onglet ouvert, choix du RPE, exercice en Force). Les calculs sont dans src/lib/adminPeople.ts.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { AdminUser, ErrorLog } from '@/lib/cloudSync/account';
import { rememberScreen } from '@/lib/screenMemory';
import {
  summarize, sortByActivity, sortByLastOpen, openedAgo, applyFilters, groupStats, signups, trend, completionLabel, demoPeople, cleanName,
  segmentLabel, rpeLabel, modeLabel, activeFilterCount, tileRows, NO_FILTERS, SEGMENTS, TABS, QUICK_LABELS,
  type TileKind, type AdminPerson, type AdminFilters, type PersonSummary, type Segment,
} from '@/lib/adminPeople';
import { latestVersion, isOutdated, displayVersion as dv } from '@/lib/adminHabits';
import { usageLabel as featureLabel, SCREEN_LABELS } from '@/lib/usageFeatures';
import { RPE_LEVELS } from '@/lib/rpeLevel';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Props {
  users: AdminUser[];
  /** Réponse de admin_people ; null si indisponible (la liste des inscrits s'affiche quand même). */
  data: { today: string; people: AdminPerson[] } | null;
  errors: ErrorLog | null;
  onBack: () => void;
  /** Personne dont la fiche est ouverte. Tenue par AccountFlow : la flèche et le balayage doivent la fermer avant de quitter l'espace admin. */
  who: string | null;
  onWho: (userId: string | null) => void;
}

const linkBtn = 'touch-target text-sm text-accent-blue underline-offset-2 hover:underline';
const sectionTitle = 'px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground';
const helpText = 'px-1 text-xs leading-snug text-muted-foreground';
const group = 'glass-card divide-y divide-border overflow-hidden text-xs';
const tile = 'rounded-2xl border border-border bg-card px-3 py-3 text-xs leading-tight text-muted-foreground';
// Tuile touchable : montre qui est derrière le chiffre.
const tileBtn = `${tile} touch-target w-full text-left transition-colors active:bg-border/40`;
const tileOn = '!border-accent-blue/70 !bg-accent-blue/10';
const tileNumber = 'mb-1 block text-2xl font-bold tabular-nums tracking-tight';
const selectCls = 'touch-target h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground';

const SEG_COLOR: Record<Segment, string> = {
  regulier: 'bg-success', occasionnel: 'bg-accent-blue', decroche: 'bg-warning', nouveau: 'bg-accent-purple', jamais: 'bg-muted-foreground',
};

const todayIso = () => new Date().toISOString().slice(0, 10);
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;
/** « 33 % » (arrondi) ; « — » sans total. */
const pct = (part: number, total: number) => (total > 0 ? `${Math.round((part / total) * 100)} %` : '—');

function formatDay(iso: string | null | undefined): string {
  if (!iso) return 'jamais';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? 'jamais' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}
function formatWhen(iso: string | null | undefined): string {
  if (!iso) return 'jamais';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'jamais' : d.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}
const agoDays = (n: number | null) => (n == null ? '' : n === 0 ? 'aujourd’hui' : n === 1 ? 'hier' : `il y a ${n} jours`);

/** Sans la fonction admin_people (base pas encore à jour) : on garde au moins la liste des inscrits. */
function personFromUser(u: AdminUser): AdminPerson {
  return {
    userId: u.userId, email: u.email, pseudo: u.pseudo || '(sans pseudo)', createdAt: u.createdAt, appVersion: u.appVersion,
    lastSeenAt: u.lastSeenAt, lastSyncAt: u.lastSyncAt, importCompletedAt: u.importCompletedAt, declaredSessionCount: u.declaredSessionCount,
    sessionsTotal: u.cloudSessionCount, cardioTotal: 0, mode: null, rpeLevel: null, forceExercises: null, days: [], cardioDays: [],
    programs: [], exercises30d: [], opens30d: 0, opensPrev30d: 0, activeDays30d: 0, tabs30d: {}, features30d: [],
    started30d: 0, saved30d: 0, abandoned30d: 0, resumes30d: 0, screens30d: {}, unfinished30d: 0, drafted30d: 0, resumed30d: 0,
  };
}

const saveStatus = (p: AdminPerson) => {
  const cloud = p.sessionsTotal + p.cardioTotal;
  if (!p.importCompletedAt) return 'compte créé';
  return p.declaredSessionCount != null && cloud >= p.declaredSessionCount ? 'sauvegarde à jour' : 'à vérifier';
};

// ---------- petites briques d'affichage ----------

function Section({ title, help, label, children }: { title: string; help?: ReactNode; label?: string; children: ReactNode }) {
  return (
    <section aria-label={label ?? title} className="flex flex-col gap-2">
      <h2 className={sectionTitle}>{title}</h2>
      {help && <p className={helpText}>{help}</p>}
      {children}
    </section>
  );
}

function Line({ label, children, warn = false, help }: { label: string; children: ReactNode; warn?: boolean; help?: string }) {
  return (
    <div className="px-4 py-2.5">
      <p className="flex items-baseline justify-between gap-4">
        <span className="shrink-0 text-muted-foreground">{label}</span>
        <span className={`text-right ${warn ? 'text-warning' : 'text-foreground'}`}>{children}</span>
      </p>
      {help && <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground/80">{help}</p>}
    </div>
  );
}

function BarLine({ label, value, ratio, color = 'bg-accent-blue' }: { label: ReactNode; value: ReactNode; ratio: number; color?: string }) {
  return (
    <div className="px-4 py-2.5">
      <p className="flex items-baseline justify-between gap-4"><span className="text-foreground">{label}</span><span className="text-right tabular-nums text-muted-foreground">{value}</span></p>
      <div aria-hidden="true" className="mt-1.5 h-1 overflow-hidden rounded-full bg-border">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%` }} />
      </div>
    </div>
  );
}

function Pill({ segment }: { segment: Segment }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-[11px] font-medium text-foreground">
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${SEG_COLOR[segment]}`} />{segmentLabel(segment)}
    </span>
  );
}

function WeekBars({ weeks }: { weeks: number[] }) {
  const max = Math.max(1, ...weeks);
  return (
    <span aria-label={`Séances par semaine sur 8 semaines : ${weeks.join(', ')}`} role="img" className="flex h-5 items-end gap-0.5">
      {weeks.map((n, i) => <span key={i} className={`w-1.5 rounded-sm ${n ? 'bg-accent-blue' : 'bg-border'}`} style={{ height: `${n ? 25 + (n / max) * 75 : 15}%` }} />)}
    </span>
  );
}

const Trend = ({ now, before }: { now: number; before: number }) => {
  const t = trend(now, before);
  return <span className={t.dir === 'up' ? 'text-success' : t.dir === 'down' ? 'text-warning' : 'text-muted-foreground'}>{t.dir === 'up' ? '↑' : t.dir === 'down' ? '↓' : ''} {t.label}</span>;
};

// ---------- fiche d'une personne ----------

function PersonCard({ s, latest, onClose }: { s: PersonSummary; latest: string | null; onClose: () => void }) {
  const p = s.person;
  const late = isOutdated(p.appVersion, latest);
  const tabsTotal = TABS.reduce((a, t) => a + (p.tabs30d[t.value] ?? 0), 0);
  // La fiche s'ouvre en haut, pas à la hauteur où était la personne dans la liste.
  const topRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    for (let el = topRef.current?.parentElement; el; el = el.parentElement) el.scrollTop = 0;
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') try { window.scrollTo(0, 0); } catch { /* jsdom */ }
  }, [p.userId]);
  return (
    <div ref={topRef} className="flex flex-col gap-4" aria-label={`Fiche de ${p.pseudo}`} role="region">
      <button type="button" className={`${linkBtn} self-start px-1`} onClick={onClose}>‹ Tout le monde</button>
      <div className="glass-card px-4 py-3.5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">{p.pseudo}</h2>
          <Pill segment={s.segment} />
        </div>
        <p className="mt-0.5 break-all text-xs text-muted-foreground">{p.email}</p>
        <p className={`mt-1 text-xs font-medium ${late ? 'text-warning' : 'text-foreground'}`}>App : {p.appVersion ? `v${dv(p.appVersion)}` : 'version inconnue'}{late && p.appVersion ? ` · en retard (dernière : v${latest})` : p.appVersion && latest ? ' · à jour' : ''}</p>
        <p className="mt-1 text-xs text-muted-foreground">Inscrit le {formatDay(p.createdAt)} ({s.accountAgeDays === 0 ? 'aujourd’hui' : `il y a ${plural(s.accountAgeDays, 'jour')}`})</p>
        <p className="mt-2 text-[11px] text-muted-foreground">{SEGMENTS.find((x) => x.value === s.segment)!.label} : {SEGMENTS.find((x) => x.value === s.segment)!.help}.</p>
      </div>

      <Section title="Activité" help="Est-ce qu’elle s’entraîne souvent, et régulièrement ?">
        <div className={group}>
          <Line label="Séances sur 30 jours">{s.sessions30d} <span className="text-muted-foreground">(30 jours d’avant : {s.sessionsPrev30d})</span> <Trend now={s.sessions30d} before={s.sessionsPrev30d} /></Line>
          <div className="flex items-center justify-between gap-4 px-4 py-2.5">
            <span className="text-muted-foreground">Semaines avec au moins une séance</span>
            <span className="flex items-center gap-2 text-foreground">{s.activeWeeks8} sur 8 <WeekBars weeks={s.weeks8} /></span>
          </div>
          <Line label="Dernière séance" warn={(s.daysSinceLast ?? 99) >= 14}>{s.lastSession ? `${formatDay(s.lastSession)} · ${agoDays(s.daysSinceLast)}` : p.sessionsTotal > 0 ? 'il y a plus de 4 mois' : 'jamais'}</Line>
          <Line label="Séances au total">{p.sessionsTotal}{p.cardioTotal > 0 && ` + ${p.cardioTotal} cardio`}</Line>
          <Line label="Durée moyenne (30 j)">{s.avgMinutes != null ? `${s.avgMinutes} min` : '—'}</Line>
          <Line label="Séries par séance (30 j)">{s.avgSets ?? '—'}</Line>
          <Line label="Cardio sur 30 jours">{s.cardio30d}</Line>
        </div>
      </Section>

      <Section title="Ouvertures de l’app" help="Chaque lancement compte, et aussi chaque retour dans l’app après au moins une minute ailleurs (noté depuis le 21 décembre : avant, ces retours n’étaient pas comptés).">
        <div className={group}>
          <Line label="Nombre d’ouvertures (30 j)">{`${p.opens30d} fois`}</Line>
          <Line label="Dont retours dans l’app déjà ouverte">{`${p.resumes30d} fois`}</Line>
          <Line label="Jours différents avec l’app ouverte">{p.activeDays30d} jour{p.activeDays30d > 1 ? 's' : ''} sur 30</Line>
          <Line label="Ouvertures, 30 jours d’avant">{p.opensPrev30d} <Trend now={p.opens30d} before={p.opensPrev30d} /></Line>
          <Line label="Dernière ouverture">{p.lastSeenAt ? formatWhen(p.lastSeenAt) : 'pas encore notée'}</Line>
        </div>
      </Section>

      <Section title="Séances menées au bout · 30 jours" help="« Abandonnées » : la personne a touché « Supprimer la séance » ou abandonné son brouillon. « Sans suite » : commencée, puis ni enregistrée, ni abandonnée, ni gardée en brouillon dans les 6 heures (app fermée, oubli…). Beaucoup d’abandons = quelque chose gêne pendant la séance.">
        <div className={group}>
          <Line label="Commencées">{p.started30d}</Line>
          <Line label="Enregistrées">{p.saved30d}</Line>
          <Line label="Abandonnées" warn={p.abandoned30d > 0}>{p.abandoned30d}</Line>
          <Line label="Sans suite" warn={p.unfinished30d > 0}>{p.unfinished30d}</Line>
          <Line label="Gardées en brouillon">{p.drafted30d}</Line>
          <Line label="Brouillons repris">{p.resumed30d}</Line>
          <Line label="Menées au bout">{completionLabel(p.started30d, p.saved30d)}</Line>
        </div>
      </Section>

      <Section title="Réglages choisis" help="« par défaut » : la personne n’a jamais touché à ce réglage, l’app applique sa valeur de départ.">
        <div className={group}>
          <Line label="Mode">{modeLabel(s.mode)}{!s.modeChosen && ' (par défaut)'}</Line>
          <Line label="RPE">{rpeLabel(s.rpe)}{!s.rpeChosen && ' (par défaut)'}</Line>
          <Line label="Exercices en Force">{p.forceExercises?.length ? p.forceExercises.length : 'aucun choisi'}</Line>
          {(p.forceExercises ?? []).map((x) => <p key={x} className="py-2 pl-8 pr-4 text-foreground">{cleanName(x)}</p>)}
        </div>
      </Section>

      <Section title="Programmes" help="Séances faites avec chaque programme : depuis toujours, et sur les 30 derniers jours.">
        <div className={group}>
          {p.programs.length === 0 ? <p className="px-4 py-2.5 text-muted-foreground">Aucune séance.</p> : p.programs.map((g) => (
            <Line key={g.name} label={g.name}>{plural(g.total, 'séance')} · {g.last30} sur 30 j</Line>
          ))}
        </div>
      </Section>

      <Section title="Exercices les plus faits · 30 jours" help="Séries faites, et RPE moyen quand il a été noté (sur 10).">
        <div className={group}>
          {p.exercises30d.length === 0 ? <p className="px-4 py-2.5 text-muted-foreground">Aucun exercice sur 30 jours.</p> : p.exercises30d.map((e) => (
            <Line key={e.name} label={cleanName(e.name)}>{plural(e.sets, 'série')}{e.rpe != null && ` · RPE ${e.rpe}`}</Line>
          ))}
        </div>
      </Section>

      <Section title="Onglets ouverts · 30 jours" help="Nombre de fois où la personne est allée sur chaque onglet. Depuis le 21 décembre, l’onglet affiché au lancement n’est plus compté (avant, Séance était gonflé).">
        <div className={group}>
          {TABS.map((t) => <BarLine key={t.value} label={t.label} value={`${p.tabs30d[t.value] ?? 0} fois (${pct(p.tabs30d[t.value] ?? 0, tabsTotal)})`} ratio={tabsTotal ? (p.tabs30d[t.value] ?? 0) / tabsTotal : 0} />)}
        </div>
      </Section>

      <Section title="Autres écrans · 30 jours" help="Écrans ouverts depuis un onglet : récap de fin de séance, historique d’un exercice, détail d’une séance passée… (noté depuis le 21 décembre).">
        <div className={group}>
          {Object.keys(p.screens30d).length === 0 ? <p className="px-4 py-2.5 text-muted-foreground">Rien de noté.</p>
            : Object.entries(p.screens30d).sort((a, b) => b[1] - a[1]).map(([k, n]) => <Line key={k} label={SCREEN_LABELS[k] ?? k}>{`${n} fois`}</Line>)}
        </div>
      </Section>

      <Section title="Fonctions utilisées · 30 jours" help="Lues dans chaque séance enregistrée (échauffement, méthodes, RPE, superset…) ou notées au moment où la fonction sert (chrono de repos : une fois par lancement de l’app, Conseil, pesée, export, Amis…). Noté depuis le 21 décembre.">
        <div className={group}>
          {p.features30d.length === 0 ? <p className="px-4 py-2.5 text-muted-foreground">Rien de noté.</p>
            : p.features30d.map((f) => <Line key={`${f.name}-${f.detail}`} label={featureLabel(f.name, f.detail)}>{`${f.count} fois`}</Line>)}
        </div>
      </Section>

      <details className="glass-card overflow-hidden text-xs">
        <summary className="touch-target flex cursor-pointer items-center px-4 text-sm text-foreground">Compte et sauvegarde</summary>
        <div className="divide-y divide-border border-t border-border">
          <Line label="E-mail">{p.email}</Line>
          <Line label="Version" warn={late}>{p.appVersion ? `v${dv(p.appVersion)}` : 'inconnue'}{late && p.appVersion && ` · en retard (dernière : v${latest})`}</Line>
          <Line label="Sauvegarde" warn={saveStatus(p) === 'à vérifier'}>{saveStatus(p)}</Line>
          <Line label="Dernière sauvegarde">{formatWhen(p.lastSyncAt)}</Line>
        </div>
      </details>
    </div>
  );
}

// ---------- page principale ----------

export default function AdminSpace({ users, data, errors, onBack, who, onWho }: Props) {
  const [demo, setDemo] = useState(false);
  const [filters, setFilters] = useState<AdminFilters>(NO_FILTERS);
  // Fiche ouverte : la liste reste en place, cachée. En revenant, on la retrouve là où on avait touché.
  const pageRef = useRef<HTMLDivElement>(null);
  const scrolled = useRef<[Element, number][]>([]);
  const openPerson = (userId: string) => {
    scrolled.current = [];
    let scroller: Element | null = null;
    let page: HTMLElement | null = pageRef.current; // toute la page, juste sous la zone qui défile
    for (let el = pageRef.current?.parentElement; el; el = el.parentElement) {
      if (!scroller && /auto|scroll/.test(getComputedStyle(el).overflowY)) scroller = el;
      if (!scroller) page = el;
      if (el.scrollTop) scrolled.current.push([el, el.scrollTop]);
    }
    // Copie montrée sous la fiche pendant le balayage.
    if (scroller && page) rememberScreen('admin:people', page);
    onWho(userId);
  };

  const today = data?.today ?? todayIso();
  const people = demo ? demoPeople(today) : data ? data.people : users.map(personFromUser);
  const all = sortByActivity(people.map((p) => summarize(p, today)));
  const shown = applyFilters(all, filters, today);
  const rows = sortByLastOpen(shown);
  const now = Date.now();
  const g = groupStats(shown);
  const everyone = groupStats(all);
  const latest = latestVersion(people.map((p) => p.appVersion));
  const behind = people.filter((p) => !!p.appVersion && isOutdated(p.appVersion, latest));
  const unknownVersion = people.filter((p) => !p.appVersion).length;
  const toCheck = people.filter((p) => saveStatus(p) === 'à vérifier');
  const joined = signups(people, today);
  const active7 = all.filter((s) => s.daysSinceLast != null && s.daysSinceLast < 7).length;
  const forceNames = everyone.force.map((f) => f.name);
  const set = (k: keyof AdminFilters) => (e: React.ChangeEvent<HTMLSelectElement>) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const nFilters = activeFilterCount(filters);
  const of = (n: number) => `${n} sur ${g.people} (${pct(n, g.people)})`;
  const tabViews = g.tabs.reduce((a, t) => a + t.views, 0);

  const listRef = useRef<HTMLDivElement>(null);
  // Toucher une tuile : ses personnes s'affichent dans la liste (les autres filtres sont remis à zéro).
  const pick = (f: Partial<AdminFilters>) => {
    const next = { ...NO_FILTERS, ...f };
    const same = JSON.stringify(next) === JSON.stringify(filters);
    setFilters(same ? NO_FILTERS : next);
    if (!same) requestAnimationFrame(() => listRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
  };
  const on = (f: Partial<AdminFilters>) => JSON.stringify({ ...NO_FILTERS, ...f }) === JSON.stringify(filters);
  // Toucher une tuile ouvre une pop-up : qui est derrière le chiffre, et pourquoi. De là, une fiche ou le filtre de la page.
  const [popup, setPopup] = useState<{ kind: TileKind | 'version'; f: Partial<AdminFilters>; n: number | string; title: string; sub?: ReactNode } | null>(null);
  const Tile = ({ kind, f, n, color, label, sub, className = '' }: { kind: TileKind | 'version'; f: Partial<AdminFilters>; n: number | string; color: string; label: string; sub?: ReactNode; className?: string }) => (
    <button type="button" aria-haspopup="dialog" aria-pressed={Object.keys(f).length > 0 && on(f)} onClick={() => setPopup({ kind, f, n, title: `${n} ${label}`, sub })} className={`${tileBtn} ${className} ${Object.keys(f).length > 0 && on(f) ? tileOn : ''}`}>
      <span className={`${tileNumber} ${color}`}>{n}</span>{label}{sub && <><br /><span className="text-[11px]">{sub}</span></>}
      <span className="mt-1 block text-[11px] text-accent-blue">Voir qui ›</span>
    </button>
  );
  // Version de chacun : les retards d'abord, puis les versions inconnues, puis les personnes à jour.
  const versionRank = (p: AdminPerson) => (behind.includes(p) ? 0 : !p.appVersion ? 1 : 2);
  const versionRows = () => [...all].sort((a, b) => versionRank(a.person) - versionRank(b.person)).map((s) => ({
    s, detail: !s.person.appVersion ? 'version inconnue (app jamais ouverte avec le compte)' : `v${dv(s.person.appVersion)} · ${behind.includes(s.person) ? 'en retard' : 'à jour'}`,
  }));
  const popupRows = !popup ? [] : popup.kind === 'version' ? versionRows() : tileRows(popup.kind, all, today);
  const tileDialog = popup && (
    <Dialog open onOpenChange={(open) => { if (!open) setPopup(null); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{popup.title}</DialogTitle>
          <DialogDescription>{popup.sub ?? 'Touche une personne pour voir sa fiche.'}</DialogDescription>
        </DialogHeader>
        <ul className={group} aria-label="Personnes de la tuile">
          {popupRows.length === 0 && <li className="px-4 py-3 text-muted-foreground">Personne pour l’instant.</li>}
          {popupRows.map(({ s, detail }) => (
            <li key={s.person.userId}>
              <button type="button" onClick={() => { setPopup(null); openPerson(s.person.userId); }} className="touch-target flex w-full items-center gap-3 px-4 py-2.5 text-left">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2"><span className="truncate text-sm font-semibold text-foreground">{s.person.pseudo}</span><Pill segment={s.segment} /></span>
                  <span className="mt-0.5 block text-muted-foreground">{detail}</span>
                </span>
                <span aria-hidden="true" className="text-muted-foreground">›</span>
              </button>
            </li>
          ))}
        </ul>
        {Object.keys(popup.f).length > 0 && popupRows.length > 0 && (
          <button type="button" className={`${linkBtn} self-start`} onClick={() => { const f = popup.f; setPopup(null); if (!on(f)) pick(f); }}>
            Filtrer toute la page sur ces personnes
          </button>
        )}
      </DialogContent>
    </Dialog>
  );

  const selected = who ? all.find((s) => s.person.userId === who) : null;
  const cardOpen = !!selected;
  useLayoutEffect(() => {
    if (cardOpen) return;
    for (const [el, top] of scrolled.current) el.scrollTop = top;
    scrolled.current = [];
  }, [cardOpen]);

  return (
    <>
      {selected && <PersonCard s={selected} latest={latest} onClose={() => onWho(null)} />}
      <div ref={pageRef} className="flex flex-col gap-4" style={cardOpen ? { display: 'none' } : undefined}>
      {tileDialog}
      <p className={helpText}>Comment tes amis utilisent l’app. Les chiffres portent sur les 30 derniers jours, sauf mention contraire.</p>
      {demo && <p className="px-1 text-xs text-warning">Exemple avec des personnes fictives : rien de réel ici.</p>}
      {!data && !demo && <p className="px-1 text-xs text-warning">Détails indisponibles pour l’instant : seule la liste des inscrits est affichée.</p>}

      <details className="glass-card overflow-hidden text-xs">
        <summary className="touch-target flex cursor-pointer items-center px-4 text-sm text-foreground">ⓘ Comment lire cette page</summary>
        <div className="flex flex-col gap-2 border-t border-border px-4 py-3 leading-snug text-muted-foreground">
          <p>Chaque personne reçoit un statut, calculé à partir de ses séances :</p>
          {SEGMENTS.map((x) => <p key={x.value}><span className="text-foreground">{x.label}</span> : {x.help}.</p>)}
          <p>« Croiser » filtre toute la page : par exemple « Mode Simple » + « a ouvert Stats » montre seulement ces personnes, et les répartitions se recalculent pour elles.</p>
          <p>Touche une personne pour voir sa fiche complète.</p>
        </div>
      </details>

      <Section title="En un coup d’œil" label="En un coup d’œil">
        <div className="grid grid-cols-2 gap-3">
          <Tile kind="active7" f={{ quick: 'active7' }} n={active7} color="text-accent-blue" label="actifs cette semaine" sub={`au moins une séance sur 7 jours, sur ${all.length}`} />
          <Tile kind="regulier" f={{ segment: 'regulier' }} n={everyone.segments.find((x) => x.value === 'regulier')!.count} color="text-success" label="réguliers" sub="3 semaines actives sur 4" />
          <Tile kind="decroche" f={{ segment: 'decroche' }} n={everyone.segments.find((x) => x.value === 'decroche')!.count} color={everyone.segments.find((x) => x.value === 'decroche')!.count ? 'text-warning' : 'text-success'} label="décrochent" sub="rien depuis 14 jours ou plus" />
          <Tile kind="active30" f={{ quick: 'active30' }} n={everyone.sessions30d} color="text-accent-blue" label="séances sur 30 jours" sub={<>30 jours d’avant : {everyone.sessionsPrev30d} <Trend now={everyone.sessions30d} before={everyone.sessionsPrev30d} /> · {plural(all.filter((x) => x.sessions30d > 0).length, 'personne')}</>} />
          <Tile kind="version" f={{}} className="col-span-2" n={`${people.length - behind.length - unknownVersion}/${people.length}`} color={behind.length + unknownVersion ? 'text-warning' : 'text-success'} label="sur la dernière version"
            sub={latest ? `v${dv(latest)}${behind.length ? ` · ${behind.length} en retard` : ''}${unknownVersion ? ` · ${unknownVersion} inconnue${unknownVersion > 1 ? 's' : ''}` : ''}` : 'aucune version connue'} />
        </div>
        {(toCheck.length > 0 || (errors?.total30d ?? 0) > 0) && (
          <p className="px-1 text-xs text-warning">
            {[toCheck.length > 0 && `${plural(toCheck.length, 'sauvegarde')} à vérifier`, (errors?.total30d ?? 0) > 0 && plural(errors!.total30d, 'erreur') + ' sur 30 jours'].filter(Boolean).join(' · ')} : détail tout en bas.
          </p>
        )}
      </Section>

      <Section title="Nouveaux inscrits" label="Nouveaux inscrits">
        <div className="grid grid-cols-3 gap-2">
          <Tile kind="joinedWeek" f={{ quick: 'joinedWeek' }} n={joined.week} color="text-accent-blue" label="cette semaine" sub="depuis lundi" />
          <Tile kind="joinedMonth" f={{ quick: 'joinedMonth' }} n={joined.month} color="text-accent-blue" label="ce mois-ci" />
          <Tile kind="all" f={{}} n={joined.total} color="text-accent-blue" label="au total" />
        </div>
      </Section>

      <Section title="Croiser" help="Choisis un ou plusieurs critères : la liste et les répartitions en dessous ne montrent plus que ces personnes.">
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">Statut
            <select aria-label="Statut" value={filters.segment} onChange={set('segment')} className={selectCls}>
              <option value="all">Tous</option>{SEGMENTS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">Mode
            <select aria-label="Mode" value={filters.mode} onChange={set('mode')} className={selectCls}>
              <option value="all">Tous</option><option value="simple">Simple</option><option value="complete">Complet</option><option value="unset">Jamais choisi</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">A ouvert l’onglet
            <select aria-label="Onglet ouvert" value={filters.tab} onChange={set('tab')} className={selectCls}>
              <option value="all">Peu importe</option>{TABS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">RPE
            <select aria-label="RPE" value={filters.rpe} onChange={set('rpe')} className={selectCls}>
              <option value="all">Tous</option>{RPE_LEVELS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label className="col-span-2 flex flex-col gap-1 text-[11px] text-muted-foreground">Exercice en Force
            <select aria-label="Exercice en Force" value={filters.force} onChange={set('force')} className={selectCls}>
              <option value="all">Peu importe</option>{forceNames.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
        {filters.quick !== 'all' && (
          <p className="flex items-center justify-between gap-3 rounded-xl border border-accent-blue/60 bg-accent-blue/10 px-3 py-2 text-xs text-foreground">
            <span>Tuile choisie : {QUICK_LABELS[filters.quick]}</span>
            <button type="button" className={linkBtn} onClick={() => setFilters((f) => ({ ...f, quick: 'all' }))} aria-label="Retirer le filtre de la tuile">✕</button>
          </p>
        )}
        <p className="flex items-center justify-between gap-3 px-1 text-xs text-muted-foreground">
          <span>{nFilters === 0 ? `Tout le monde : ${plural(all.length, 'personne')}` : `${plural(shown.length, 'personne')} sur ${all.length} correspond${shown.length > 1 ? 'ent' : ''}`}</span>
          {nFilters > 0 && <button type="button" className={linkBtn} onClick={() => setFilters(NO_FILTERS)}>Effacer les filtres</button>}
        </p>
      </Section>

      <div ref={listRef} className="scroll-mt-4" />
      <Section title={nFilters ? 'Personnes choisies' : 'Tout le monde'} label="Personnes" help="Triés par dernière ouverture de l’app, la plus récente en haut. Les petites barres : séances par semaine sur 8 semaines. Touche une personne pour sa fiche.">
        {nFilters > 0 && (
          <p className="flex items-center justify-between gap-3 px-1 text-xs text-muted-foreground">
            <span>{plural(shown.length, 'personne')} sur {all.length}{filters.quick !== 'all' ? ` · ${QUICK_LABELS[filters.quick]}` : ''}{filters.segment !== 'all' ? ` · ${segmentLabel(filters.segment)}` : ''}</span>
            <button type="button" className={linkBtn} onClick={() => setFilters(NO_FILTERS)}>Voir tout le monde</button>
          </p>
        )}
        <ul className={group}>
          {shown.length === 0 && <li className="px-4 py-3 text-muted-foreground">Personne ne correspond.</li>}
          {rows.map((s) => (
            <li key={s.person.userId}>
              <button type="button" onClick={() => openPerson(s.person.userId)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2"><span className="truncate text-sm font-semibold text-foreground">{s.person.pseudo}</span><Pill segment={s.segment} /></span>
                  <span className="mt-0.5 block text-foreground">{s.person.lastSeenAt ? `App ouverte ${openedAgo(s.person.lastSeenAt, now)}` : 'Aucune ouverture notée'}</span>
                  <span className="block text-muted-foreground">
                    {s.lastSession ? `dernière séance ${agoDays(s.daysSinceLast)}` : s.person.sessionsTotal > 0 ? 'dernière séance il y a plus de 4 mois' : 'aucune séance'} · {s.sessions30d} sur 30 j <Trend now={s.sessions30d} before={s.sessionsPrev30d} />
                  </span>
                  <span className="block text-muted-foreground">{modeLabel(s.mode)}{!s.modeChosen && ' (défaut)'} · {plural(s.person.opens30d, 'ouverture')} sur 30 j · <span className={isOutdated(s.person.appVersion, latest) && s.person.appVersion ? 'text-warning' : ''}>{s.person.appVersion ? `v${dv(s.person.appVersion)}` : 'version ?'}</span></span>
                </span>
                <WeekBars weeks={s.weeks8} />
                <span aria-hidden="true" className="text-muted-foreground">›</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>

      {g.people > 0 && (
        <Section title={nFilters ? 'Répartition · personnes filtrées' : 'Répartition'} label="Répartition" help={`Calculée sur ${plural(g.people, 'personne')}${nFilters ? ' (celles qui correspondent aux filtres)' : ''}.`}>
          <h3 className={sectionTitle}>Statut</h3>
          <div className={group}>{g.segments.map((x) => <BarLine key={x.value} label={x.label} value={of(x.count)} ratio={x.count / g.people} color={SEG_COLOR[x.value]} />)}</div>

          <h3 className={sectionTitle}>Mode</h3>
          <div className={group}>{g.modes.map((m) => <BarLine key={m.label} label={m.label} value={of(m.count)} ratio={m.count / g.people} />)}</div>

          <h3 className={sectionTitle}>RPE</h3>
          <p className={helpText}>Le réglage « Noter l’effort ». Sans choix, Simple = aucun RPE, Complet = Force : chaque série.</p>
          <div className={group}>{g.rpe.map((r) => <BarLine key={r.value} label={r.label} value={`${of(r.count)}${r.count ? ` · ${r.chosen} l’ont choisi` : ''}`} ratio={r.count / g.people} />)}</div>

          <h3 className={sectionTitle}>Onglets ouverts · 30 jours</h3>
          <p className={helpText}>Combien de personnes ont ouvert chaque onglet au moins une fois, et le nombre total d’ouvertures.</p>
          <div className={group}>{g.tabs.map((t) => <BarLine key={t.value} label={t.label} value={`${of(t.people)} · ${t.views} fois (${pct(t.views, tabViews)} des onglets)`} ratio={t.people / g.people} />)}</div>

          {g.screens.length > 0 && (<>
            <h3 className={sectionTitle}>Autres écrans · 30 jours</h3>
            <div className={group}>{g.screens.map((x) => <BarLine key={x.value} label={SCREEN_LABELS[x.value] ?? x.value} value={`${of(x.people)} · ${x.views} fois`} ratio={x.people / g.people} />)}</div>
          </>)}

          {g.features.length > 0 && (<>
            <h3 className={sectionTitle}>Fonctions utilisées · 30 jours</h3>
            <p className={helpText}>Combien de personnes ont utilisé chaque fonction au moins une fois, et combien de fois en tout.</p>
            <div className={group}>{g.features.map((f) => <BarLine key={`${f.name}-${f.detail}`} label={featureLabel(f.name, f.detail)} value={`${of(f.people)} · ${f.count} fois`} ratio={f.people / g.people} />)}</div>
          </>)}

          <h3 className={sectionTitle}>Exercices en Force</h3>
          <p className={helpText}>Exercices que chacun a mis en Force dans ses réglages (records et RPE à chaque série).</p>
          <div className={group}>
            {g.force.length === 0 ? <p className="px-4 py-2.5 text-muted-foreground">Aucun.</p> : g.force.map((f) => <BarLine key={f.name} label={f.name} value={of(f.people)} ratio={f.people / g.people} />)}
          </div>

          <h3 className={sectionTitle}>Exercices les plus faits · 30 jours</h3>
          <p className={helpText}>Séries faites, nombre de personnes, et RPE moyen quand il a été noté.</p>
          <div className={group}>
            {g.exercises.length === 0 ? <p className="px-4 py-2.5 text-muted-foreground">Aucun.</p> : g.exercises.map((e) => (
              <BarLine key={e.name} label={e.name} value={`${plural(e.sets, 'série')} · ${e.people} pers.${e.rpe != null ? ` · RPE ${e.rpe}` : ''}`} ratio={e.sets / g.exercises[0].sets} />
            ))}
          </div>

          <h3 className={sectionTitle}>Moyennes par personne · 30 jours</h3>
          <div className={group}>
            <Line label="Séances">{g.avgSessions30d ?? '—'}</Line>
            <Line label="Ouvertures de l’app">{g.avgOpens30d ?? '—'}</Line>
            <Line label="Jours avec l’app ouverte">{g.avgActiveDays30d ?? '—'}</Line>
            <Line label="Durée d’une séance">{g.avgMinutes != null ? `${Math.round(g.avgMinutes)} min` : '—'}</Line>
            <Line label="Séries par séance">{g.avgSets ?? '—'}</Line>
            <Line label="Séances menées au bout" warn={g.abandoned30d + g.unfinished30d > 0} help={`Commencées puis enregistrées. Abandonnées : ${g.abandoned30d} ; sans suite (ni enregistrées, ni abandonnées, ni en brouillon dans les 6 heures) : ${g.unfinished30d}.`}>{completionLabel(g.started30d, g.saved30d)}</Line>
          </div>
        </Section>
      )}


      <details className="glass-card overflow-hidden text-xs" aria-label="Technique">
        <summary className="touch-target flex cursor-pointer items-center px-4 text-sm text-foreground">Sauvegardes et erreurs en détail{(toCheck.length > 0 || (errors?.total30d ?? 0) > 0) && <span className="ml-2 text-warning">●</span>}</summary>
        <div className="flex flex-col gap-3 border-t border-border px-1 py-3">
          <h3 className={sectionTitle}>Sauvegardes</h3>
          <p className={helpText}>« à vérifier » : le compte a moins de séances que le téléphone n’en annonçait.</p>
          <div className={group}>{people.map((p) => <Line key={p.userId} label={p.pseudo} warn={saveStatus(p) === 'à vérifier'}>{saveStatus(p)} · {formatDay(p.lastSyncAt)}</Line>)}</div>
          <section aria-label="Erreurs" className="flex flex-col gap-2">
            <h3 className={sectionTitle}>Erreurs · 30 derniers jours</h3>
            {!errors ? <p className={helpText}>Journal indisponible.</p> : errors.total30d === 0 ? <p className={helpText}>Aucune erreur enregistrée.</p> : (
              <div className={group}>
                {errors.groups.map((e) => (
                  <div key={e.message} className="flex flex-col gap-1 px-4 py-3">
                    <p className="break-words font-medium text-foreground">{e.message}</p>
                    <p className="text-muted-foreground">{e.times} fois · {e.people.join(', ')} · dernière : {formatWhen(e.lastSeen)}{e.versions.length > 0 && ` · v${e.versions.map(dv).join(', v')}`}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </details>

      <button type="button" className={`${linkBtn} self-start px-1`} onClick={() => { setDemo((v) => !v); setFilters(NO_FILTERS); onWho(null); }}>
        {demo ? 'Revenir aux vraies données' : 'Voir un exemple avec de faux logs'}
      </button>
      <button type="button" className={linkBtn} onClick={onBack}>Retour</button>
      </div>
    </>
  );
}
