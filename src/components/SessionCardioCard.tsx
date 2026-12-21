import { useEffect, useState } from 'react';
import { Check, Pencil, Play, Trash2 } from 'lucide-react';
import type { SessionCardio } from '@/lib/types';
import { cardioDetail, finishCardio, machineLabel, secondsLeft } from '@/lib/sessionCardio';
import { formatCardioDuration } from '@/lib/cardio';
import { wakeAudioForTap } from '@/lib/beep';
import { MACHINE_ICONS } from './SessionCardioSheet';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

interface Props {
  cardio: SessionCardio;
  last: SessionCardio | null;
  onChange: (c: SessionCardio) => void;
  onEdit: () => void;
  onRemove: () => void;
}

// Le cardio dans la séance en cours : un chrono facultatif, ou « C'est fait » directement.
// Le départ du chrono est gardé dans le brouillon : il reprend au bon endroit même app fermée.
const SessionCardioCard = ({ cardio, last, onChange, onEdit, onRemove }: Props) => {
  const [now, setNow] = useState(Date.now());
  const running = !!cardio.startedAt && !cardio.done;
  const left = secondsLeft(cardio, now);

  // Seulement l'affichage : la fin et le bip sont dans SessionCardioTimer.
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [running, cardio.startedAt]);

  const label = machineLabel(cardio);
  const Icon = MACHINE_ICONS[cardio.machine];
  return (
    <section aria-label={`Cardio : ${label}`} className="glass-card mb-3 p-4" style={{ border: `1px solid hsl(var(--accent-blue) / ${cardio.done ? 0.25 : 0.55})` }}>
      <div className="flex items-center gap-3">
        <Icon size={20} className="shrink-0 text-accent-blue" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-foreground">{label}</p>
          <p className="text-xs text-muted-foreground">
            {[formatCardioDuration(cardio.durationMinutes), cardioDetail(cardio), last && `dernière : ${formatCardioDuration(last.durationMinutes)}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <button type="button" onClick={onEdit} aria-label={`Modifier ${label}`} className="flex h-11 w-11 items-center justify-center text-muted-foreground"><Pencil size={16} /></button>
        <button type="button" onClick={onRemove} aria-label={`Retirer ${label}`} className="-mr-2 flex h-11 w-11 items-center justify-center text-muted-foreground"><Trash2 size={16} /></button>
      </div>
      {running && <p role="timer" aria-label="Temps restant" className="mt-2 text-center text-5xl font-bold tabular-nums tracking-tight text-foreground">{clock(left)}</p>}
      {cardio.done ? (
        <button type="button" aria-pressed onClick={() => onChange({ ...cardio, done: undefined })}
          className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-success/15 text-sm font-semibold text-success">
          <Check size={16} /> Fait
        </button>
      ) : (
        <div className="mt-3 flex gap-2">
          {!running && (
            <button type="button" onClick={() => { wakeAudioForTap(); onChange({ ...cardio, startedAt: Date.now() }); }}
              className="btn-secondary-outline flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold">
              <Play size={15} /> Démarrer
            </button>
          )}
          <button type="button" onClick={() => onChange(finishCardio(cardio, Date.now()))}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-accent-blue text-sm font-bold text-background">
            <Check size={16} /> C’est fait
          </button>
        </div>
      )}
    </section>
  );
};

export default SessionCardioCard;
