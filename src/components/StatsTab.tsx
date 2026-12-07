import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppData, SessionLog } from '@/lib/types';
import { resolveSetVariantName, splitEquipmentVariant, isBodyweightOptionalExercise, foldAccents, formatWeightDisplay } from '@/lib/exerciseNormalize';
import { resolveBodyWeightAtDate, computeEffectiveLoadAtOneRep, computeBodyweightAdjustedE1RM, trueOneRepMaxDisplayWeight } from '@/lib/tonnage';
import { FORCE_ELIGIBLE_MOVEMENTS, ForceEligibleMovement } from '@/lib/strengthStandards';
import { isSimpleMode } from '@/lib/experienceMode';
import { Trophy, Scale, Crown, ChevronDown, Search, X, Dumbbell } from 'lucide-react';
import ExerciseHistory from './ExerciseHistory';
import RememberedScreen from './RememberedScreen';
import { clearRevealed, rememberScreen } from '@/lib/screenMemory';
import SessionDetailView from './SessionDetailView';
import { parseDecimalInput } from '@/lib/decimalInput';
import SignedWeightInput from './SignedWeightInput';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import ForceSection from './stats/ForceSection';
import VolumeSection from './stats/VolumeSection';
import CardioSection from './stats/CardioSection';
import RegularitySection from './stats/RegularitySection';
import { Ratio, Tile, Tiles } from './stats/StatsUi';
import { averageGain, forceHistory, goalWeeks, isForceSet, newRecords, olderRecords, Period, recentBests, shortDate, todayIso, weekCounts } from '@/lib/statsPage';

interface StatsTabProps {
  data: AppData;
  onUpdateSession: (updated: SessionLog) => void;
  onDeleteSession?: (sessionId: string) => void;
  onUpdateData: (partial: Partial<AppData>) => void;
}

type PR = { name: string; e1rm: number; weight: number; reps: number; date: string };
const daysAgo = (dateStr: string) => {
  const d = new Date(dateStr + 'T00:00:00');
  const diff = Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24));
  return diff;
};

