import { useState } from 'react';
import { Check, ChevronDown, ListChecks } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ProgramRow, ProgramSummary } from '@/lib/programSummary';

// Le menu des semaines, au même dessin que « ⋯ » : un pop-up de lignes à toucher.
const WeekMenu = ({ rows, shown, onShow }: { rows: ProgramRow[]; shown: number; onShow: (index: number) => void }) => {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Semaine affichée"
          className="btn-secondary-outline flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium"
        >
          {rows[shown].label}
          <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-52 rounded-xl border-border bg-secondary p-1 shadow-[0_12px_32px_-8px_hsl(0_0%_0%/0.7)]"
      >
        <ul>
          {rows.map((row, i) => (
            <li key={row.label}>
              <button
                type="button"
                aria-pressed={i === shown}
                onClick={() => { onShow(i); setOpen(false); }}
                className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm active:bg-accent-blue/20 ${
                  i === shown ? 'text-accent-blue' : 'text-foreground'
                }`}
              >
                <span className="flex-1">{row.label}</span>
                {row.current && <span className="text-[11px] text-muted-foreground">en cours</span>}
                <Check size={14} className={i === shown ? '' : 'invisible'} />
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
};

// Repliée par défaut : l'essentiel (où elle en est, son Training Max) tient dans l'en-tête.
// Dépliée, la carte 5/3/1 ne montre qu'une semaine, la sienne, les autres au menu déroulant.
const ProgramCard = ({ program, base }: { program: ProgramSummary; base: string }) => {
  const [open, setOpen] = useState(false);
  const current = Math.max(0, program.rows.findIndex(row => row.current));
  const [shown, setShown] = useState(current);
  const week = program.rows[shown]?.blocks ? program.rows[shown] : undefined;

  return (
    <section className="glass-card mb-4" aria-label={`Programme, ${program.exerciseName}, ${program.workoutName}`}>
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center gap-3 p-4 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <ListChecks size={12} className="shrink-0" />
            <span className="truncate">Programme · {program.workoutName}</span>
          </span>
          {program.exerciseName !== base && <span className="block text-[11px] text-muted-foreground">{program.exerciseName}</span>}
          <span className="mt-1 block text-[13px] font-semibold text-foreground">{program.title}</span>
        </span>
        <span className="shrink-0 rounded-lg bg-secondary px-2.5 py-1.5 text-right">
          <span className="block text-[10px] font-semibold text-muted-foreground">Training Max</span>
          {/* Magenta : le repère « où j'en suis » du programme, le seul de la carte. */}
          <span className="block whitespace-nowrap font-mono text-xl font-bold leading-tight text-primary">{program.trainingMax}</span>
        </span>
        <ChevronDown size={16} className={`shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="px-4 pb-3">
          {week ? (
            <>
              <div className="mb-2 flex items-center justify-between gap-2">
                <WeekMenu rows={program.rows} shown={shown} onShow={setShown} />
                <span className="text-right text-[11px] text-muted-foreground">{program.facts.join(' · ')}</span>
              </div>
              {/* Les trois séries sur une rangée. */}
              <ul aria-current={week.current ? 'true' : undefined} className="grid grid-cols-3 gap-1.5">
                {week.blocks!.map((block, i) => (
                  <li key={i} data-program-block className="rounded-lg bg-secondary px-1 py-1.5 text-center">
                    <span className="block font-mono text-[13px] font-bold leading-tight text-foreground">{block.load}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      × {/* Le nombre de reps ressort en magenta, quelle que soit la semaine. */}
                      <strong className="text-lg font-bold leading-tight text-primary">{block.reps}</strong>
                    </span>
                    <span className="ml-1.5 text-[10px] text-muted-foreground">{block.percent}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              {program.facts.map(fact => (
                <p key={fact} className="mb-2 text-[11px] text-muted-foreground">{fact}</p>
              ))}
              <dl className="space-y-1.5">
                {program.rows.map(row => (
                  <div key={row.label} className="rounded-lg bg-secondary/40 px-2.5 py-1.5">
                    <dt className="text-[11px] font-semibold text-muted-foreground">{row.label}</dt>
                    <dd className="flex flex-wrap gap-x-3 font-mono text-[11px] text-foreground">
                      {row.values?.map((value, i) => <span key={i} className="min-w-[5.5rem] whitespace-nowrap">{value}</span>)}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
      )}
    </section>
  );
};

export default ProgramCard;
