import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { SessionLog, WorkoutType } from '@/lib/types';
import { applySort, keepTogether, machinesToSort, type SortDay, type SortProposal } from '@/lib/sortMachines';
import { machineNoun, restoreMarks } from '@/lib/otherMachine';
import { exerciseLabel } from '@/lib/freeHistory';

const kg = (n: number) => String(n).replace('.', ',');
const frDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const plural = (n: number) => `${n} séance${n > 1 ? 's' : ''}`;
const range = (days: SortDay[]) => {
  const weights = days.map(d => d.weight);
  const [low, high] = [Math.min(...weights), Math.max(...weights)];
  return low === high ? `${kg(low)} kg` : `${kg(low)} à ${kg(high)} kg`;
};

/** Un exercice : les machines proposées, à corriger avant d'enregistrer. */
const SortOne = ({ proposal, onSave, onSame }: { proposal: SortProposal; onSave: (machineOf: Record<string, number>, usual: number) => void; onSame: () => void }) => {
  const [machineOf, setMachineOf] = useState<Record<string, number>>(() => Object.fromEntries(proposal.days.map(d => [d.id, d.machine])));
  const [usual, setUsual] = useState(proposal.usual);
  const [shown, setShown] = useState<number | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const noun = machineNoun(proposal.set);
  const used = [...new Set(Object.values(machineOf))].sort((a, b) => Number(b === usual) - Number(a === usual) || a - b);
  const others = used.filter(m => m !== usual);
  const nameOf = (m: number) => (m === usual ? `${noun.charAt(0).toUpperCase()}${noun.slice(1)} habituelle` : `Autre ${noun}${others.length > 1 ? ` ${others.indexOf(m) + 1}` : ''}`);
  const move = (id: string, to: number) => {
    const next = { ...machineOf, [id]: to };
    setMachineOf(next);
    setMoving(null);
    // L'habituelle vidée de ses séances : une autre prend sa place.
    if (!Object.values(next).includes(usual)) setUsual(to);
  };

  return (
    <div className="px-4 pb-4">
      <div role="radiogroup" aria-label={`Ta ${noun} habituelle`} className="space-y-2">
        {used.map(m => {
          const days = proposal.days.filter(d => machineOf[d.id] === m);
          const open = shown === m;
          return (
            <div key={m} className={`rounded-xl border ${m === usual ? 'border-accent-blue/50 bg-accent-blue/10' : 'border-border'}`}>
              <button type="button" role="radio" aria-checked={m === usual} onClick={() => setUsual(m)} className="flex min-h-11 w-full items-center gap-3 px-3 pt-2 text-left">
                <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${m === usual ? 'border-accent-blue' : 'border-muted-foreground/60'}`}>
                  {m === usual && <span className="h-2.5 w-2.5 rounded-full bg-accent-blue" />}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-foreground">{nameOf(m)}</span>
                  <span className="block text-xs text-muted-foreground">{range(days)}</span>
                </span>
              </button>
              <button type="button" aria-expanded={open} aria-label={`${nameOf(m)} : ${open ? 'cacher' : 'voir'} ${plural(days.length)}`} onClick={() => { setShown(open ? null : m); setMoving(null); }} className="flex min-h-11 w-full items-center gap-1 pl-11 pr-3 text-xs text-accent-blue">
                {plural(days.length)} <ChevronDown size={12} aria-hidden className={open ? 'rotate-180' : ''} />
              </button>
              {open && (
                <ul className="divide-y divide-border/60 border-t border-border/60 px-3">
                  {days.map(d => (
                    <li key={d.id}>
                      <button type="button" aria-expanded={moving === d.id} onClick={() => setMoving(moving === d.id ? null : d.id)} className="flex min-h-11 w-full items-center gap-2 text-left text-sm">
                        <span className="flex-1 text-foreground">{frDate(d.date)}</span>
                        <span className="text-muted-foreground">{d.reps} × {kg(d.weight)} kg</span>
                        <span className="text-xs text-accent-blue">Déplacer</span>
                      </button>
                      {moving === d.id && (
                        <div className="flex flex-wrap gap-2 pb-3" role="group" aria-label={`Déplacer la séance du ${frDate(d.date)}`}>
                          {used.filter(x => x !== m).map(x => (
                            <button key={x} type="button" onClick={() => move(d.id, x)} className="min-h-11 rounded-full border border-border px-3 text-sm text-foreground">{nameOf(x)}</button>
                          ))}
                          {days.length > 1 && (
                            <button type="button" onClick={() => move(d.id, Math.max(...used) + 1)} className="min-h-11 rounded-full border border-border px-3 text-sm text-foreground">Encore une autre</button>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      <button type="button" onClick={() => onSave(machineOf, usual)} className="btn-neon touch-target mt-4 w-full rounded-2xl py-3 font-semibold">Enregistrer</button>
      <button type="button" onClick={onSame} className="mt-1 min-h-11 w-full text-sm text-muted-foreground">C’est la même {noun}</button>
    </div>
  );
};

/** Réglages > « Trier mes machines » : ranger les anciennes séances faites sur des machines différentes. */
const SortMachines = ({ sessions, workoutTypes, onChange }: { sessions: SessionLog[]; workoutTypes: WorkoutType[]; onChange: (sessions: SessionLog[]) => void }) => {
  const proposals = useMemo(() => machinesToSort(sessions, workoutTypes), [sessions, workoutTypes]);
  const [open, setOpen] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ before: SessionLog[]; label: string } | null>(null);
  const commit = (p: SortProposal, next: SessionLog[]) => {
    setUndo({ before: sessions, label: exerciseLabel(p.set) });
    setOpen(null);
    onChange(next);
  };

  return (
    <div>
      <h2 className="mb-1 text-center text-2xl font-bold text-foreground">Trier mes machines</h2>
      <p className="mb-5 text-center text-sm text-muted-foreground text-balance">
        {proposals.length ? 'Vérifie les machines devinées d’après tes poids, puis enregistre. Tes poids ne changent pas.' : 'Tout est trié.'}
      </p>
      {undo && (
        <div role="status" className="glass-card mb-3 flex items-center gap-2 px-4 py-1">
          <span className="flex-1 text-sm text-foreground">{undo.label} : c’est enregistré</span>
          <button type="button" onClick={() => { onChange(restoreMarks(sessions, undo.before)); setUndo(null); }} className="min-h-11 px-2 text-sm font-semibold text-accent-blue">Annuler</button>
        </div>
      )}
      <div className="space-y-3">
        {proposals.map(p => (
          <section key={p.key} className="glass-card" aria-label={exerciseLabel(p.set)}>
            <button type="button" aria-expanded={open === p.key} onClick={() => setOpen(open === p.key ? null : p.key)} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left">
              <span className="flex-1 text-sm font-semibold text-foreground">{exerciseLabel(p.set)}</span>
              <span className="text-xs text-muted-foreground">{p.machines} machines ?</span>
              <ChevronDown size={16} aria-hidden className={`text-accent-blue ${open === p.key ? 'rotate-180' : ''}`} />
            </button>
            {open === p.key && (
              <SortOne proposal={p} onSave={(machineOf, usual) => commit(p, applySort(sessions, p.set, machineOf, usual))} onSame={() => commit(p, keepTogether(sessions, p.set))} />
            )}
          </section>
        ))}
      </div>
    </div>
  );
};

export default SortMachines;