const formatHM = (minsRaw: number) => {
  if (!minsRaw || minsRaw <= 0) return '0min';
  // Cardio's durationMinutes is a float (min + sec/60) — rounded here so a session
  // mixing strength (whole minutes) and cardio doesn't produce "1h32.5".
  const mins = Math.round(minsRaw);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}`;
};

const signedKg = (kg: number) => `${kg > 0 ? '+' : ''}${(Math.round(kg * 10) / 10).toLocaleString('fr-FR')} kg`;
const gainTone = (kg: number) => (Math.round(kg * 10) > 0 ? 'text-success' : Math.round(kg * 10) < 0 ? 'text-destructive' : 'text-muted-foreground');

const ago = (date: string, unit = 'j') => {
  const n = daysAgo(date);
  return n <= 0 ? "aujourd'hui" : `il y a ${n} ${unit === 'jours' && n === 1 ? 'jour' : unit}`;
};

type StatsView = 'Force' | 'Volume' | 'Cardio' | 'Régularité';

const StatsTab = ({ data, onUpdateSession, onDeleteSession, onUpdateData }: StatsTabProps) => {
  const [tab, setTab] = useState<StatsView | null>(null);
  const [period, setPeriod] = useState<Period>('month');
  const [gainOpen, setGainOpen] = useState(false);
  const [allRecords, setAllRecords] = useState(false);
  const [jumpToRecords, setJumpToRecords] = useState(false);
  const recordsWall = useRef<HTMLDivElement>(null);
  // La case « Nouveaux records » mène au mur : on attend que l'onglet Volume soit affiché.
  useEffect(() => {
    if (!jumpToRecords) return;
    recordsWall.current?.scrollIntoView?.({ block: 'start' });
    setJumpToRecords(false);
  }, [jumpToRecords]);
  const [openRecord, setOpenRecord] = useState<string | null>(null);
  const [historyExercise, setHistoryExercise] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [viewingSession, setViewingSession] = useState<SessionLog | null>(null);

  // Une fiche ouverte recouvre la page sans la détruire : au retour, tout est resté comme
  // on l'a laissé (point choisi, listes dépliées) et on reprend au même endroit.
  const covered = !!(viewingSession || historyExercise);
  const [still, setStill] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const leftAt = useRef<number | null>(null);
  const leavePage = () => {
    if (covered) return;
    leftAt.current = window.scrollY;
    setStill(true);
    const page = pageRef.current?.firstElementChild;
    if (page) rememberScreen('stats:main', page as HTMLElement); // montrée sous la fiche qu'on glisse
  };
  const openExercise = (name: string) => { leavePage(); setHistoryExercise(name); };
  const openSession = (s: SessionLog) => { leavePage(); setViewingSession(s); };
  useLayoutEffect(() => {
    if (covered || leftAt.current === null) return;
    clearRevealed();
    window.scrollTo(0, leftAt.current);
  }, [covered]);

  // Every distinct PARENT movement ever logged, regardless of weight (so bodyweight-only
  // tractions/dips are searchable too) — the candidate list for "rechercher un exercice".
  // Deliberately the equipment-agnostic base name (splitEquipmentVariant(...).base), not
  // resolveSetVariantName's per-variant label — searching/browsing should surface one
  // entry per movement ("Développé couché"), not a separate entry per equipment variant
  // ("Développé couché Haltères", "... Machine"...); ExerciseHistory already groups every
  // variant under whichever name it's given (see its own `base` derivation), so passing
  // the parent name in still lands on the full breakdown.
  const allLoggedExerciseNames = useMemo(() => {
    const set = new Set<string>();
    data.sessions.forEach(session => session.sets.forEach(s => set.add(splitEquipmentVariant(s.exerciseName).base)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data.sessions]);

  // Empty query -> the full alphabetical list (already sorted above) so she can browse
  // rather than type; a non-empty query folds accents on both sides ("developpe" must
  // find "développé") and caps suggestions at 8 to keep the dropdown short.
  const searchResults = useMemo(() => {
    const q = foldAccents(exerciseSearch.trim());
    if (!q) return allLoggedExerciseNames;
    return allLoggedExerciseNames.filter(n => foldAccents(n).includes(q)).slice(0, 8);
  }, [allLoggedExerciseNames, exerciseSearch]);

  // « Records Force » : meilleur 1RM estimé par mouvement, à la barre ou lesté (isForceSet).
  const prByBaseMovement = useMemo(() => {
    const map: Record<string, PR> = {};
    data.sessions.forEach(session => {
      const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, session.date);
      session.sets
        .filter(s => s.completed && !s.failed && !s.isWarmup && !s.timed && s.reps > 0 && (s.weight > 0 || isBodyweightOptionalExercise(s.exerciseName)))
        .forEach(s => {
          const base = splitEquipmentVariant(s.exerciseName).base;
          if (!isForceSet(s, base)) return;
          const e1rm = computeBodyweightAdjustedE1RM(s, bw);
          if (!map[base] || e1rm > map[base].e1rm) {
            map[base] = { name: base, e1rm, weight: s.weight, reps: s.reps, date: session.date };
          }
        });
    });
    return map;
  }, [data.sessions, data.bodyWeightLogs]);

  // data.forceExercises (Réglages) in a stable display order: the 6 eligible movements
  // first (canonical order), then any custom "Autre" entry in whatever order it was added.
  const trackedMovements = useMemo(() => {
    const list = data.forceExercises ?? [];
    const canonical = FORCE_ELIGIBLE_MOVEMENTS.filter(m => list.includes(m));
    const custom = list.filter(m => !FORCE_ELIGIBLE_MOVEMENTS.some(fm => fm === m));
    return [...canonical, ...custom];
  }, [data.forceExercises]);

  // Most recent tested (not estimated) 1RM per movement name, for the small "Vrai 1RM"
  // label under each Records Force row.
  const latestTrueOneRMByName = useMemo(() => {
    const map: Record<string, { weight: number; date: string }> = {};
    (data.trueOneRepMaxes || []).forEach(t => {
      if (!map[t.exerciseName] || t.date > map[t.exerciseName].date) {
        map[t.exerciseName] = { weight: t.weight, date: t.date };
      }
    });
    return map;
  }, [data.trueOneRepMaxes]);

  // "+ vrai 1RM" shortcut from a Record card — same entry as ExerciseHistory's, just
  // reachable without drilling into that exercise's history first. Only offered for the 5
  // standard barbell/bodyweight lifts (see isForceFocusExercise/STANDARD_MOVEMENTS) —
  // trueOneRepMaxes only has meaning for those.
  const [addTrueOneRMFor, setAddTrueOneRMFor] = useState<string | null>(null);
  const [addTrueOneRMDraft, setAddTrueOneRMDraft] = useState({ date: new Date().toISOString().split('T')[0], weight: '' });

  const latestBodyWeight = (data.bodyWeightLogs || []).sort((a, b) => b.date.localeCompare(a.date))[0];

  const noData = data.sessions.length === 0 && !data.cardioSessions?.length;
  const simple = isSimpleMode(data);
  const views: StatsView[] = simple ? ['Volume', 'Cardio', 'Régularité'] : ['Force', 'Volume', 'Cardio', 'Régularité'];
  const view = tab && views.includes(tab) ? tab : views[0];
  const today = todayIso();
  const recordList = newRecords(data, today);
  const olderPRs = olderRecords(data, today);
  const records = recordList?.length ?? null;
  const histories = trackedMovements.map(name => ({ name, points: forceHistory(data, name, resolveBodyWeightAtDate(data.bodyWeightLogs, today)) }));
  const gain = averageGain(histories.map(h => h.points), today);
  const gainRows = histories.flatMap(({ name, points }) => {
    const b = recentBests(points, today);
    return b ? [{ name, ...b, kg: b.to.value - b.from.value }] : [];
  });
  // Résumé : les objectifs de la semaine (lundi à dimanche) et les semaines tenues d'affilée.
  const week = weekCounts(data, today);
  const cardioGoal = data.cardioWeeklyGoal ?? 2; // 0 = pas d'objectif cardio, choix volontaire
  const weeks = goalWeeks(data, 'month', today);

  // Un record porte le nom de sa variante (« … Haltères · unilatéral ») : l'historique, lui,
  // se retrouve par le nom enregistré dans la série.
  const openVariantHistory = (variant: string) => {
    const set = data.sessions.flatMap(s => s.sets).find(s => resolveSetVariantName(s) === variant);
    openExercise(splitEquipmentVariant(set?.exerciseName ?? variant).base);
  };

  const sheet = viewingSession ? (
    <SessionDetailView
      session={viewingSession}
      data={data}
      onClose={() => setViewingSession(null)}
      onUpdate={(updated) => { onUpdateSession(updated); setViewingSession(null); }}
      onDelete={(sessionId) => { onDeleteSession?.(sessionId); setViewingSession(null); }}
    />
  ) : historyExercise ? (
    <ExerciseHistory exerciseName={historyExercise} data={data} onUpdateData={onUpdateData} onClose={() => setHistoryExercise(null)} under="stats:main" />
  ) : null;

  return (
    <>
    {sheet}
    <div ref={pageRef} hidden={covered} data-still={still || undefined}>
    <RememberedScreen id="stats:main" className={`px-4 pt-screen pb-24 ${leftAt.current === null ? 'animate-tab-fade' : ''}`}>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-foreground">Statistiques</h1>
        <button
          onClick={() => { setSearchOpen(v => !v); if (searchOpen) setExerciseSearch(''); }}
          className="min-h-11 min-w-11 flex items-center justify-center text-muted-foreground active:text-primary"
          aria-label="Rechercher un exercice"
          aria-pressed={searchOpen}
        >
          {searchOpen ? <X size={18} /> : <Search size={18} />}
        </button>
      </div>

      {searchOpen && (
        <div className="glass-card p-3 mb-4">
          <input
            autoFocus
            value={exerciseSearch}
            onChange={e => setExerciseSearch(e.target.value)}
            placeholder="Rechercher un exercice..."
            className="w-full bg-secondary/50 rounded-lg px-3 py-2 text-sm text-foreground outline-none"
          />
          {searchResults.length > 0 ? (
            <div className="mt-2 space-y-1 max-h-72 overflow-y-auto">
              {searchResults.map(n => (
                <button
                  key={n}
                  onClick={() => openExercise(n)}
                  className="w-full text-left min-h-11 flex items-center px-2 rounded-lg text-sm text-foreground active:bg-secondary/60"
                >
                  {n}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground mt-2 px-2">
              {exerciseSearch.trim() !== '' ? 'Aucun exercice trouvé.' : 'Aucun exercice enregistré pour le moment.'}
            </p>
          )}
        </div>
      )}

      {noData && (
        <div className="glass-card p-4 mb-3 text-center">
          <p className="text-sm text-muted-foreground">Termine ta première séance pour voir tes stats ici !</p>
        </div>
      )}

      <section aria-labelledby="stats-glance" className="glass-card p-3 mb-3">
        <h2 id="stats-glance" className="sr-only">En un coup d'œil</h2>
        <Tiles columns={3}>
          <Tile label="Muscu" value={<Ratio className="text-primary" done={week.strength} goal={data.weeklyGoal} />}
            progress={{ done: week.strength, goal: data.weeklyGoal }} hint="cette semaine" />
          <Tile label="Cardio" value={<Ratio className="text-accent-blue" done={week.cardio} goal={cardioGoal} />}
            progress={{ done: week.cardio, goal: cardioGoal }} progressFill="bg-accent-blue" hint="cette semaine" />
          <Tile label="Semaines d'affilée"
            value={weeks ? <span className="text-primary">{weeks.streak}</span> : '—'}
            hint={weeks ? `meilleure série : ${weeks.best}` : 'aucun objectif défini'} />
        </Tiles>
      </section>

      <Dialog open={gainOpen && !covered} onOpenChange={setGainOpen}>
        <DialogContent
          // Sans ça la croix reçoit la sélection à l'ouverture et garde son contour bleu.
          onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
          className="outline-none max-h-[80vh] w-[calc(100%-2rem)] max-w-sm gap-2 overflow-y-auto rounded-2xl bg-card p-4 [&>button]:right-1 [&>button]:top-1 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center">
          <DialogTitle className="pr-10 text-sm font-bold leading-snug text-foreground">Évolution moyenne des 30 derniers jours</DialogTitle>
          <DialogDescription className="text-[11px]">1RM estimé</DialogDescription>
          <ul className="divide-y divide-border/40">
            {gainRows.map(r => (
              <li key={r.name}>
                <button type="button" onClick={() => openExercise(r.name)}
                  className="flex min-h-14 w-full items-center gap-3 py-2 text-left text-sm text-foreground active:brightness-125">
                  <span className="min-w-0 flex-1">
                    <span className="block">{r.name}</span>
                    <span className="block text-[11px] tabular-nums text-muted-foreground">
                      <span className="whitespace-nowrap"><span className="text-foreground">{formatWeightDisplay(r.from.value, r.name)}</span> ({ago(r.from.date, 'jours')})</span>
                      <span className="block whitespace-nowrap">→ <span className={Math.round(r.kg * 10) === 0 ? 'text-foreground' : gainTone(r.kg)}>{formatWeightDisplay(r.to.value, r.name)}</span> ({ago(r.to.date, 'jours')})</span>
                    </span>
                  </span>
                  <span className={`shrink-0 font-bold tabular-nums ${gainTone(r.kg)}`}>{signedKg(r.kg)}</span>
                  <span aria-hidden className="shrink-0 text-accent-blue">›</span>
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <div role="tablist" aria-label="Rubriques" className="relative mb-3 flex rounded-2xl bg-secondary p-1">
        <span aria-hidden className="absolute bottom-1 left-1 top-1 rounded-xl bg-primary transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={{ width: `calc((100% - 0.5rem) / ${views.length})`, transform: `translateX(${views.indexOf(view) * 100}%)` }} />
        {views.map(v => (
          <button key={v} role="tab" type="button" aria-selected={view === v} onClick={() => { setTab(v); setStill(false); }}
            className={`relative min-h-11 flex-1 rounded-xl px-1 text-xs font-semibold transition-colors duration-200 ${view === v ? 'text-primary-foreground' : 'text-muted-foreground'}`}>
            {v}
          </button>
        ))}
      </div>

      <div key={view} role="tabpanel" aria-label={view} className="stats-enter space-y-3">
        {view === 'Force' && (
          <ForceSection data={data} movements={trackedMovements} onOpenSession={openSession} onOpenExercise={openExercise}
            gainTile={<Tile label="Évolution moyenne"
              value={gain ? <span className={gainTone(gain.kg)}>{signedKg(gain.kg)}</span> : '—'}
              hint={gain ? `30 j · ${gain.count} exo${gain.count > 1 ? 's' : ''} ›` : 'pas encore comparable'}
              onClick={gain ? () => setGainOpen(true) : undefined} />} />
        )}
        {view === 'Volume' && (
          <VolumeSection data={data} today={today} period={period} onPeriod={setPeriod} onOpenSession={openSession}
            recordsTile={<Tile label="Nouveaux records" value={records === null ? '—' : <span className="text-success">{records > 0 ? `+${records}` : '0'}</span>}
              hint={records === null ? 'pas encore de repère' : '30 jours\u00a0›'}
              onClick={records === null ? undefined : () => setJumpToRecords(true)} />} />
        )}
        {view === 'Cardio' && <CardioSection data={data} today={today} />}
        {view === 'Régularité' && (
          <RegularitySection data={data} today={today} period={period} onPeriod={setPeriod} />
        )}
      </div>

      {/* Records Force et poids de corps dans Force ; le mur de tous les exercices dans Volume. */}
      {(view === 'Force' || view === 'Volume') && (
        <div className="mt-3">
      {/* Records Force — movements picked in Réglages ("Exercices en Force"), one neon card
          each, at the very top (above the generic method-PR cards below) since these are the
          ones she deliberately chose to track. Used to also show a second, separately-styled
          "Records Force" list further down whenever a movement had an active training method
          — that duplicated the same movement twice in two different visual styles; this is now
          the only place a Force movement's record shows, always in the same neon style as any
          other Record card. Empty state points back to Réglages instead of just disappearing,
          so the section stays discoverable even after the one-time onboarding nudge is gone. */}
      {view !== 'Force' ? null : trackedMovements.length === 0 ? (
        <div className="glass-card p-4 mb-4">
          <div className="flex items-center gap-2 mb-2">
            <Dumbbell size={16} className="text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">Records Force</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Va dans Réglages choisir les exercices à suivre en Force pour voir leurs 1RM ici.
          </p>
        </div>
      ) : (
        <div className="glass-card record-card px-4 pt-4 pb-1 mb-4">
          <div className="flex items-center gap-2 mb-1">
            <span className="relative inline-flex w-4 h-4 items-center justify-center shrink-0">
              <span className="absolute inset-0 bg-primary/50 rounded-full blur-sm animate-pulse-glow" />
              <Crown size={16} className="relative text-primary" />
            </span>
            <h3 className="text-sm font-semibold text-foreground">Records Force</h3>
          </div>
          <ul className="divide-y divide-border/40">
          {trackedMovements.map(name => {
            const pr = prByBaseMovement[name];
            const trueOneRM = latestTrueOneRMByName[name];
            const open = openRecord === `force-${name}`;
            return (
              <li key={name}>
                <button type="button" aria-expanded={open} onClick={() => setOpenRecord(open ? null : `force-${name}`)}
                  className="flex min-h-14 w-full items-center gap-3 py-2 text-left active:brightness-125">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground">{name}</span>
                    {trueOneRM && (
                      <p className="text-[11px] text-muted-foreground">Vrai 1RM : <strong className="font-semibold text-success">{formatWeightDisplay(trueOneRepMaxDisplayWeight({ ...trueOneRM, exerciseName: name }, data.bodyWeightLogs), name)}</strong></p>
                    )}
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    {pr ? (
                      <>
                        <span className="block text-base font-bold text-foreground">{formatWeightDisplay(pr.e1rm, name)}</span>
                        <span className="block text-[11px] text-muted-foreground">estimé</span>
                      </>
                    ) : <span className="text-[11px] text-muted-foreground">pas encore de série</span>}
                  </span>
                  <ChevronDown size={14} aria-hidden className={`shrink-0 text-accent-blue transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="pb-3">
                    {pr && (
                      <p className="text-xs text-muted-foreground">
                        Meilleure série : <span className="text-sm font-bold text-success">{pr.reps} × {formatWeightDisplay(pr.weight, name)}</span> · {ago(pr.date)}
                      </p>
                    )}
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => openExercise(name)}
                        className="min-h-11 flex-1 rounded-xl text-xs font-semibold btn-secondary-outline">
                        Historique
                      </button>
                      <button type="button" aria-label={`Ajouter un vrai 1RM pour ${name}`}
                        onClick={() => { setAddTrueOneRMDraft({ date: new Date().toISOString().split('T')[0], weight: '' }); setAddTrueOneRMFor(name); }}
                        className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold btn-secondary-outline">
                        <Dumbbell size={12} /> +1RM
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
          </ul>
        </div>
      )}

      {/* Autres exercices : ceux qui suivent une méthode, puis les 5 derniers records. Les
          mouvements Force sont déjà dans la liste ci-dessus. */}
      {view === 'Volume' && (olderPRs.length > 0 || !!recordList?.length) && (
        <div ref={recordsWall} className="glass-card px-4 pt-4 pb-2 mb-4 scroll-mt-4">
          <div className="flex items-center gap-2 mb-1">
            <Trophy size={16} className="text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">Records</h3>
          </div>
          <p className="pt-1 text-[11px] text-muted-foreground">1RM estimé · battus sur les 30 derniers jours</p>
          {!recordList?.length && <p className="py-3 text-xs text-muted-foreground">Aucun record battu sur les 30 derniers jours.</p>}
          <ul aria-label="Nouveaux records" className="divide-y divide-border/40">
            {recordList?.map(r => (
              <li key={r.name}>
                <button type="button" onClick={() => openVariantHistory(r.name)}
                  className="flex min-h-14 w-full items-center gap-3 py-2 text-left active:brightness-125">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-foreground">{r.name}</span>
                    <span className="block text-[11px] text-muted-foreground">{ago(r.date)} · avant {formatWeightDisplay(r.previous, r.name)}</span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className="block text-base font-bold text-foreground">{formatWeightDisplay(r.value, r.name)}</span>
                    <span className="block text-xs font-semibold text-success">{signedKg(r.value - r.previous).replace(',', '.')}</span>
                  </span>
                  <span aria-hidden className="shrink-0 text-accent-blue">›</span>
                </button>
              </li>
            ))}
          </ul>
          {allRecords && (
            <>
              <p className="border-t border-border pt-3 text-[11px] text-muted-foreground">Records plus anciens, toute la période</p>
              <ul aria-label="Records plus anciens" className="divide-y divide-border/40">
                {olderPRs.map(pr => (
                  <li key={pr.name}>
                    <button type="button" onClick={() => openVariantHistory(pr.name)}
                      className="flex min-h-14 w-full items-center gap-3 py-2 text-left active:brightness-125">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-foreground">{pr.name}</span>
                        <span className="block text-[11px] text-muted-foreground">
                          <span className="text-sm font-bold text-success">{pr.reps} × {formatWeightDisplay(pr.weight, pr.name)}</span> · {ago(pr.date)}
                        </span>
                      </span>
                      <span className="shrink-0 text-right tabular-nums">
                        <span className="block text-base font-bold text-foreground">{formatWeightDisplay(pr.value, pr.name)}</span>
                        <span className="block text-[11px] text-muted-foreground">estimé</span>
                      </span>
                      <span aria-hidden className="shrink-0 text-accent-blue">›</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {olderPRs.length > 0 && (
            <button type="button" aria-expanded={allRecords} onClick={() => setAllRecords(v => !v)}
              className="btn-secondary-outline mt-2 min-h-11 w-full rounded-xl text-xs font-semibold">
              {allRecords ? 'Voir moins' : `Voir plus (${olderPRs.length})`}
            </button>
          )}
        </div>
      )}

      {/* Latest body weight */}
      {latestBodyWeight && simple && view === 'Volume' && (
        <div className="glass-card p-4 mb-4 flex items-center gap-3">
          <Scale size={18} className="text-muted-foreground" />
          <div>
            <p className="text-2xl font-bold text-foreground">{latestBodyWeight.weight} kg</p>
            <p className="text-[10px] text-muted-foreground">
              Bodyweight — {new Date(latestBodyWeight.date).toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' })}
            </p>
          </div>
        </div>
      )}

        </div>
      )}

    </RememberedScreen>
    </div>

    {addTrueOneRMFor && (
      <div
        className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in"
        onClick={() => setAddTrueOneRMFor(null)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stats-add-true-1rm-title"
          className="glass-card p-6 max-w-sm w-full"
          onClick={e => e.stopPropagation()}
        >
          <h3 id="stats-add-true-1rm-title" className="text-sm font-bold text-foreground mb-1">Ajouter un vrai 1RM — {addTrueOneRMFor}</h3>
          <p className="text-[11px] text-muted-foreground mb-4">
            {isBodyweightOptionalExercise(addTrueOneRMFor)
              ? 'Poids ajouté (0 = poids de corps, négatif = assisté), comme en séance — pas le total.'
              : 'Charge totale soulevée pour cette unique répétition.'}
          </p>
          <div className="space-y-3 mb-4">
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Date</label>
              <input
                type="date"
                value={addTrueOneRMDraft.date}
                onChange={e => setAddTrueOneRMDraft({ ...addTrueOneRMDraft, date: e.target.value })}
                className="w-full bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Poids (kg)</label>
              <SignedWeightInput
                value={addTrueOneRMDraft.weight}
                onChange={weight => setAddTrueOneRMDraft({ ...addTrueOneRMDraft, weight })}
                signed={isBodyweightOptionalExercise(addTrueOneRMFor)}
              />
            </div>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setAddTrueOneRMFor(null)}
              className="flex-1 bg-secondary text-secondary-foreground font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Annuler
            </button>
            <button
              disabled={parseDecimalInput(addTrueOneRMDraft.weight, { allowNegative: true }) === null}
              onClick={() => {
                const enteredWeight = parseDecimalInput(addTrueOneRMDraft.weight, { allowNegative: true });
                if (enteredWeight === null) return;
                const bodyWeight = resolveBodyWeightAtDate(data.bodyWeightLogs, addTrueOneRMDraft.date);
                const effectiveLoad = computeEffectiveLoadAtOneRep({ weight: enteredWeight, exerciseName: addTrueOneRMFor }, bodyWeight);
                const entry = { id: `true1rm-${Date.now()}`, date: addTrueOneRMDraft.date, exerciseName: addTrueOneRMFor, weight: effectiveLoad };
                onUpdateData({ trueOneRepMaxes: [...(data.trueOneRepMaxes || []), entry] });
                setAddTrueOneRMFor(null);
              }}
              className="flex-1 btn-neon font-medium py-2.5 rounded-xl text-sm touch-target disabled:opacity-40"
            >
              Ajouter
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};

export default StatsTab;
