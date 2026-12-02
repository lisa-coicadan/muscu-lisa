import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ProgramRow, ProgramSummary } from '@/lib/programSummary';

// Le menu des semaines : un simple texte cyan à toucher (zone de 44 px), qui ouvre un pop-up de lignes.
const WeekMenu = ({ rows, shown, onShow }: { rows: ProgramRow[]; shown: number; onShow: (index: number) => void }) => {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Semaine affichée"
          className="flex min-h-11 items-center gap-1 text-sm text-accent-blue"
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

// « 70 kg » → le chiffre en gras, l'unité en petit à côté ; une charge sans « kg » reste telle quelle.
const Load = ({ value }: { value: string }) => {
  const match = value.match(/^(.*?)\s*kg$/);
  return (
    <span className="text-lg font-bold tabular-nums text-foreground">
      {match ? match[1] : value}
      {match && <span className="ml-0.5 text-xs font-normal text-muted-foreground">kg</span>}
    </span>
  );
};

// Une ligne comme celles d'en dessous (Vrai 1RM, Niveau) : le Training Max à droite, un
// chevron cyan. Dépliée, le contenu est posé dans un encadré gris clair pour qu'on voie
// ce qui est déplié. Une seule semaine 5/3/1 à la fois, la sienne ; les autres au menu.
const ProgramCard = ({ program, base }: { program: ProgramSummary; base: string }) => {
  const [open, setOpen] = useState(false);
  const current = Math.max(0, program.rows.findIndex(row => row.current));
  const [shown, setShown] = useState(current);
  const week = program.rows[shown]?.blocks ? program.rows[shown] : undefined;

  return (
    <section className="border-t border-border/50 first:border-t-0" aria-label={`Programme, ${program.exerciseName}, ${program.workoutName}`}>
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        className="flex min-h-12 w-full items-center gap-3 py-1.5 text-left"
      >
        <span className="min-w-0 flex-1 truncate text-sm text-foreground">
          Programme <span className="text-xs text-muted-foreground">· {program.title}</span>
          {program.exerciseName !== base && <span className="block truncate text-[11px] text-muted-foreground">{program.exerciseName} · {program.workoutName}</span>}
        </span>
        <span className="shrink-0 whitespace-nowrap font-mono text-sm font-bold text-foreground">TM {program.trainingMax}</span>
        <ChevronDown size={16} className={`shrink-0 text-accent-blue transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mb-2.5 mt-1 rounded-[14px] border border-white/[0.09] bg-white/[0.05] px-3">
          {week ? (
            <>
              <div className="flex min-h-11 items-center justify-between gap-2">
                <WeekMenu rows={program.rows} shown={shown} onShow={setShown} />
                {week.current && (
                  <span className="flex items-center gap-1.5 text-right text-xs text-muted-foreground">
                    <i className="inline-block h-1.5 w-1.5 rounded-full bg-primary" />
                    en cours
                  </span>
                )}
              </div>
              <ul aria-current={week.current ? 'true' : undefined}>
                {week.blocks!.map((block, i) => (
                  <li key={i} data-program-block className="flex min-h-12 items-center border-t border-white/[0.07]">
                    <span className="w-[22px] text-xs text-muted-foreground">{i + 1}</span>
                    <span className="w-[92px]"><Load value={block.load} /></span>
                    <span className="flex-1 text-[15px] text-foreground">
                      {block.reps} reps
                      {block.reps.endsWith('+') && <span className="ml-1.5 whitespace-nowrap text-[11px] text-warning">au max</span>}
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">{block.percent}</span>
                  </li>
                ))}
              </ul>
              {program.facts.length > 0 && (
                <p className="border-t border-white/[0.07] py-2 text-[11px] text-muted-foreground">{program.facts.join(' · ')}</p>
              )}
            </>
          ) : (
            <div className="py-2.5">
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
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default ProgramCard;
