import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ProgramCycle, ProgramSummary } from '@/lib/programSummary';

interface MenuItem {
  label: string;
  /** Petite mention à droite : « en cours », « à venir »… */
  note?: string;
  /** Le cycle ou la semaine où elle en est : en magenta dans le menu. */
  current?: boolean;
}

// Un menu de choix (semaines, cycles) : un simple texte cyan à toucher (zone de 44 px), qui ouvre un pop-up de lignes.
const PickMenu = ({ items, shown, onShow, ariaLabel }: { items: MenuItem[]; shown: number; onShow: (index: number) => void; ariaLabel: string }) => {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          className={`flex min-h-11 items-center gap-1 text-sm ${items[shown].current ? 'text-primary' : 'text-accent-blue'}`}
        >
          {items[shown].label}
          <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-72 w-56 overflow-y-auto rounded-xl border-border bg-secondary p-1 shadow-[0_12px_32px_-8px_hsl(0_0%_0%/0.7)]"
      >
        <ul>
          {items.map((item, i) => (
            <li key={item.label}>
              <button
                type="button"
                aria-pressed={i === shown}
                onClick={() => { onShow(i); setOpen(false); }}
                className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm active:bg-accent-blue/20 ${
                  item.current ? 'text-primary' : i === shown ? 'text-accent-blue' : 'text-foreground'
                }`}
              >
                <span className="flex-1">{item.label}</span>
                {item.note && <span className={`text-[11px] ${item.current ? 'text-primary' : 'text-muted-foreground'}`}>{item.note}</span>}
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
  // 5/3/1 : les cycles passés (Training Max recalculé), le cycle en cours et les suivants.
  const cycles = program.cycles;
  const currentCycle = Math.max(0, cycles?.findIndex(c => c.status === 'current') ?? 0);
  const [shownCycle, setShownCycle] = useState(currentCycle);
  const cycle: ProgramCycle | undefined = cycles?.[shownCycle];
  const rows = cycle?.rows ?? program.rows;
  const week = rows[shown]?.blocks ? rows[shown] : undefined;
  const future = cycle?.status === 'future';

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
                <div className="flex items-center gap-4">
                  {cycles && cycles.length > 1 && (
                    <PickMenu
                      ariaLabel="Cycle affiché"
                      shown={shownCycle}
                      onShow={setShownCycle}
                      items={cycles.map(c => ({
                        label: `Cycle ${c.number}`,
                        note: c.status === 'current' ? 'en cours' : c.status === 'future' ? 'à venir' : undefined,
                        current: c.status === 'current',
                      }))}
                    />
                  )}
                  <PickMenu
                    ariaLabel="Semaine affichée"
                    shown={shown}
                    onShow={setShown}
                    items={rows.map(row => ({ label: row.label, note: row.current ? 'en cours' : undefined, current: row.current }))}
                  />
                </div>
                {week.current && (
                  <span className="flex items-center gap-1.5 text-right text-xs text-muted-foreground">
                    <i className="inline-block h-1.5 w-1.5 rounded-full bg-primary" />
                    en cours
                  </span>
                )}
              </div>
              {cycle && cycle.status !== 'current' && (
                <p className="pb-1.5 text-[11px] text-muted-foreground">
                  TM {cycle.trainingMax} · {future ? 'prévision si tu valides chaque cycle' : 'estimé : le TM exact de ce cycle n\u2019est pas gardé'}
                </p>
              )}
              <ul aria-current={week.current ? 'true' : undefined} className={future ? 'opacity-50' : undefined}>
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
