import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, Bike, Footprints, Sparkles, TrendingUp, Waves } from 'lucide-react';
import type { SessionCardio, SessionLog, SessionMachine } from '@/lib/types';
import { cardioDetail, lastSameMachine, machineField, MACHINES } from '@/lib/sessionCardio';
import { formatCardioDuration } from '@/lib/cardio';
import { parseDecimalInput, sanitizeDecimalInput } from '@/lib/decimalInput';
import DurationWheels from './DurationWheels';

export const MACHINE_ICONS: Record<SessionMachine, typeof Footprints> = {
  Tapis: Footprints, Escaliers: TrendingUp, Rameur: Waves, Vélo: Bike, Elliptique: Activity, Autre: Sparkles,
};
const FIELD = { km: 'Distance (km)', m: 'Distance (m)', level: 'Niveau' };
const DEFAULT_MINUTES = 10;

const measureText = (c: SessionCardio) => {
  if (c.level) return String(c.level);
  if (!c.distanceKm) return '';
  return machineField(c.machine) === 'm' ? String(Math.round(c.distanceKm * 1000)) : String(c.distanceKm).replace('.', ',');
};

interface Props {
  /** Cardio à modifier ; absent = en ajouter un. */
  initial?: SessionCardio;
  /** Séances d'avant, la plus récente d'abord : pour « la dernière fois ». */
  earlier: SessionLog[];
  /** « Proposer à chaque séance … » ; absent quand on corrige une séance passée. */
  template?: { sessionName: string; has: (c: SessionCardio) => boolean };
  submitLabel: string;
  onSubmit: (c: SessionCardio, keep: boolean) => void;
  onClose: () => void;
}

// Feuille « Cardio en fin de séance » : la machine, la durée, une mesure facultative.
const SessionCardioSheet = ({ initial, earlier, template, submitLabel, onSubmit, onClose }: Props) => {
  const blank = (machine: SessionMachine): SessionCardio => ({ id: '', machine, durationMinutes: 0 });
  const [machine, setMachine] = useState<SessionMachine>(() =>
    initial?.machine ?? earlier.find(s => s.cardio?.length)?.cardio![0].machine ?? 'Tapis');
  const [customLabel, setCustomLabel] = useState(initial?.customLabel ?? '');
  const lastOf = (m: SessionMachine, label = customLabel) => lastSameMachine(earlier, { ...blank(m), customLabel: label.trim() || undefined });
  const [minutes, setMinutes] = useState(() => initial?.durationMinutes ?? lastOf(machine)?.durationMinutes ?? DEFAULT_MINUTES);
  // Tant qu'elle n'a pas touché la durée, changer de machine reprend celle de la dernière fois.
  const [touched, setTouched] = useState(!!initial);
  const [measure, setMeasure] = useState(initial ? measureText(initial) : '');
  const field = machineField(machine);
  const value = field ? parseDecimalInput(measure) : null;
  const current: SessionCardio = {
    id: initial?.id ?? `cardio-${Date.now()}`,
    machine,
    ...(machine === 'Autre' && customLabel.trim() ? { customLabel: customLabel.trim() } : {}),
    durationMinutes: minutes,
    ...(value ? (field === 'level' ? { level: value } : { distanceKm: field === 'm' ? value / 1000 : value }) : {}),
  };
  const [keepChoice, setKeep] = useState<boolean | null>(null);
  const keep = keepChoice ?? !!template?.has(current);
  const last = lastOf(machine);

  const pick = (m: SessionMachine) => {
    setMachine(m);
    if (machineField(m) !== field) setMeasure('');
    if (!touched) setMinutes(lastOf(m)?.durationMinutes ?? DEFAULT_MINUTES);
  };

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  // Dans la page elle-même, au-dessus de la barre d'onglets : sinon elle cache « Annuler ».
  return createPortal(
    <div className="fixed inset-0 bg-black/55 z-[60] flex items-end justify-center p-2 animate-fade-in" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="session-cardio-title" onClick={e => e.stopPropagation()}
        className="popup-card popup-sheet max-h-[92dvh] overflow-y-auto !text-left">
        <h3 id="session-cardio-title" className="popup-title text-center">Cardio en fin de séance</h3>
        <div role="group" aria-label="Machine" className="mt-4 grid grid-cols-3 gap-2">
          {MACHINES.map(({ type }) => {
            const Icon = MACHINE_ICONS[type];
            return (
              <button key={type} type="button" aria-pressed={machine === type} onClick={() => pick(type)}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl border text-xs font-semibold transition-colors ${machine === type ? 'border-accent-blue bg-accent-blue/15 text-accent-blue' : 'border-transparent bg-secondary text-foreground'}`}>
                <Icon size={18} aria-hidden="true" />{type}
              </button>
            );
          })}
        </div>
        {machine === 'Autre' && (
          <input aria-label="Nom du cardio" value={customLabel} maxLength={30} onChange={e => setCustomLabel(e.target.value)} placeholder="Corde à sauter, SkiErg…"
            className="mt-2 h-12 w-full rounded-xl bg-secondary px-3 text-base text-foreground outline-none" />
        )}
        <div className="mt-3">
          <DurationWheels totalSeconds={Math.round(minutes * 60)} onChange={t => { setTouched(true); setMinutes(t / 60); }} />
        </div>
        {last && (
          <p className="text-center text-xs text-muted-foreground">
            La dernière fois : {[formatCardioDuration(last.durationMinutes), cardioDetail(last)].filter(Boolean).join(' · ')}
          </p>
        )}
        {field && (
          <label className="mt-3 flex min-h-[52px] items-center justify-between gap-3 rounded-2xl bg-secondary px-4 text-sm text-foreground">
            <span>{FIELD[field]} <span className="text-muted-foreground">· facultatif</span></span>
            <input type="text" inputMode={field === 'km' ? 'decimal' : 'numeric'} value={measure} onChange={e => setMeasure(sanitizeDecimalInput(e.target.value))} placeholder="—"
              className="h-11 w-20 bg-transparent text-right text-lg font-semibold tabular-nums text-foreground outline-none" />
          </label>
        )}
        {template && (
          <button type="button" role="switch" aria-checked={keep} onClick={() => setKeep(!keep)}
            className="mt-2 flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl bg-secondary px-4 text-left text-sm text-foreground">
            <span>Proposer à chaque séance {template.sessionName}</span>
            <span aria-hidden="true" className={`flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors ${keep ? 'justify-end bg-accent-blue' : 'bg-muted-foreground/40'}`}>
              <span className="h-6 w-6 rounded-full bg-white" />
            </span>
          </button>
        )}
        <div className="popup-actions">
          <button type="button" disabled={minutes <= 0} onClick={() => onSubmit(current, keep)} className="popup-main btn-neon disabled:opacity-40">{submitLabel}</button>
          <button type="button" onClick={onClose} className="popup-quiet">Annuler</button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default SessionCardioSheet;
