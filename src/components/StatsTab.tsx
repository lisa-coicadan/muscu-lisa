import { useMemo, useState } from 'react';
import { AppData, SessionLog } from '@/lib/types';
import { resolveSetVariantName, splitEquipmentVariant, isBodyweightOptionalExercise, foldAccents, formatWeightDisplay } from '@/lib/exerciseNormalize';
import { resolveBodyWeightAtDate, computeEffectiveLoadAtOneRep, computeBodyweightAdjustedE1RM, trueOneRepMaxDisplayWeight } from '@/lib/tonnage';
import { FORCE_ELIGIBLE_MOVEMENTS, ForceEligibleMovement } from '@/lib/strengthStandards';
import { isSimpleMode } from '@/lib/experienceMode';
import { Trophy, Scale, Crown, ChevronDown, Search, X, Dumbbell } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine
} from 'recharts';
import RangeButtons, { RangeFilter, rangeWeeks, rangeCutoffDate } from './RangeButtons';
import ExerciseHistory from './ExerciseHistory';
import RememberedScreen from './RememberedScreen';
import SessionDetailView from './SessionDetailView';
import { parseDecimalInput } from '@/lib/decimalInput';
import SignedWeightInput from './SignedWeightInput';
import ForceSection from './stats/ForceSection';
import VolumeSection from './stats/VolumeSection';
import CardioSection from './stats/CardioSection';
import RegularitySection from './stats/RegularitySection';
import { Tile, Tiles } from './stats/StatsUi';
import { inPeriod, newRecords, Period, shortDate, todayIso, weekCounts } from '@/lib/statsPage';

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

const mondayOf = (d: Date): Date => {
  const day = d.getDay();
  const diff = d.getDate() - (day === 0 ? 6 : day - 1);
  const m = new Date(d);
  m.setDate(diff);
  m.setHours(0, 0, 0, 0);
  return m;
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

// 1 mois = 4 semaines pile (pas de semaine coupée) ; 3 mois ≈ 13 semaines ; 6 mois ≈ 26.
const rangeMonths = (range: RangeFilter): number | null => (
  range === '1m' ? 1 : range === '3m' ? 3 : range === '6m' ? 6 : null
);

// Builds the list of Mondays to display for a given range: exactly `rangeWeeks` weeks
// ending on the current week for '1m'/'3m', or every week since the earliest reference
// date for 'all' (so charts show real zero-filled weeks, not just weeks with data).
const weekRangeMondays = (range: RangeFilter, referenceDates: string[]): Date[] => {
  const nowMonday = mondayOf(new Date());
  const n = rangeWeeks(range);
  let firstMonday: Date;
  if (n === null) {
    if (referenceDates.length === 0) {
      firstMonday = new Date(nowMonday);
      firstMonday.setDate(firstMonday.getDate() - 7 * 3);
    } else {
      const earliest = [...referenceDates].sort()[0];
      firstMonday = mondayOf(new Date(earliest + 'T00:00:00'));
    }
  } else {
    firstMonday = new Date(nowMonday);
    firstMonday.setDate(firstMonday.getDate() - 7 * (n - 1));
  }
  const out: Date[] = [];
  const cursor = new Date(firstMonday);
  while (cursor <= nowMonday) {
    out.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 7);
  }
  return out;
};

const ago = (date: string) => (daysAgo(date) <= 0 ? "aujourd'hui" : `il y a ${daysAgo(date)} j`);

type StatsView = 'Force' | 'Volume' | 'Cardio' | 'Régularité';

