import { useEffect, useRef, useState } from 'react';
import { Activity, X } from 'lucide-react';
import { CardioActivityType, CardioSession, PlannedSession, WorkoutType } from '@/lib/types';
import { formatCardioDuration, formatCardioDistance } from '@/lib/cardio';
import { CARDIO_ACTIVITY_TYPES } from './WorkoutTab';
import DurationWheels from './DurationWheels';
import { useScrollLock } from '@/lib/useScrollLock';

interface DaySheetProps {
  date: string;
  today: string;
  /** Une séance ou une activité est déjà enregistrée ce jour-là. */
  alreadyTrained?: boolean;
  workoutTypes: WorkoutType[];
  planned?: PlannedSession;
  plannedName?: string;
  onPlan: (plan: Omit<PlannedSession, 'id' | 'date'>) => void;
  onRemove: () => void;
  onLogStrength: () => void;
  onStart: () => void;
  onLogCardio: (cardio: Omit<CardioSession, 'id' | 'date'>) => void;
  onClose: () => void;
}

const primary = 'w-full btn-neon font-semibold py-3.5 rounded-2xl text-sm touch-target transition-transform active:scale-95 disabled:opacity-40';
const secondary = 'w-full bg-secondary text-foreground font-semibold py-3 rounded-2xl text-sm touch-target mt-2 transition-transform active:scale-95';

