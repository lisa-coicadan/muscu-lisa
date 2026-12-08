import { useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { PlannedSession, SessionLog, WorkoutType } from '@/lib/types';
import { exerciseTarget, lastDoneLabel, nextLogicalType } from '@/lib/sessionHome';
import { formatCardioDistance, formatCardioDuration } from '@/lib/cardio';

interface Props {
  types: WorkoutType[];
  sessions: SessionLog[];
  plannedToday?: PlannedSession;
  pastDate: string | null;
  simple: boolean;
  deloadIds?: string[];
  onStart: (type: WorkoutType) => void;
  onStartCardio: (cardio: NonNullable<PlannedSession['cardio']>) => void;
}

const CARDIO = 'cardio';
const chipClass = 'text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0';
const press = 'transition-transform active:scale-[0.98]';

// Une seule séance ouverte à la fois : celle prévue, sinon la plus ancienne. En saisie pour
// une date passée, tout reste replié. L'ordre ne change pas quand on en ouvre une autre.
const SessionHomeList = ({ types, sessions, plannedToday, pastDate, simple, deloadIds, onStart, onStartCardio }: Props) => {
  const today = new Date().toISOString().split('T')[0];
  const plan = pastDate ? undefined : plannedToday;
  const cardio = plan?.cardio;
  const planned = types.find(t => t.id === plan?.workoutTypeId);
  const featured = pastDate || cardio ? undefined : planned ?? nextLogicalType(types, sessions);
  const ordered = featured ? [featured, ...types.filter(t => t !== featured)] : types;
  const initial = cardio ? CARDIO : featured?.id ?? null;

  // Le choix d'ouverture est oublié dès que la situation change (date, plan du jour).
  const key = `${pastDate}|${initial}`;
  const [choice, setChoice] = useState<{ key: string; id: string | null }>();
  const openId = choice?.key === key ? choice.id : initial;
  const toggle = (id: string) => setChoice({ key, id: openId === id ? null : id });

  const row = (id: string, color: string, name: string, detail: string, chip?: string, warning?: boolean) => (
    <button
      onClick={() => toggle(id)}
      aria-expanded={false}
      className={`glass-card w-full flex items-center gap-3 px-3.5 py-3 min-h-[62px] text-left ${press} ${warning ? 'border-warning/40 bg-warning/5' : ''}`}
    >
      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: `hsl(${color})` }} />
      <span className="flex-1 min-w-0">
        <span className="block text-foreground font-semibold">{name}</span>
        <span className="block text-xs text-muted-foreground truncate">{detail}</span>
      </span>
      {chip && <span className={chipClass} style={{ color: `hsl(${color})`, backgroundColor: `hsl(${color} / 0.12)` }}>{chip}</span>}
      <ChevronRight size={18} className="text-muted-foreground shrink-0" />
    </button>
  );

  const card = (id: string, color: string, name: string, meta: string, chip: string | undefined, children: React.ReactNode, extra = '') => (
    <div className={`glass-card p-4 ${extra}`} style={{ backgroundImage: `linear-gradient(165deg, hsl(${color} / 0.18), transparent 62%)` }}>
      <button onClick={() => toggle(id)} aria-expanded className="block w-full text-left min-h-[44px] mb-2">
        {chip && <span className={`${chipClass} inline-block mb-2`} style={{ color: `hsl(${color})`, backgroundColor: `hsl(${color} / 0.14)` }}>{chip}</span>}
        <span className="block text-2xl font-bold tracking-tight text-foreground">{name}</span>
        <span className="block text-xs text-muted-foreground mt-0.5">{meta}</span>
      </button>
      {children}
    </div>
  );

  const CYAN = 'var(--accent-blue)';
  const cardioTargets = cardio && [
    cardio.durationMinutes ? ['Durée visée', formatCardioDuration(cardio.durationMinutes)] : null,
    cardio.distanceKm ? ['Distance visée', formatCardioDistance(cardio.distanceKm, cardio.activityType)] : null,
  ].filter(Boolean) as string[][];

  return (
    <div className="space-y-2">
      {cardio && (openId !== CARDIO
        ? row(CARDIO, CYAN, cardio.activityType, 'Cardio', 'Prévue')
        : card(CARDIO, CYAN, cardio.activityType, 'Cardio', "Prévue aujourd'hui", <>
            {cardioTargets!.map(([label, value]) => (
              <div key={label} className="flex justify-between text-sm py-2 border-t border-border/60">
                <span className="text-foreground">{label}</span><span className="text-muted-foreground">{value}</span>
              </div>
            ))}
            <button onClick={() => onStartCardio(cardio)} className={`w-full btn-neon font-semibold py-3 rounded-full text-sm mt-3 touch-target ${press}`}>
              Noter mon activité
            </button>
          </>))}
      {ordered.map(type => {
        const isDeload = !!deloadIds?.includes(type.id);
        const isPlanned = planned === type;
        const isTestMax = isPlanned && !simple && !!plan?.testMaxMode;
        const isNext = !planned && featured === type;
        const open = openId === type.id;
        const count = type.exercises.length;
        return (
          <div key={type.id}>
            {isTestMax && (
              <div className="flex items-center gap-2 bg-warning/10 border border-warning/30 rounded-xl px-3 py-2 mb-1.5">
                <span className="text-xs font-semibold text-warning">🎯 Tester un 1RM</span>
                <span className="text-[10px] text-warning/80">— repère indicatif, à confirmer en séance</span>
              </div>
            )}
            {!open
              ? row(type.id, type.color, type.name, type.exercises.map(e => e.name).join(' · '),
                  isDeload ? 'Deload' : isPlanned ? 'Prévue' : isNext ? 'À faire' : undefined, isDeload)
              : card(type.id, type.color, type.name,
                  `${count} exercice${count > 1 ? 's' : ''} · ${lastDoneLabel(sessions, type.id, today)}`,
                  isDeload ? 'Deload' : isPlanned ? "Prévue aujourd'hui" : isNext ? 'À faire ensuite' : undefined,
                  <>
                    <ul>
                      {type.exercises.map(ex => {
                        const target = exerciseTarget(ex);
                        return (
                          <li key={ex.id} className="flex justify-between gap-3 text-sm py-2 border-t border-border/60">
                            <span className="text-foreground min-w-0">{ex.name}</span>
                            <span className={`shrink-0 tabular-nums ${target.isMethod ? 'text-primary font-bold' : 'text-muted-foreground'}`}>{target.text}</span>
                          </li>
                        );
                      })}
                    </ul>
                    <button onClick={() => onStart(type)} className={`w-full btn-neon font-semibold py-3 rounded-full text-sm mt-3 flex items-center justify-center gap-1.5 touch-target ${press}`}>
                      <Check size={14} /> Démarrer la séance
                    </button>
                  </>,
                  isDeload ? 'border-warning/40' : isTestMax ? 'border-2 border-warning/50' : '')}
          </div>
        );
      })}
    </div>
  );
};

export default SessionHomeList;
