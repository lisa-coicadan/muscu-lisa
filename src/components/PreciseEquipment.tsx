import { useState } from 'react';
import { EQUIPMENT_LABELS, type ExerciseEquipment, type SessionLog } from '@/lib/types';
import { assignEquipment, equipmentOptions, suggestEquipment, unspecifiedSessions } from '@/lib/equipment';
import { formatWeightDisplay } from '@/lib/exerciseNormalize';

const frDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

/** « Préciser » : rattache à un matériel les séances passées qui n'en ont pas. */
const PreciseEquipment = ({ sessions, base, onChange }: { sessions: SessionLog[]; base: string; onChange: (sessions: SessionLog[]) => void }) => {
  const found = unspecifiedSessions(sessions, base);
  const [open, setOpen] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [choice, setChoice] = useState<ExerciseEquipment | undefined>(() => suggestEquipment(base));
  const [before, setBefore] = useState<SessionLog[] | null>(null);
  const picked = found.filter(f => !skipped.includes(f.sessionId));
  const plural = (n: number) => `${n} séance${n > 1 ? 's' : ''}`;

  const undo = before && (
    <button type="button" className="mb-3 min-h-11 text-sm text-accent-blue underline" onClick={() => { onChange(before); setBefore(null); }}>
      Annuler l’attribution
    </button>
  );
  if (found.length === 0) return undo || null;
  if (!open) {
    return (
      <div>
        <button type="button" className="mb-3 min-h-11 text-sm text-accent-blue underline" onClick={() => setOpen(true)}>
          Préciser le matériel ({plural(found.length)})
        </button>
        {undo}
      </div>
    );
  }
  return (
    <section className="glass-card mb-3 p-3" aria-label="Préciser le matériel">
      <p className="text-sm font-semibold text-foreground">{plural(found.length)} sans matériel</p>
      <ul className="my-2 divide-y divide-border/70">
        {found.map(f => (
          <li key={f.sessionId}>
            <label className="flex min-h-11 items-center gap-3 py-1.5">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0"
                checked={!skipped.includes(f.sessionId)}
                onChange={() => setSkipped(s => (s.includes(f.sessionId) ? s.filter(x => x !== f.sessionId) : [...s, f.sessionId]))}
              />
              <span className="text-sm text-foreground">
                {frDate(f.date)}
                <span className="block text-xs text-muted-foreground">
                  {f.sets.map(s => `${formatWeightDisplay(s.weight, s.exerciseName)} × ${s.reps}`).join(' · ')}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Matériel utilisé">
        {equipmentOptions(base).map(eq => (
          <button
            key={eq}
            type="button"
            role="radio"
            aria-checked={choice === eq}
            onClick={() => setChoice(eq)}
            className={`min-h-11 rounded-full border px-3 text-sm ${choice === eq ? 'border-accent-blue bg-accent-blue/10 text-accent-blue' : 'border-border text-foreground'}`}
          >
            {EQUIPMENT_LABELS[eq]}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Tes records et ton tonnage seront recalculés.{choice === 'halteres' && ' Les charges sont lues comme le poids d’un seul haltère.'}</p>
      <button
        type="button"
        disabled={!choice || picked.length === 0}
        className="mt-3 min-h-11 w-full rounded-xl bg-primary font-semibold text-primary-foreground disabled:opacity-50"
        onClick={() => { setBefore(sessions); onChange(assignEquipment(sessions, picked, choice!)); setOpen(false); setSkipped([]); }}
      >
        Attribuer {plural(picked.length)}
      </button>
      <button type="button" className="min-h-11 w-full text-sm text-muted-foreground" onClick={() => setOpen(false)}>Plus tard</button>
    </section>
  );
};

export default PreciseEquipment;