// Volet du bas d'un jour sans séance enregistrée : planifier (aujourd'hui et après) ou
// ajouter une séance oubliée (avant).
const DaySheet = ({ date, today, alreadyTrained, workoutTypes, planned, plannedName, onPlan, onRemove, onLogStrength, onStart, onLogCardio, onClose }: DaySheetProps) => {
  const past = date < today;
  // Aujourd'hui, une fois une séance enregistrée, un cardio prévu ne se verrait nulle part : on l'enregistre.
  const logCardio = past || (date === today && !!alreadyTrained);
  const [changing, setChanging] = useState(false);
  const [tab, setTab] = useState<'muscu' | 'cardio'>('muscu');
  const [typeId, setTypeId] = useState(workoutTypes[0]?.id);
  const [activity, setActivity] = useState<CardioActivityType>('Course à pied');
  const [seconds, setSeconds] = useState(0);
  const [distance, setDistance] = useState('');
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<number | null>(null);

  useScrollLock(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const label = new Date(date + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const showPlanned = planned && !changing;
  const swim = activity === 'Natation';
  const raw = parseFloat(distance.replace(',', '.')) || undefined;
  const distanceKm = raw === undefined ? undefined : swim ? raw / 1000 : raw;

  const saveCardio = () => {
    const cardio = { activityType: activity, durationMinutes: seconds / 60, distanceKm };
    if (logCardio) onLogCardio(cardio);
    else onPlan({ workoutTypeId: '', cardio: { activityType: activity, durationMinutes: seconds ? seconds / 60 : undefined, distanceKm } });
  };

  const plannedLabel = planned?.cardio
    ? [planned.cardio.activityType,
        planned.cardio.durationMinutes && formatCardioDuration(planned.cardio.durationMinutes),
        planned.cardio.distanceKm && formatCardioDistance(planned.cardio.distanceKm, planned.cardio.activityType),
      ].filter(Boolean).join(' · ')
    : `${planned?.testMaxMode ? '🎯 ' : ''}${plannedName ?? ''}`;

  return (
    <div className="fixed inset-0 z-[60] flex items-end bg-black/60 animate-fade-in" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={e => e.stopPropagation()}
        style={drag ? { transform: `translateY(${drag}px)` } : undefined}
        className="w-full max-w-lg mx-auto max-h-[92dvh] overflow-y-auto overscroll-contain bg-card border-t border-border rounded-t-3xl px-4 pb-8 safe-bottom"
      >
        <div
          className="py-3 touch-none"
          onPointerDown={e => { dragStart.current = e.clientY; e.currentTarget.setPointerCapture?.(e.pointerId); }}
          onPointerMove={e => { if (dragStart.current !== null) setDrag(Math.max(0, e.clientY - dragStart.current)); }}
          onPointerUp={() => { dragStart.current = null; if (drag > 100) onClose(); else setDrag(0); }}
        >
          <div className="mx-auto h-1.5 w-10 rounded-full bg-border" />
        </div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-foreground first-letter:uppercase">{label}</h2>
          <button onClick={onClose} aria-label="Fermer" className="touch-target flex items-center justify-center text-muted-foreground"><X size={20} /></button>
        </div>

        {showPlanned ? (
          <>
            <p className="bg-secondary rounded-xl p-4 text-base font-bold text-foreground mb-2">{plannedLabel}</p>
            {date === today && <button onClick={onStart} className={primary}>Démarrer la séance</button>}
            <button onClick={() => setChanging(true)} className={secondary}>Changer de séance</button>
            <button onClick={onRemove} className="w-full text-destructive font-semibold py-3 text-sm touch-target mt-2">Retirer du calendrier</button>
            <p className="text-xs text-muted-foreground text-center">Pas faite ce jour-là ? Elle s'efface.</p>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 bg-background rounded-xl p-1 mb-3">
              {(['muscu', 'cardio'] as const).map(t => (
                <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t} className={`h-11 rounded-lg text-sm font-semibold ${tab === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>
                  {t === 'muscu' ? 'Musculation' : 'Cardio'}
                </button>
              ))}
            </div>

            {tab === 'muscu' ? (
              past ? (
                <button onClick={onLogStrength} className={primary}>Saisir une séance</button>
              ) : (
                <>
                  {workoutTypes.map(wt => (
                    <button key={wt.id} onClick={() => setTypeId(wt.id)} aria-pressed={typeId === wt.id}
                      className="w-full min-h-14 flex items-center gap-3 bg-secondary rounded-xl px-4 mb-2 text-left text-sm font-semibold text-foreground border-2 border-transparent"
                      style={typeId === wt.id ? { borderColor: `hsl(${wt.color})` } : undefined}>
                      <span className="w-3.5 h-3.5 rounded shrink-0" style={{ backgroundColor: `hsl(${wt.color})` }} />
                      {wt.name}
                    </button>
                  ))}
                  <button onClick={() => typeId && onPlan({ workoutTypeId: typeId })} disabled={!typeId} className={primary}>Prévoir cette séance</button>
                </>
              )
            ) : (
              <>
                <div className="grid grid-cols-6 gap-2 mb-3">
                  {CARDIO_ACTIVITY_TYPES.map(({ type, icon: Icon = Activity }, i) => (
                    <button key={type} onClick={() => { setActivity(type); setDistance(''); }} aria-pressed={activity === type}
                      className={`${i < 3 ? 'col-span-2' : 'col-span-3'} flex flex-col items-center gap-1 py-3 rounded-xl text-xs font-semibold border ${activity === type ? 'bg-accent-blue/15 text-accent-blue border-accent-blue/60' : 'bg-secondary text-foreground border-transparent'}`}>
                      <Icon size={18} />{type}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mb-1">{logCardio ? 'Durée' : 'Durée visée'}</p>
                <DurationWheels totalSeconds={seconds} onChange={setSeconds} withSeconds={logCardio} />
                <label className="block text-xs text-muted-foreground mt-3 mb-3">
                  {logCardio ? 'Distance' : 'Distance visée'} ({swim ? 'm' : 'km'})
                  <input inputMode="decimal" value={distance} onChange={e => setDistance(e.target.value)} placeholder={swim ? '1000' : '5'}
                    className="mt-1 w-full bg-secondary text-foreground rounded-xl px-3 py-3 text-center text-lg font-mono outline-none" />
                </label>
                <button onClick={saveCardio} disabled={logCardio && seconds === 0} className={primary}>{logCardio ? 'Enregistrer le cardio' : 'Prévoir ce cardio'}</button>
              </>
            )}
            {date === today && <button onClick={onLogStrength} className={secondary}>Ajouter une séance déjà faite</button>}
          </>
        )}
      </div>
    </div>
  );
};

export default DaySheet;
