import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { SessionLog, WorkoutType } from '@/lib/types';
import { applySort, canBeUnilateral, isAboutHalf, keepTogether, machinesToSort, type SortDay, type SortProposal } from '@/lib/sortMachines';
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
const SortOne = ({ proposal, onSave, onSame }: { proposal: SortProposal; onSave: (machineOf: Record<string, number>, usual: number, unilateral: number[], usually: boolean) => void; onSame: () => void }) => {
  const [machineOf, setMachineOf] = useState<Record<string, number>>(() => Object.fromEntries(proposal.days.map(d => [d.id, d.machine])));
  const [picked, setPicked] = useState(proposal.usual);
  const [oneSide, setOneSide] = useState<number[]>([]);
  // Un numéro n'est jamais repris, même quand sa machine a été vidée.
  const [lastNumber, setLastNumber] = useState(proposal.machines - 1);
  const [shown, setShown] = useState<number | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const noun = machineNoun(proposal.set);
  const all = [...new Set(Object.values(machineOf))].sort((a, b) => a - b);
  const daysOf = (m: number) => proposal.days.filter(d => machineOf[d.id] === m);
  const weightsOf = (m: number) => daysOf(m).map(d => d.weight);
  const count = (m: number) => daysOf(m).length;
  const half = (m: number, of: number) => canBeUnilateral(proposal.set) && isAboutHalf(weightsOf(m), weightsOf(of));
  // L'habituelle elle-même peut être en unilatéral : la vraie est alors celle deux fois plus lourde.
  const double = all.filter(m => m !== picked && half(picked, m)).sort((a, b) => count(b) - count(a))[0];
  const usual = oneSide.includes(picked) && double !== undefined ? double : picked;
  // Toujours la moitié de l'habituelle : une variante se range avec elle, jamais avec une autre machine.
  const sided = all.filter(m => m !== usual && oneSide.includes(m) && half(m, usual));
  const asks = (m: number) => (m === usual ? !sided.length && double !== undefined : half(m, usual));
  const whole = all.filter(m => !sided.includes(m));
  const used = [usual, ...all.filter(m => m !== usual)];
  const others = whole.filter(m => m !== usual);
  const nameOf = (m: number) => {
    if (sided.includes(m)) return 'En unilatéral';
    return m === usual ? `${noun.charAt(0).toUpperCase()}${noun.slice(1)} habituelle` : `Autre ${noun}${others.length > 1 ? ` ${others.indexOf(m) + 1}` : ''}`;
  };
  const move = (id: string, to: number) => {
    const next = { ...machineOf, [id]: to };
    setMachineOf(next);
    setLastNumber(Math.max(lastNumber, to));
    setMoving(null);
    // L'habituelle vidée de ses séances : une autre prend sa place.
    if (!Object.values(next).includes(picked)) setPicked(to);
  };
  const setSided = (m: number, on: boolean) => setOneSide(on ? [...oneSide, m] : oneSide.filter(x => x !== m));

  return (
    <div className="px-4 pb-4">
      <div role="radiogroup" aria-label={`Ta ${noun} habituelle`} className="space-y-2">
        {used.map(m => {
          const days = daysOf(m);
          const open = shown === m;
          const isSided = sided.includes(m);
          const title = (
            <span>
              <span className="block text-sm font-semibold text-foreground">{nameOf(m)}</span>
              <span className="block text-xs text-muted-foreground">{range(days)}{isSided && ` par côté, même ${noun}`}</span>
            </span>
          );
          return (
            <div key={m} className={`rounded-xl border ${m === usual ? 'border-accent-blue/50 bg-accent-blue/10' : 'border-border'}`}>
              {isSided ? <div className="flex min-h-11 items-center pl-11 pr-3 pt-2">{title}</div> : (
                <button type="button" role="radio" aria-checked={m === usual} onClick={() => setPicked(m)} className="flex min-h-11 w-full items-center gap-3 px-3 pt-2 text-left">
                  <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${m === usual ? 'border-accent-blue' : 'border-muted-foreground/60'}`}>
                    {m === usual && <span className="h-2.5 w-2.5 rounded-full bg-accent-blue" />}
                  </span>
                  {title}
                </button>
              )}
              {asks(m) && (
                <div className="pl-11 pr-3 pt-2">
                  <p className="text-xs text-foreground">Environ la moitié du poids. C’était en unilatéral ?</p>
                  <div className="mt-1 flex flex-wrap gap-2" role="group" aria-label={`${range(days)} : en unilatéral ?`}>
                    {([[true, 'Oui, unilatéral'], [false, 'Non']] as const).map(([on, label]) => (
                      <button key={label} type="button" aria-pressed={isSided === on} onClick={() => setSided(m, on)} className={`min-h-11 rounded-full border px-3 text-sm ${isSided === on ? 'border-accent-blue bg-accent-blue/10 text-accent-blue' : 'border-border text-foreground'}`}>{label}</button>
                    ))}
                  </div>
                </div>
              )}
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
                            <button type="button" onClick={() => move(d.id, lastNumber + 1)} className="min-h-11 rounded-full border border-border px-3 text-sm text-foreground">Encore une autre</button>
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
      <button type="button" onClick={() => onSave(machineOf, usual, sided, sided.includes(picked))} className="btn-neon touch-target mt-4 w-full rounded-2xl py-3 font-semibold">Enregistrer</button>
      <button type="button" onClick={onSame} className="mt-1 min-h-11 w-full text-sm text-muted-foreground">C’est la même {noun}</button>
    </div>
  );
};

/** Réglages > « Trier mes machines » : ranger les anciennes séances faites sur des machines différentes. */
const SortMachines = ({ sessions, workoutTypes, onChange }: { sessions: SessionLog[]; workoutTypes: WorkoutType[]; onChange: (sessions: SessionLog[]) => void }) => {
  const proposals = useMemo(() => machinesToSort(sessions, workoutTypes), [sessions, workoutTypes]);
  const [open, setOpen] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ before: SessionLog[]; label: string; usually: boolean } | null>(null);
  const commit = (p: SortProposal, next: SessionLog[], usually = false) => {
    setUndo({ before: sessions, label: exerciseLabel(p.set), usually });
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
          <span className="flex-1 text-sm text-foreground">
            {undo.label} : c’est enregistré
            {undo.usually && <span className="block py-1 text-xs text-muted-foreground">Toujours en unilatéral ? Coche « Unilatéral » sur cet exercice dans ton programme.</span>}
          </span>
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
              <SortOne proposal={p} onSave={(machineOf, usual, unilateral, usually) => commit(p, applySort(sessions, p.set, machineOf, usual, unilateral), usually)} onSame={() => commit(p, keepTogether(sessions, p.set))} />
            )}
          </section>
        ))}
      </div>
    </div>
  );
};

export default SortMachines;
