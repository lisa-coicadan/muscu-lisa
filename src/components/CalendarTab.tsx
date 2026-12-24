import { todayIso as localToday } from '@/lib/today';
import DeloadBadge from './DeloadBadge';
import { cardioGoalDates, cardioPhrase, includedCardio } from '@/lib/sessionCardio';
import { MACHINE_ICONS } from './SessionCardioSheet';
import { useState, useMemo, useEffect, useRef } from 'react';
import { AppData, SessionLog, CardioSession, CardioActivityType, PlannedSession, resolveProgramName } from '@/lib/types';
import { ChevronLeft, ChevronRight, Plus, Trash2, X, Activity } from 'lucide-react';
import { formatCardioDuration, formatSessionDuration, calculatePaceMinPerKm, formatKm, formatPaceFor, formatCardioDistance } from '@/lib/cardio';
import { isSimpleMode } from '@/lib/experienceMode';
import SessionDetailView from './SessionDetailView';
import { CARDIO_ACTIVITY_TYPES } from './WorkoutTab';
import SwipeBackScreen from './SwipeBackScreen';
import RememberedScreen from './RememberedScreen';
import FeelingPicker from './FeelingPicker';
import LegacyDifficulty from './LegacyDifficulty';
import FeelingLine from './FeelingLine';
import DurationWheels from './DurationWheels';
import DaySheet from './DaySheet';
import { useScrollLock } from '@/lib/useScrollLock';
import { computeSessionTonnage, resolveBodyWeightAtDate } from '@/lib/tonnage';
import { formatLoad } from '@/lib/formatLoad';
import { countSeries, sessionMethodOf } from '@/lib/seriesCount';
import { FREE_SESSION, isFreeSession } from '@/lib/freeSession';
import { monthGoal } from '@/lib/monthGoal';
import { FeelingRecord } from '@/lib/feeling';

interface CalendarTabProps {
  data: AppData;
  onDaySelect: (date: string) => void;
  onStartPlanned?: (plan: PlannedSession) => void;
  onUpdateSession: (updated: SessionLog) => void;
  onDeleteSession?: (sessionId: string) => void;
  onDeleteCardioSession?: (cardioSessionId: string) => void;
  onUpdateCardioSession?: (updated: CardioSession) => void;
  onUpdateData: (partial: Partial<AppData>) => void;
}

// Draft shape mirrors WorkoutTab's cardio logging form fields (min/sec split, distance in
// the activity's display unit rather than the stored km) so editing reuses the exact same
// parsing/display conventions as logging.
interface CardioEditDraft {
  activityType: CardioActivityType;
  customLabel: string;
  durationMin: string;
  durationSec: string;
  distance: string;
  mood: FeelingRecord;
  difficulty: number | undefined;
  date: string;
  notes: string;
}

const CARDIO_SHORT: Record<CardioActivityType, string> = { 'Course à pied': 'Course', Natation: 'Nage', 'Vélo': 'Vélo', Hyrox: 'Hyrox', Autre: 'Autre' };

