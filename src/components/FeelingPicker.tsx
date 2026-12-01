import { useState } from 'react';
import { Plus } from 'lucide-react';
import { FEELINGS, FeelingRecord, keepReasons, reasonChoices } from '@/lib/feeling';
import { Feeling, FeelingReason } from '@/lib/types';

const DOT_EYES = <path d="M9 9.5h.01M15 9.5h.01" strokeWidth={2.6} />;

// Cinq visages au trait, qui se distinguent par la bouche (et les yeux en croix d'« À plat »).
const FACES: Record<Feeling, JSX.Element> = {
  1: (
    <>
      <path d="m7.8 8 2.6 2.6M10.4 8 7.8 10.6M13.6 8l2.6 2.6M16.2 8l-2.6 2.6" strokeWidth={1.7} />
      <path d="M16.5 17.5s-1.5-3.8-4.5-3.8-4.5 3.8-4.5 3.8" />
    </>
  ),
  2: <>{DOT_EYES}<path d="M8 16.8q4-3.4 8 0" /></>,
  3: <>{DOT_EYES}<path d="M8 15h8" /></>,
  4: <>{DOT_EYES}<path d="M8 14s1.5 2.4 4 2.4S16 14 16 14" /></>,
  5: <>{DOT_EYES}<path d="M17.5 13.5a5.5 5.5 0 0 1-11 0Z" /></>,
};

const QUESTION = 'Comment tu t’es senti·e ?';

interface FeelingPickerProps {
  value: FeelingRecord;
  onChange: (value: FeelingRecord) => void;
}

// La forme d'une séance : un toucher suffit, les raisons sont facultatives. Rien n'est
// présélectionné, et retoucher le visage choisi efface la réponse.
const FeelingPicker = ({ value: { feeling, feelingReasons = [] }, onChange }: FeelingPickerProps) => {
  const [moreOpen, setMoreOpen] = useState(false);
  // Sur « Normal » il n'y a souvent rien à expliquer : les raisons restent à un toucher.
  const showReasons = feeling !== undefined && (feeling !== 3 || moreOpen || feelingReasons.length > 0);

  const pick = (next: Feeling) => {
    if (next === feeling) return onChange({ feeling: undefined, feelingReasons: undefined });
    const kept = keepReasons(feelingReasons, next);
    onChange({ feeling: next, feelingReasons: kept.length > 0 ? kept : undefined });
  };

  const toggle = (reason: FeelingReason) => {
    const next = feelingReasons.includes(reason) ? feelingReasons.filter(r => r !== reason) : [...feelingReasons, reason];
    onChange({ feeling, feelingReasons: next.length > 0 ? next : undefined });
  };

  return (
    <div role="group" aria-label={QUESTION}>
      <p className="mb-2 text-xs text-muted-foreground">{QUESTION}</p>
      <div className="grid grid-cols-5 gap-1">
        {FEELINGS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={feeling === value}
            onClick={() => pick(value)}
            className={`flex min-h-[62px] flex-col items-center justify-center gap-1 rounded-xl border transition-transform active:scale-95 ${
              feeling === value ? 'border-accent-blue bg-accent-blue/15 text-accent-blue' : 'border-transparent bg-secondary text-muted-foreground'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="10" />
              {FACES[value]}
            </svg>
            <span className="whitespace-nowrap text-[10px] leading-tight tracking-tight">{label}</span>
          </button>
        ))}
      </div>

      {feeling === 3 && !showReasons && (
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="mt-1 flex min-h-11 items-center gap-1 text-xs text-accent-blue"
        >
          <Plus size={14} /> Ajouter une raison
        </button>
      )}

      {showReasons && (
        <>
          <p className="mb-1.5 mt-3 text-[11px] text-muted-foreground">Pourquoi ? (facultatif, plusieurs choix possibles)</p>
          <div className={`grid gap-1.5 ${feeling >= 4 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {reasonChoices(feeling).map(({ key, label, examples }) => {
              const active = feelingReasons.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggle(key)}
                  className={`flex min-h-11 flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 text-center transition-transform active:scale-95 ${
                    active ? 'border-accent-blue bg-accent-blue/15' : 'border-transparent bg-secondary'
                  }`}
                >
                  <span className={`text-xs font-semibold ${active ? 'text-accent-blue' : 'text-foreground'}`}>{label}</span>
                  <span className="text-[10px] leading-tight text-muted-foreground">{examples}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

export default FeelingPicker;