const StatsTab = ({ data, onUpdateSession, onDeleteSession, onUpdateData }: StatsTabProps) => {
  const [tab, setTab] = useState<StatsView | null>(null);
  const [period, setPeriod] = useState<Period>('week');
  const [weeklyRange, setWeeklyRange] = useState<RangeFilter>('all');
  const [weeklyTimeRange, setWeeklyTimeRange] = useState<RangeFilter>('all');
  const [monthlyTimeRange, setMonthlyTimeRange] = useState<RangeFilter>('all');
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [glance, setGlance] = useState<'strength' | 'cardio' | 'records' | null>(null);
  const [openRecord, setOpenRecord] = useState<string | null>(null);
  const [historyExercise, setHistoryExercise] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [viewingSession, setViewingSession] = useState<SessionLog | null>(null);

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

  // All PRs, grouped by normalized name -> best e1rm ever. weight > 0 is required for
  // everything except bodyweight-optional movements (tractions/dips/muscle-up/pompes,
  // where 0 or a negative/assisted weight is a real logged value, not "not filled in") —
  // and a failed max attempt never counts as a record even though it's `completed`.
  // e1rm uses the bodyweight-adjusted estimate (computeBodyweightAdjustedE1RM), a no-op
  // for every other movement, so this stays correct for Squat/DC/SDT too.
  const prByName = useMemo(() => {
    const map: Record<string, PR> = {};
    data.sessions.forEach(session => {
      const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, session.date);
      session.sets
        .filter(s => s.completed && !s.failed && !s.isWarmup && !s.timed && s.reps > 0 && (s.weight > 0 || isBodyweightOptionalExercise(s.exerciseName)))
        .forEach(s => {
          const name = resolveSetVariantName(s);
          const e1rm = computeBodyweightAdjustedE1RM(s, bw);
          if (!map[name] || e1rm > map[name].e1rm) {
            map[name] = { name, e1rm, weight: s.weight, reps: s.reps, date: session.date };
          }
        });
    });
    return map;
  }, [data.sessions, data.bodyWeightLogs]);

  // Exercises with an active training method (5/3/1, Cluster, EMOM) get their own
  // isolated PR card up top, same treatment the Squat card used to get alone.
  const methodExerciseNames = useMemo(() => {
    const names = new Set<string>();
    data.workoutTypes.forEach(t => t.exercises.forEach(e => {
      if (e.method) names.add(resolveSetVariantName({ exerciseName: e.name, equipment: e.equipment, unilateral: e.unilateral }));
    }));
    return names;
  }, [data.workoutTypes]);

  const methodPRs = useMemo(() => {
    return Array.from(methodExerciseNames)
      .map(name => prByName[name])
      .filter((p): p is PR => !!p)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [methodExerciseNames, prByName]);

  const otherPRs = useMemo(() => {
    return Object.values(prByName)
      .filter(p => !methodExerciseNames.has(p.name))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5);
  }, [prByName, methodExerciseNames]);

  // Best e1RM per BASE movement (every equipment variant folded together) — feeds
  // "Records Force" below, which tracks a movement regardless of which variant (barre/
  // haltères/machine) it was last logged with. Same filters as prByName above, just
  // keyed by splitEquipmentVariant(...).base instead of the full variant name.
  const prByBaseMovement = useMemo(() => {
    const map: Record<string, PR> = {};
    data.sessions.forEach(session => {
      const bw = resolveBodyWeightAtDate(data.bodyWeightLogs, session.date);
      session.sets
        .filter(s => s.completed && !s.failed && !s.isWarmup && !s.timed && s.reps > 0 && (s.weight > 0 || isBodyweightOptionalExercise(s.exerciseName)))
        .forEach(s => {
          const base = splitEquipmentVariant(s.exerciseName).base;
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

  // Weekly frequency — include empty weeks
  const weeklyData = useMemo(() => {
    const countByWeek = new Map<string, number>();
    data.sessions.forEach(s => {
      const key = mondayOf(new Date(s.date + 'T00:00:00')).toISOString().split('T')[0];
      countByWeek.set(key, (countByWeek.get(key) || 0) + 1);
    });
    (data.cardioSessions || []).forEach(s => {
      const key = mondayOf(new Date(s.date + 'T00:00:00')).toISOString().split('T')[0];
      countByWeek.set(key, (countByWeek.get(key) || 0) + 1);
    });
    const allDates = [...data.sessions.map(s => s.date), ...(data.cardioSessions || []).map(s => s.date)];
    return weekRangeMondays(weeklyRange, allDates).map(m => {
      const key = m.toISOString().split('T')[0];
      return {
        week: m.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' }),
        sessions: countByWeek.get(key) || 0,
        goal: data.weeklyGoal,
      };
    });
  }, [data.sessions, data.cardioSessions, data.weeklyGoal, weeklyRange]);

  // Weekly training time — include empty weeks. Counts both strength sessions and
  // cardio sessions, since cardio time is training time too.
  const weeklyTimeData = useMemo(() => {
    const withDuration = data.sessions.filter(s => s.duration);
    const cardioSessions = data.cardioSessions || [];
    const minutesByWeek = new Map<string, number>();
    withDuration.forEach(s => {
      const key = mondayOf(new Date(s.date + 'T00:00:00')).toISOString().split('T')[0];
      minutesByWeek.set(key, (minutesByWeek.get(key) || 0) + (s.duration || 0));
    });
    cardioSessions.forEach(s => {
      const key = mondayOf(new Date(s.date + 'T00:00:00')).toISOString().split('T')[0];
      minutesByWeek.set(key, (minutesByWeek.get(key) || 0) + s.durationMinutes);
    });
    return weekRangeMondays(weeklyTimeRange, [...withDuration.map(s => s.date), ...cardioSessions.map(s => s.date)]).map(m => {
      const key = m.toISOString().split('T')[0];
      return {
        week: m.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' }),
        minutes: minutesByWeek.get(key) || 0,
      };
    });
  }, [data.sessions, data.cardioSessions, weeklyTimeRange]);

  // Monthly training time — same, strength + cardio combined.
  const monthlyTimeData = useMemo(() => {
    const months: Record<string, number> = {};
    data.sessions.filter(s => s.duration).forEach(s => {
      const d = new Date(s.date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months[key] = (months[key] || 0) + (s.duration || 0);
    });
    (data.cardioSessions || []).forEach(s => {
      const d = new Date(s.date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months[key] = (months[key] || 0) + s.durationMinutes;
    });
    const entries = Object.entries(months).sort(([a], [b]) => a.localeCompare(b));
    const n = rangeMonths(monthlyTimeRange);
    const sliced = n === null ? entries : entries.slice(-n);
    return sliced.map(([month, minutes]) => ({
      month: new Date(month + '-01').toLocaleDateString('fr-FR', { month: 'short' }),
      minutes,
    }));
  }, [data.sessions, data.cardioSessions, monthlyTimeRange]);

  const currentWeekTime = weeklyTimeData.length > 0 ? weeklyTimeData[weeklyTimeData.length - 1]?.minutes || 0 : 0;
  const prevWeekTime = weeklyTimeData.length > 1 ? weeklyTimeData[weeklyTimeData.length - 2]?.minutes || 0 : 0;
  const latestBodyWeight = (data.bodyWeightLogs || []).sort((a, b) => b.date.localeCompare(a.date))[0];

  const chartStyle = { fontSize: 10, fill: 'hsl(240 12% 72%)' };
  const tooltipStyle = {
    background: 'hsl(240 16% 12%)',
    border: '1px solid hsl(189 94% 55% / 0.35)',
    borderRadius: 10,
    fontSize: 12,
    boxShadow: '0 0 24px -8px hsl(189 94% 55% / 0.35)',
  };
  const noData = data.sessions.length === 0 && !data.cardioSessions?.length;
  const simple = isSimpleMode(data);
  const views: StatsView[] = simple ? ['Volume', 'Cardio', 'Régularité'] : ['Force', 'Volume', 'Cardio', 'Régularité'];
  const view = tab && views.includes(tab) ? tab : views[0];
  const today = todayIso();
  const week = weekCounts(data, today);
  const recordList = newRecords(data, today);
  const toggleGlance = (key: 'strength' | 'cardio' | 'records') => setGlance(g => (g === key ? null : key));
  const glanceRows: { key: string; title: string; detail: string; value?: string; sessionId?: string }[] =
    glance === 'strength'
      ? data.sessions.filter(x => inPeriod(x.date, 'week', today))
          .map(x => ({ key: x.id, title: x.workoutTypeName, detail: shortDate(x.date), sessionId: x.id }))
      : glance === 'cardio'
        ? (data.cardioSessions ?? []).filter(x => inPeriod(x.date, 'week', today))
            .map(x => ({ key: x.id, title: x.activityType === 'Autre' ? x.customActivityLabel || 'Autre' : x.activityType, detail: `${shortDate(x.date)} · ${formatHM(x.durationMinutes)}` }))
        : glance === 'records'
          ? (recordList ?? []).map(r => ({
              key: r.name, title: r.name, sessionId: r.sessionId,
              detail: `${shortDate(r.date)} · avant ${formatWeightDisplay(r.previous, r.name)}`,
              value: formatWeightDisplay(r.value, r.name),
            }))
          : [];
  const listedPRs = [
    ...methodPRs.filter(pr => !FORCE_ELIGIBLE_MOVEMENTS.includes(splitEquipmentVariant(pr.name).base as ForceEligibleMovement)),
    ...otherPRs,
  ];
  const records = recordList?.length ?? null;

  if (viewingSession) {
    return (
      <SessionDetailView
        session={viewingSession}
        data={data}
        onClose={() => setViewingSession(null)}
        onUpdate={(updated) => { onUpdateSession(updated); setViewingSession(null); }}
        onDelete={(sessionId) => { onDeleteSession?.(sessionId); setViewingSession(null); }}
      />
    );
  }

  if (historyExercise) {
    return <ExerciseHistory exerciseName={historyExercise} data={data} onUpdateData={onUpdateData} onClose={() => setHistoryExercise(null)} under="stats:main" />;
  }

  return (
    <>
    <RememberedScreen id="stats:main" className="px-4 pt-screen pb-24 animate-tab-fade">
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
                  onClick={() => setHistoryExercise(n)}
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
        <h2 id="stats-glance" className="mb-2 text-sm font-bold text-foreground">En un coup d'œil</h2>
        <Tiles>
          <Tile label="Séances muscu" value={data.weeklyGoal ? `${week.strength}/${data.weeklyGoal}` : week.strength}
            hint="cette semaine ›" expanded={glance === 'strength'} onClick={() => toggleGlance('strength')} />
          <Tile label="Séances cardio" value={data.cardioWeeklyGoal ? `${week.cardio}/${data.cardioWeeklyGoal}` : week.cardio}
            hint="cette semaine ›" expanded={glance === 'cardio'} onClick={() => toggleGlance('cardio')} />
          <Tile label="Nouveaux records" value={records === null ? '—' : records > 0 ? `+${records}` : '0'}
            hint={records === null ? 'pas encore de repère' : '30 derniers jours ›'}
            expanded={records === null ? undefined : glance === 'records'}
            onClick={records === null ? undefined : () => toggleGlance('records')} />
        </Tiles>
        {glance && (
          <ul className="mt-2 divide-y divide-border/40">
            {glanceRows.length === 0 && (
              <li className="py-3 text-xs text-muted-foreground">
                {glance === 'records' ? 'Aucun record battu sur les 30 derniers jours.' : 'Rien d’enregistré depuis lundi.'}
              </li>
            )}
            {glanceRows.map(row => {
              const body = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-foreground">{row.title}</span>
                    <span className="block text-[11px] text-muted-foreground">{row.detail}</span>
                  </span>
                  {row.value && <span className="shrink-0 text-sm font-bold tabular-nums text-success">{row.value}</span>}
                </>
              );
              return (
                <li key={row.key}>
                  {row.sessionId ? (
                    <button type="button" onClick={() => { const found = data.sessions.find(x => x.id === row.sessionId); if (found) setViewingSession(found); }}
                      className="flex min-h-11 w-full items-center gap-3 py-1.5 text-left active:brightness-125">
                      {body}<span aria-hidden className="text-accent-blue">›</span>
                    </button>
                  ) : <div className="flex min-h-11 items-center gap-3 py-1.5">{body}</div>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div role="tablist" aria-label="Rubriques" className="mb-3 flex justify-center gap-1.5">
        {views.map(v => (
          <button key={v} role="tab" type="button" aria-selected={view === v} onClick={() => setTab(v)}
            className={`min-h-11 flex-1 rounded-xl px-1 text-xs font-semibold active:scale-[0.97] transition-transform ${simple ? 'max-w-28' : ''} ${view === v ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'}`}>
            {v}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={view} className="space-y-3">
        {view === 'Force' && (
          <ForceSection data={data} movements={trackedMovements} onOpenSession={setViewingSession} onOpenExercise={setHistoryExercise} />
        )}
        {view === 'Volume' && (
          <VolumeSection data={data} today={today} period={period} onPeriod={setPeriod} onOpenSession={setViewingSession} />
        )}
        {view === 'Cardio' && <CardioSection data={data} today={today} period={period} onPeriod={setPeriod} />}
        {view === 'Régularité' && (
          <RegularitySection data={data} today={today} period={period} onPeriod={setPeriod} onOpenSession={setViewingSession} />
        )}
      </div>

      {/* Records et poids de corps : sous l'onglet Force (sous Volume en mode Simple). */}
      {view === (simple ? 'Volume' : 'Force') && (
        <div className="mt-3">
      {/* Records Force — movements picked in Réglages ("Exercices en Force"), one neon card
          each, at the very top (above the generic method-PR cards below) since these are the
          ones she deliberately chose to track. Used to also show a second, separately-styled
          "Records Force" list further down whenever a movement had an active training method
          — that duplicated the same movement twice in two different visual styles; this is now
          the only place a Force movement's record shows, always in the same neon style as any
          other Record card. Empty state points back to Réglages instead of just disappearing,
          so the section stays discoverable even after the one-time onboarding nudge is gone. */}
      {isSimpleMode(data) ? null : trackedMovements.length === 0 ? (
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
                        <span className="block text-base font-bold text-foreground">{pr.e1rm} kg</span>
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
                      <button type="button" onClick={() => setHistoryExercise(name)}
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
      {listedPRs.length > 0 && (
        <div className="glass-card px-4 pt-4 pb-1 mb-4">
          <div className="flex items-center gap-2 mb-1">
            <Trophy size={16} className="text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">Autres records</h3>
          </div>
          <ul className="divide-y divide-border/40">
            {listedPRs.map(pr => (
              <li key={pr.name}>
                <button type="button" onClick={() => setHistoryExercise(splitEquipmentVariant(pr.name).base)}
                  className="flex min-h-14 w-full items-center gap-3 py-2 text-left active:brightness-125">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-foreground">{pr.name}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      <span className="text-sm font-bold text-success">{pr.reps} × {formatWeightDisplay(pr.weight, pr.name)}</span> · {ago(pr.date)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className="block text-base font-bold text-foreground">{pr.e1rm} kg</span>
                    <span className="block text-[11px] text-muted-foreground">estimé</span>
                  </span>
                  <span aria-hidden className="shrink-0 text-accent-blue">›</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Latest body weight */}
      {latestBodyWeight && (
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

      {/* Anciens graphiques d'activité, repliés. */}
      {view === 'Régularité' && !noData && (
        <div className="mt-3">
          <button type="button" onClick={() => setExtrasOpen(v => !v)} aria-expanded={extrasOpen}
            className="glass-card mb-3 flex min-h-11 w-full items-center justify-between px-4 text-sm font-semibold text-foreground">
            Temps d'entraînement
            <ChevronDown size={16} className={`text-muted-foreground transition-transform ${extrasOpen ? 'rotate-180' : ''}`} />
          </button>
          {extrasOpen && (
          <>
      {/* Weekly Frequency */}
      {weeklyData.length > 0 && (
        <div className="glass-card p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-foreground">Séances par semaine</h3>
            <RangeButtons value={weeklyRange} onChange={setWeeklyRange} />
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={weeklyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(240 12% 20%)" />
              <XAxis dataKey="week" tick={chartStyle} axisLine={false} tickLine={false} />
              <YAxis tick={chartStyle} axisLine={false} tickLine={false} width={30} allowDecimals={false} />
              <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'hsl(0 0% 95%)' }} />
              <ReferenceLine y={data.weeklyGoal + (data.cardioWeeklyGoal ?? 2)} stroke="hsl(38 92% 52%)" strokeDasharray="4 4" strokeWidth={1.5} />
              <Bar isAnimationActive={false}
                dataKey="sessions"
                fill="hsl(189 94% 55%)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Weekly Training Time */}
      {weeklyTimeData.length > 0 && (
        <div className="glass-card p-4 mb-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-foreground">Temps d'entraînement hebdo</h3>
            <RangeButtons value={weeklyTimeRange} onChange={setWeeklyTimeRange} />
          </div>
          <div className="flex gap-4 mb-3">
            <div className="text-center">
              <p className="text-lg font-bold text-foreground">{formatHM(currentWeekTime)}</p>
              <p className="text-[10px] text-muted-foreground">Cette semaine</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-bold text-muted-foreground">{formatHM(prevWeekTime)}</p>
              <p className="text-[10px] text-muted-foreground">Semaine dernière</p>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={weeklyTimeData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(240 12% 20%)" />
              <XAxis dataKey="week" tick={chartStyle} axisLine={false} tickLine={false} />
              <YAxis tick={chartStyle} axisLine={false} tickLine={false} width={35} />
              <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'hsl(0 0% 95%)' }} formatter={(value: number) => [formatHM(value), 'Temps']} />
              <Bar isAnimationActive={false}
                dataKey="minutes"
                fill="hsl(189 94% 55%)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Monthly Training Time */}
      {monthlyTimeData.length > 0 && (
        <div className="glass-card p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-foreground">Temps d'entraînement mensuel</h3>
            <RangeButtons value={monthlyTimeRange} onChange={setMonthlyTimeRange} options={['3m', '6m', 'all']} />
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={monthlyTimeData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(240 12% 20%)" />
              <XAxis dataKey="month" tick={chartStyle} axisLine={false} tickLine={false} />
              <YAxis tick={chartStyle} axisLine={false} tickLine={false} width={35} />
              <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'hsl(0 0% 95%)' }} formatter={(value: number) => [formatHM(value), 'Temps']} />
              <Bar isAnimationActive={false}
                dataKey="minutes"
                fill="hsl(189 94% 55%)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
          </>
          )}
        </div>
      )}
    </RememberedScreen>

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