const CalendarTab = ({ data, onDaySelect, onStartPlanned, onUpdateSession, onDeleteSession, onDeleteCardioSession, onUpdateCardioSession, onUpdateData }: CalendarTabProps) => {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [viewingSession, setViewingSession] = useState<SessionLog | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteCardioId, setConfirmDeleteCardioId] = useState<string | null>(null);
  const [editingCardio, setEditingCardio] = useState<CardioSession | null>(null);
  const [cardioDraft, setCardioDraft] = useState<CardioEditDraft | null>(null);
  // Volet « Ajouter une séance » ouvert depuis la page d'un jour qui en a déjà une.
  const [adding, setAdding] = useState(false);
  useScrollLock(!!editingCardio);

  const openCardioEdit = (cardio: CardioSession) => {
    const totalSeconds = Math.round(cardio.durationMinutes * 60);
    const distanceDisplay = cardio.distanceKm === undefined
      ? ''
      : String(cardio.activityType === 'Natation' ? Math.round(cardio.distanceKm * 1000) : cardio.distanceKm);
    setEditingCardio(cardio);
    setCardioDraft({
      activityType: cardio.activityType,
      customLabel: cardio.customActivityLabel || '',
      durationMin: String(Math.floor(totalSeconds / 60)),
      durationSec: String(totalSeconds % 60),
      distance: distanceDisplay,
      mood: { feeling: cardio.feeling, feelingReasons: cardio.feelingReasons },
      difficulty: cardio.difficulty,
      date: cardio.date,
      notes: cardio.notes || '',
    });
  };

  const saveCardioEdit = () => {
    if (!editingCardio || !cardioDraft) return;
    const durationMinutes = (parseInt(cardioDraft.durationMin, 10) || 0) + (parseInt(cardioDraft.durationSec, 10) || 0) / 60;
    // Jamais d'activité sans date : elle disparaîtrait du calendrier.
    if (durationMinutes <= 0 || !cardioDraft.date) return;
    const distanceRaw = cardioDraft.distance.trim() === '' ? undefined : parseFloat(cardioDraft.distance) || undefined;
    const distanceKm = distanceRaw === undefined ? undefined : cardioDraft.activityType === 'Natation' ? distanceRaw / 1000 : distanceRaw;
    onUpdateCardioSession?.({
      ...editingCardio,
      activityType: cardioDraft.activityType,
      customActivityLabel: cardioDraft.activityType === 'Autre' ? cardioDraft.customLabel.trim() || undefined : undefined,
      durationMinutes,
      distanceKm,
      ...cardioDraft.mood,
      difficulty: cardioDraft.difficulty,
      date: cardioDraft.date,
      notes: cardioDraft.notes.trim() || undefined,
    });
    setEditingCardio(null);
    setCardioDraft(null);
  };
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  // Default focus to the safe action, and let Escape back out — same expectations any
  // confirm dialog needs, easy to miss when a modal is hand-rolled instead of using a
  // shared primitive.
  useEffect(() => {
    if (!confirmDeleteId) return;
    cancelDeleteRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDeleteId(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmDeleteId]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const adjustedFirst = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

  const sessionsByDate = useMemo(() => {
    const map: Record<string, SessionLog[]> = {};
    data.sessions.forEach(s => {
      if (!map[s.date]) map[s.date] = [];
      map[s.date].push(s);
    });
    return map;
  }, [data.sessions]);

  const cardioByDate = useMemo(() => {
    const map: Record<string, CardioSession[]> = {};
    (data.cardioSessions || []).forEach(s => {
      if (!map[s.date]) map[s.date] = [];
      map[s.date].push(s);
    });
    return map;
  }, [data.cardioSessions]);

  // Séries faites / de la séance, comptées comme partout ailleurs (seriesCount.ts).
  const seriesLabel = (session: SessionLog) => {
    const methodOf = sessionMethodOf(data.workoutTypes, session.methodSettings);
    const total = countSeries(session.sets, methodOf, () => true);
    return `${countSeries(session.sets, methodOf)}/${total} série${total > 1 ? 's' : ''}`;
  };

  const getColorForType = (typeId: string) => {
    if (typeId === FREE_SESSION.id) return FREE_SESSION.color;
    const wt = data.workoutTypes.find(w => w.id === typeId);
    return wt?.color || '189 94% 55%';
  };

  const activeWorkoutTypes = data.workoutTypes.filter(
    t => !t.hidden && (!data.activeProgramId || !t.programId || t.programId === data.activeProgramId)
  );

  // One planned entry per day — a fresh pick on an already-planned day replaces it.
  const plannedByDate = useMemo(() => {
    const map: Record<string, PlannedSession> = {};
    (data.plannedSessions || []).forEach(p => { map[p.date] = p; });
    return map;
  }, [data.plannedSessions]);

  const setPlannedSession = (date: string, plan: Omit<PlannedSession, 'id' | 'date'>) => {
    const others = (data.plannedSessions || []).filter(p => p.date !== date);
    onUpdateData({ plannedSessions: [...others, { id: `planned-${Date.now()}`, date, ...plan }] });
  };

  const removePlannedSession = (date: string) => {
    onUpdateData({ plannedSessions: (data.plannedSessions || []).filter(p => p.date !== date) });
  };

  // Weekly goal
  const now = new Date();
  const startOfWeek = new Date(now);
  const day = startOfWeek.getDay();
  startOfWeek.setDate(startOfWeek.getDate() - (day === 0 ? 6 : day - 1));
  startOfWeek.setHours(0, 0, 0, 0);
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(endOfWeek.getDate() + 7);

  const thisWeekSessions = data.sessions.filter(s => {
    const d = new Date(s.date);
    return d >= startOfWeek && d < endOfWeek;
  });

  const weekProgress = Math.min(thisWeekSessions.length / data.weeklyGoal, 1);

  // `?? 2` (not `||`) — 0 is a deliberate "no cardio goal" choice, not a missing value.
  const cardioWeeklyGoal = data.cardioWeeklyGoal ?? 2;
  // Sorties cardio, et séances de muscu finies par assez de cardio (voir lib/sessionCardio.ts).
  const cardioDates = cardioGoalDates(data);
  const thisWeekCardioSessions = cardioDates.filter(date => {
    const d = new Date(date);
    return d >= startOfWeek && d < endOfWeek;
  });
  const cardioWeekProgress = cardioWeeklyGoal > 0 ? Math.min(thisWeekCardioSessions.length / cardioWeeklyGoal, 1) : 0;

  // Compteur du mois affiché : muscu et cardio ensemble.
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthDone = data.sessions.filter(s => s.date.startsWith(monthKey)).length
    + cardioDates.filter(date => date.startsWith(monthKey)).length;
  // Prévues et pas encore faites : crans cerclés de vert, hors pourcentage.
  const monthPlanned = (data.plannedSessions || []).filter(p => p.date.startsWith(monthKey) && p.date >= localToday()).length;
  const monthTarget = monthGoal(data.weeklyGoal, cardioWeeklyGoal, year, month);

  const prevMonth = () => setCurrentMonth(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentMonth(new Date(year, month + 1, 1));
  const monthName = currentMonth.toLocaleString('fr-FR', { month: 'long', year: 'numeric' });
  const weekdays = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  const today = localToday();

  // Every day click opens the day sheet
  const handleDayClick = (dateStr: string) => {
    setAdding(false);
    setSelectedDate(dateStr);
  };

  const handleDeleteFromList = (sessionId: string) => {
    onDeleteSession?.(sessionId);
    setConfirmDeleteId(null);
  };

  if (viewingSession) {
    return (
      <SessionDetailView
        session={viewingSession}
        data={data}
        backLabel="Retour"
        onAddAnother={selectedDate ? () => { setViewingSession(null); setAdding(true); } : undefined}
        onClose={() => setViewingSession(null)}
        onUpdate={(updated) => {
          onUpdateSession(updated);
          setViewingSession(null);
        }}
        onDelete={(sessionId) => {
          onDeleteSession?.(sessionId);
          setViewingSession(null);
          setSelectedDate(null);
        }}
      />
    );
  }

  const daySheet = (date: string, close: () => void) => {
    const planned = plannedByDate[date];
    return (
      <DaySheet
        key={date}
        date={date}
        today={today}
        alreadyTrained={!!(sessionsByDate[date]?.length || cardioByDate[date]?.length)}
        workoutTypes={activeWorkoutTypes}
        planned={planned}
        plannedName={data.workoutTypes.find(t => t.id === planned?.workoutTypeId)?.name}
        onPlan={plan => { setPlannedSession(date, plan); close(); }}
        onRemove={() => { removePlannedSession(date); close(); }}
        onLogStrength={() => onDaySelect(date)}
        onStart={() => (onStartPlanned && planned ? onStartPlanned(planned) : onDaySelect(date))}
        onLogCardio={cardio => {
          onUpdateData({ cardioSessions: [...(data.cardioSessions || []), { ...cardio, id: `cardio-${Date.now()}`, date }] });
          close();
        }}
        onClose={close}
      />
    );
  };

  // Une seule séance de muscu ce jour-là (et aucune activité cardio) : on ouvre directement
  // son récap, avec la possibilité de la modifier.
  if (selectedDate && !viewingSession) {
    const only = sessionsByDate[selectedDate] || [];
    if (only.length === 1 && !(cardioByDate[selectedDate]?.length)) {
      return (
        <>
        <SessionDetailView
          key={only[0].id}
          session={only[0]}
          data={data}
          backLabel="Calendrier"
          onAddAnother={() => setAdding(true)}
          onClose={() => setSelectedDate(null)}
          onUpdate={(updated) => {
            onUpdateSession(updated);
            if (updated.date !== selectedDate) setSelectedDate(updated.date);
          }}
          onDelete={(sessionId) => {
            onDeleteSession?.(sessionId);
            setSelectedDate(null);
          }}
        />
        {adding && daySheet(selectedDate, () => setAdding(false))}
        </>
      );
    }
  }

  // Day page
  const hasLogs = !!selectedDate && !!(sessionsByDate[selectedDate]?.length || cardioByDate[selectedDate]?.length);

  if (selectedDate && hasLogs) {
    const daySessions = sessionsByDate[selectedDate] || [];
    const dayCardioSessions = cardioByDate[selectedDate] || [];
    const dateLabel = new Date(selectedDate + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', month: 'long', day: 'numeric' });

    return (
      <>
      <SwipeBackScreen under="calendar:month" className="px-4 pt-screen pb-44 animate-page-in motion-reduce:animate-none" onClose={() => setSelectedDate(null)}>
        {/* Delete confirmation modal */}
        {confirmDeleteId && (
          <div
            className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in"
            onClick={() => setConfirmDeleteId(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-session-title"
              className="popup-card"
              onClick={e => e.stopPropagation()}
            >
              <h3 id="delete-session-title" className="popup-title">Supprimer la séance ?</h3>
              <p className="popup-text">
                Supprimer cette séance ? Cette action est irréversible.
              </p>
              <div className="popup-actions">
                <button
                  ref={cancelDeleteRef}
                  onClick={() => setConfirmDeleteId(null)}
                  className="popup-main btn-neon"
                >
                  Annuler
                </button>
                <button
                  onClick={() => handleDeleteFromList(confirmDeleteId)}
                  className="popup-quiet danger"
                >
                  Supprimer
                </button>
              </div>
            </div>
          </div>
        )}

        {confirmDeleteCardioId && (
          <div
            className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-6 animate-fade-in"
            onClick={() => setConfirmDeleteCardioId(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-cardio-title"
              className="popup-card"
              onClick={e => e.stopPropagation()}
            >
              <h3 id="delete-cardio-title" className="popup-title">Supprimer l'activité ?</h3>
              <p className="popup-text">
                Supprimer cette activité cardio ? Cette action est irréversible.
              </p>
              <div className="popup-actions">
                <button onClick={() => setConfirmDeleteCardioId(null)} className="popup-main btn-neon">
                  Annuler
                </button>
                <button
                  onClick={() => { onDeleteCardioSession?.(confirmDeleteCardioId); setConfirmDeleteCardioId(null); }}
                  className="popup-quiet danger"
                >
                  Supprimer
                </button>
              </div>
            </div>
          </div>
        )}

        {editingCardio && cardioDraft && (
          <div
            className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in"
            onClick={() => { setEditingCardio(null); setCardioDraft(null); }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-cardio-title"
              className="glass-card p-5 max-w-sm w-full max-h-[85vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 id="edit-cardio-title" className="text-lg font-bold text-foreground">Modifier l'activité</h3>
                <button
                  onClick={() => { setEditingCardio(null); setCardioDraft(null); }}
                  aria-label="Fermer"
                  className="text-muted-foreground p-1"
                >
                  <X size={18} />
                </button>
              </div>

              <label className="text-xs text-muted-foreground mb-1.5 block">Type d'activité</label>
              <select
                value={cardioDraft.activityType}
                onChange={e => {
                  const activityType = e.target.value as CardioActivityType;
                  // La natation se saisit en mètres, le reste en kilomètres : la distance suit.
                  const wasSwim = cardioDraft.activityType === 'Natation', swim = activityType === 'Natation';
                  const n = parseFloat(cardioDraft.distance);
                  const distance = wasSwim === swim || !n ? cardioDraft.distance : String(swim ? Math.round(n * 1000) : n / 1000);
                  setCardioDraft({ ...cardioDraft, activityType, distance });
                }}
                className="w-full bg-secondary text-foreground rounded-lg px-3 py-2 text-sm outline-none mb-3"
              >
                {CARDIO_ACTIVITY_TYPES.map(({ type }) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
              {cardioDraft.activityType === 'Autre' && (
                <input
                  value={cardioDraft.customLabel}
                  onChange={e => setCardioDraft({ ...cardioDraft, customLabel: e.target.value })}
                  placeholder="Quel type d'activité ?"
                  className="w-full bg-secondary text-foreground rounded-lg px-3 py-2 text-sm outline-none mb-3"
                />
              )}

              <label className="text-xs text-muted-foreground mb-1.5 block">Date</label>
              <input
                type="date"
                value={cardioDraft.date}
                onChange={e => e.target.value && setCardioDraft({ ...cardioDraft, date: e.target.value })}
                className="w-full bg-secondary text-foreground rounded-lg px-3 py-2 text-sm outline-none mb-3"
              />

              <label className="text-xs text-muted-foreground mb-1.5 block">Durée</label>
              <div className="mb-3">
                <DurationWheels
                  withSeconds
                  totalSeconds={(parseInt(cardioDraft.durationMin, 10) || 0) * 60 + (parseInt(cardioDraft.durationSec, 10) || 0)}
                  onChange={total => setCardioDraft({ ...cardioDraft, durationMin: String(Math.floor(total / 60)), durationSec: String(total % 60) })}
                />
              </div>

              <label className="text-xs text-muted-foreground mb-1.5 block">
                Distance ({cardioDraft.activityType === 'Natation' ? 'm' : 'km'}) — facultatif
              </label>
              <input
                type="number"
                inputMode="decimal"
                value={cardioDraft.distance}
                onChange={e => setCardioDraft({ ...cardioDraft, distance: e.target.value })}
                className="w-full bg-secondary text-foreground rounded-lg px-3 py-2 text-sm outline-none font-mono text-center mb-3"
              />

              {!isSimpleMode(data) && (
                <div className="mb-3">
                  <FeelingPicker value={cardioDraft.mood} onChange={mood => setCardioDraft({ ...cardioDraft, mood })} />
                  <LegacyDifficulty value={cardioDraft.difficulty} onChange={difficulty => setCardioDraft({ ...cardioDraft, difficulty })} />
                </div>
              )}

              <label className="text-xs text-muted-foreground mb-1.5 block">Notes</label>
              <textarea
                value={cardioDraft.notes}
                onChange={e => setCardioDraft({ ...cardioDraft, notes: e.target.value })}
                rows={2}
                className="w-full bg-secondary text-foreground rounded-lg px-3 py-2 text-sm outline-none mb-4 resize-none"
              />

              <div className="flex gap-3">
                <button
                  onClick={() => { setEditingCardio(null); setCardioDraft(null); }}
                  className="flex-1 bg-secondary text-secondary-foreground font-medium py-2.5 rounded-xl text-sm"
                >
                  Annuler
                </button>
                <button
                  onClick={saveCardioEdit}
                  disabled={(parseInt(cardioDraft.durationMin, 10) || 0) + (parseInt(cardioDraft.durationSec, 10) || 0) <= 0}
                  className="flex-1 btn-neon font-medium py-2.5 rounded-xl text-sm disabled:opacity-40"
                >
                  Enregistrer
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="pj-nav">
          <button onClick={() => setSelectedDate(null)} aria-label="Retour au calendrier" className="pj-back">
            <ChevronLeft size={22} strokeWidth={2.6} />Calendrier
          </button>
        </div>
        <h1 className="pj-big first-letter:uppercase">{dateLabel}</h1>

        {(() => {
          const totalMin = Math.round(
            daySessions.reduce((n, x) => n + (x.duration || 0), 0)
            + dayCardioSessions.reduce((n, x) => n + (x.durationMinutes || 0), 0),
          );
          const tonnage = daySessions.reduce(
            (n, x) => n + computeSessionTonnage(x.sets, resolveBodyWeightAtDate(data.bodyWeightLogs, x.date)),
            0,
          );
          const totalText = formatSessionDuration(totalMin);
          // Que du cardio : ni tonnage ni nombre de séances, mais la distance et l'allure quand elles existent.
          if (daySessions.length === 0) {
            const type = dayCardioSessions[0].activityType;
            const sameType = dayCardioSessions.every(x => x.activityType === type);
            const far = dayCardioSessions.reduce((n, x) => n + (x.distanceKm || 0), 0);
            // Deux sports, ou une distance manquante : une allure moyenne ne voudrait rien dire.
            const pace = sameType && dayCardioSessions.every(x => x.distanceKm)
              ? calculatePaceMinPerKm(dayCardioSessions.reduce((n, x) => n + x.durationMinutes, 0), far) : null;
            const figures = [
              ['Durée totale', totalText],
              ...(far > 0 ? [['Distance', sameType ? formatCardioDistance(far, type) : formatKm(far)]] : []),
              ...(pace !== null ? [['Allure', formatPaceFor(pace, type)]] : []),
            ];
            return (
              <div className="pj-hero">
                <div className="flex flex-wrap justify-between gap-x-3 gap-y-2">
                  {figures.map(([label, value]) => <div key={label}><small>{label}</small><strong className="whitespace-nowrap">{value.split('/')[0]}{value.includes('/') && <span className="text-xs font-medium text-muted-foreground">/{value.split('/')[1]}</span>}</strong></div>)}
                </div>
              </div>
            );
          }
          return (
            <div className="pj-hero">
              <div className="pj-hero-g">
                <div><small>Tonnage musculation</small><strong>{formatLoad(tonnage)} kg</strong></div>
                <div><small>Durée totale</small><strong>{totalText}</strong></div>
                <div><small>Séances</small><strong>{daySessions.length + dayCardioSessions.length}</strong></div>
              </div>
            </div>
          );
        })()}

        {daySessions.length > 0 && (
          <>
            <div className="pj-sec">Musculation</div>
            <div className="pj-grp">
              {daySessions.map(session => (
                <button key={session.id} onClick={() => setViewingSession(session)} className="pj-row">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: `hsl(${getColorForType(session.workoutTypeId)})` }} />
                  <div className="n">
                    {session.workoutTypeName}{session.isDeload && !isSimpleMode(data) && <DeloadBadge className="ml-2" />}
                    <small>
                      {session.duration ? `${formatSessionDuration(session.duration)} · ` : ''}{session.cardio ? `${includedCardio(session.cardio, session.duration)} · ` : ''}{seriesLabel(session)}
                      {(data.programs?.length ?? 0) > 1 && resolveProgramName(session, data) ? ` · ${resolveProgramName(session, data)}` : ''}
                    </small>
                    <FeelingLine record={session} className="mt-0.5" />
                  </div>
                  <div className="v">{formatLoad(computeSessionTonnage(session.sets, resolveBodyWeightAtDate(data.bodyWeightLogs, session.date)))} kg</div>
                  <ChevronRight size={16} className="text-muted-foreground shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </>
        )}

        {dayCardioSessions.length > 0 && (
          <>
            <div className="pj-sec">Cardio</div>
            <div className="pj-grp">
              {dayCardioSessions.map(cardio => {
                const pace = calculatePaceMinPerKm(cardio.durationMinutes, cardio.distanceKm);
                return (
                  <div key={cardio.id} className="pj-row">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-accent-blue" />
                    <button onClick={() => openCardioEdit(cardio)} className="n text-left">
                      {cardio.activityType === 'Autre' ? (cardio.customActivityLabel || 'Autre') : cardio.activityType}
                      <small>
                        {formatCardioDuration(cardio.durationMinutes)}
                        {cardio.distanceKm !== undefined ? ` · ${formatCardioDistance(cardio.distanceKm, cardio.activityType)}` : ''}
                      </small>
                      <FeelingLine record={cardio} className="mt-0.5" />
                    </button>
                    {pace !== null && <div className="v">{formatPaceFor(pace, cardio.activityType)}</div>}
                    <button
                      onClick={() => setConfirmDeleteCardioId(cardio.id)}
                      aria-label={`Supprimer l'activité ${cardio.activityType}`}
                      className="p-2.5 text-muted-foreground hover:text-destructive transition-colors rounded-xl"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </SwipeBackScreen>
      <div className="pj-dock">
        <button onClick={() => setAdding(true)} className="btn-neon">Ajouter une séance</button>
      </div>
      {adding && daySheet(selectedDate, () => setAdding(false))}
      </>
    );
  }

  return (
    <RememberedScreen id="calendar:month" className="px-4 pt-screen pb-24 animate-tab-fade">
      <h1 className="text-2xl font-bold text-foreground mb-4">Calendrier</h1>


      {monthTarget > 0 && (
        <div className="mb-5" role="group" aria-label={`Objectif du mois : ${monthDone} séances sur ${monthTarget}, ${monthPlanned} prévues`}>
          <div className="flex items-end gap-3 mb-2.5">
            <span className="text-5xl font-bold leading-none tracking-tight text-success tabular-nums">
              {Math.floor((monthDone / monthTarget) * 100)}<span className="text-2xl">%</span>
            </span>
            <p className="text-xs text-muted-foreground">
              <span className="block text-sm font-bold text-foreground">de l'objectif du mois</span>
              {monthDone} séance{monthDone > 1 ? 's' : ''} sur {monthTarget}
            </p>
          </div>
          <div className="flex gap-0.5" aria-hidden="true">
            {Array.from({ length: monthTarget }, (_, i) => (
              <span key={i} data-tick={i < monthDone ? 'done' : i < monthDone + monthPlanned ? 'planned' : 'todo'} className={`h-2.5 flex-1 rounded-sm transition-colors duration-500 ${i < monthDone ? 'bg-success' : i < monthDone + monthPlanned ? 'border border-success' : 'bg-progress-track'}`} />
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-4">
        <button onClick={prevMonth} aria-label="Mois précédent" className="touch-target p-2 text-muted-foreground">
          <ChevronLeft size={20} />
        </button>
        <span className="text-lg font-semibold text-foreground">{monthName}</span>
        <button onClick={nextMonth} aria-label="Mois suivant" className="touch-target p-2 text-muted-foreground">
          <ChevronRight size={20} />
        </button>
      </div>

      <div className="grid grid-cols-7 mb-2">
        {weekdays.map(d => (
          <div key={d} className="text-center text-xs text-muted-foreground font-medium py-1">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: adjustedFirst }).map((_, i) => (
          <div key={`empty-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const dayNum = i + 1;
          const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
          const sessions = sessionsByDate[dateStr] || [];
          const cardioSessions = cardioByDate[dateStr] || [];
          const hasDeload = sessions.some(s => s.isDeload);
          const isToday = dateStr === today;
          const planned = sessions.length === 0 && cardioSessions.length === 0 ? plannedByDate[dateStr] : undefined;
          const plannedName = planned && (planned.cardio?.activityType ?? data.workoutTypes.find(t => t.id === planned.workoutTypeId)?.name ?? '');
          const dayLabel = new Date(dateStr + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
          const sessionsLabel = sessions.length === 0
            ? (planned ? `${planned.testMaxMode ? 'test 1RM prévu' : 'séance prévue'} : ${plannedName}` : 'aucune séance')
            : `${sessions.length} séance${sessions.length > 1 ? 's' : ''} : ${sessions.map(s => s.workoutTypeName).join(', ')}`;
          const cardioLabel = cardioSessions.length > 0 ? `, ${cardioSessions.length} activité${cardioSessions.length > 1 ? 's' : ''} cardio` : '';
          // Cardio fait à la fin de la muscu : une seule séance, avec une petite icône de sa machine.
          const finisher = sessions.flatMap(s => s.cardio ?? []);
          const FinisherIcon = finisher[0] && (MACHINE_ICONS[finisher[0].machine] ?? Activity);

          // Muscu : pavé plein. Cardio : rond cerclé avec le sport. Prévu : pointillés.
          const cardioType = cardioSessions[0]?.activityType ?? planned?.cardio?.activityType;
          const CardioIcon = CARDIO_ACTIVITY_TYPES.find(a => a.type === cardioType)?.icon || Activity;
          const strength = sessions[0];
          const short = (name: string) => name.split(' ')[0].slice(0, 8);
          const plannedColor = planned?.testMaxMode ? 'var(--warning)' : planned && getColorForType(planned.workoutTypeId);
          const shape = strength ? `rounded-xl text-foreground${cardioSessions.length ? ' border-2 border-accent-blue/70' : ''}`
            : cardioSessions.length ? 'rounded-xl border-2 border-accent-blue/70 text-accent-blue'
            : planned?.cardio ? 'rounded-xl border-2 border-dashed border-accent-blue/60 text-accent-blue'
            : planned ? 'rounded-xl border-2 border-dashed' : 'rounded-xl active:bg-secondary';

          return (
            <button
              key={dayNum}
              onClick={() => handleDayClick(dateStr)}
              aria-label={`${dayLabel}${isToday ? ' (aujourd\'hui)' : ''} — ${sessionsLabel}${finisher.length ? `, avec ${cardioPhrase(finisher)}` : ''}${cardioLabel}`}
              className={`relative h-[62px] flex flex-col items-center justify-center gap-0.5 touch-target ${shape}`}
              style={strength ? {
                // La semaine de récupération garde sa couleur propre, quelle que soit la séance.
                backgroundColor: hasDeload ? 'hsl(var(--warning) / 0.35)' : `hsl(${getColorForType(strength.workoutTypeId)} / 0.3)`,
                // Séance libre : un contour en plus de la couleur.
                boxShadow: isFreeSession(strength) ? `inset 0 0 0 1.5px hsl(${FREE_SESSION.color} / 0.8)` : undefined,
              } : planned && !planned.cardio ? { borderColor: `hsl(${plannedColor} / 0.6)`, color: `hsl(${plannedColor})` } : undefined}
            >
              <span className={`text-sm leading-5 ${isToday ? 'min-w-6 rounded-md bg-foreground text-background font-bold' : strength ? 'font-bold' : 'text-foreground'}`}>
                {dayNum}
              </span>
              {strength ? (
                <span className="text-[9px] tracking-tight font-bold leading-none">{isFreeSession(strength) ? 'Libre' : short(strength.workoutTypeName)}{sessions.length > 1 ? ` +${sessions.length - 1}` : ''}</span>
              ) : cardioType ? (
                <>
                  <CardioIcon size={13} aria-hidden="true" />
                  <span className="text-[9px] font-bold leading-none">{CARDIO_SHORT[cardioType]}</span>
                </>
              ) : planned ? (
                <span className="text-[9px] tracking-tight font-bold leading-none">{short(plannedName)}</span>
              ) : null}
              {FinisherIcon && cardioSessions.length === 0 && (
                <span data-testid="cardio-fin" className="absolute -top-1 -right-0.5 w-5 h-5 rounded-full bg-card border border-accent-blue flex items-center justify-center text-accent-blue">
                  <FinisherIcon size={10} strokeWidth={2.5} aria-hidden="true" />
                </span>
              )}
              {strength && cardioSessions.length > 0 && (
                <span className="absolute -top-1 -right-0.5 w-5 h-5 rounded-full bg-accent-blue border-2 border-background flex items-center justify-center text-background">
                  <CardioIcon size={10} strokeWidth={2.5} aria-hidden="true" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3 mt-6">
        {data.workoutTypes
          .filter(t => !t.hidden && (!data.activeProgramId || !t.programId || t.programId === data.activeProgramId))
          .map(wt => (
            <div key={wt.id} className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: `hsl(${wt.color})` }} />
              <span className="text-xs text-muted-foreground">{wt.name}</span>
            </div>
          ))}
        {data.sessions.some(isFreeSession) && (
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: `hsl(${FREE_SESSION.color})` }} />
            <span className="text-xs text-muted-foreground">{FREE_SESSION.name}</span>
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full border-2 border-accent-blue" />
          <span className="text-xs text-muted-foreground">Cardio</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-sm border border-dashed border-muted-foreground" />
          <span className="text-xs text-muted-foreground">Prévu</span>
        </div>
        {!isSimpleMode(data) && (
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-warning" />
            <span className="text-xs text-muted-foreground">Deload</span>
          </div>
        )}
      </div>

      {selectedDate && !hasLogs && daySheet(selectedDate, () => setSelectedDate(null))}
    </RememberedScreen>
  );
};

export default CalendarTab;
