import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { EQUIPMENT_LABELS, type AppData, type Exercise, type ExerciseEquipment, type SessionLog, type SetLog, type WorkoutType } from '@/lib/types';
import { applySort, keepTogether, type SortDay, type SortProposal } from '@/lib/sortMachines';
import { applyTags, forgetEquipment, keepUsual, machinesOf, programLacks, sessionsToSort, tagProgram, untagProgram, type GroupTags, type ProgramTags, type SortItem } from '@/lib/sortSessions';
import { equipmentOptions } from '@/lib/equipment';
import { canBeUnilateral, isAboutHalf, machineCanDiffer, machineNoun, restoreMarks } from '@/lib/otherMachine';
import { exerciseLabel } from '@/lib/freeHistory';
import { otherMachineLabel } from '@/lib/exerciseNormalize';

type ListedDay = Pick<SortDay, 'id' | 'date' | 'weight' | 'reps'> & { low?: number };
/** Le matériel à mettre aussi dans le programme, par exercice. */
type Tags = Record<string, ProgramTags>;
type Edit = (sessions: SessionLog[]) => SessionLog[];
const kg = (n: number) => String(n).replace('.', ',');
const frDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const plural = (n: number) => `${n} séance${n > 1 ? 's' : ''}`;
const range = (days: ListedDay[]) => {
  const weights = days.map(d => d.weight);
  const [low, high] = [Math.min(...weights), Math.max(...weights)];
  return low === high ? `${kg(low)} kg` : `${kg(low)} à ${kg(high)} kg`;
};
const pill = 'min-h-11 rounded-full border px-3 text-sm';

/** Les séances d'un groupe ; en toucher une permet de la déplacer. */
const DayList = ({ days, targets, extra, onMove }: { days: ListedDay[]; targets: [number, string][]; extra?: [number, string]; onMove: (id: string, to: number) => void }) => {
  const [moving, setMoving] = useState<string | null>(null);
  const places = extra ? [...targets, extra] : targets;
  return (
    <ul className="divide-y divide-border/60 border-t border-border/60 px-3">
      {days.map(d => (
        <li key={d.id}>
          <button type="button" disabled={!places.length} aria-expanded={moving === d.id} onClick={() => setMoving(moving === d.id ? null : d.id)} className="flex min-h-11 w-full items-center gap-2 text-left text-sm">
            <span className="flex-1 text-foreground">{frDate(d.date)}</span>
            <span className="text-muted-foreground">{d.low ? `${kg(d.low)} à ` : `${d.reps} × `}{kg(d.weight)} kg</span>
            {places.length > 0 && <span className="text-xs text-accent-blue">Déplacer</span>}
          </button>
          {moving === d.id && (
            <div className="flex flex-wrap gap-2 pb-3" role="group" aria-label={`Déplacer la séance du ${frDate(d.date)}`}>
              {places.map(([to, label]) => (
                <button key={to} type="button" onClick={() => { setMoving(null); onMove(d.id, to); }} className={`${pill} border-border text-foreground`}>{label}</button>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
};

/** Première question : le matériel et le côté des séances qui n'en ont pas, par groupe de poids. */
const TagGroups = ({ item, inProgram, next, onNext, onForget }: { item: SortItem; inProgram: Exercise[]; next: (edit: Edit) => boolean; onNext: (edit: Edit, program?: Tags) => void; onForget: () => void }) => {
  const [groupOf, setGroupOf] = useState<Record<string, number>>(() => Object.fromEntries(item.missing.map(d => [d.id, d.group])));
  const [tags, setTags] = useState<Record<number, GroupTags>>(() => ({ ...item.guesses }));
  const [lastNumber, setLastNumber] = useState(item.guesses.length - 1);
  const [shown, setShown] = useState<number | null>(null);
  const used = [...new Set(Object.values(groupOf))].sort((a, b) => a - b);
  const daysOf = (g: number) => item.missing.filter(d => groupOf[d.id] === g);
  // Un seul repère : la réponse est rejouée au moment d'enregistrer.
  const [stamp] = useState(() => new Date().toISOString());
  const edit: Edit = sessions => applyTags(sessions, item.base, groupOf, tags, stamp);
  const [toProgram, setToProgram] = useState(true);
  // Celui de la séance la plus récente.
  const latest = item.missing.map(d => tags[groupOf[d.id]]).find(t => t.equipment);
  // Présent plusieurs fois dans le programme (barre et haltères, deux jambes lundi et une jeudi) :
  // chacun prend le matériel de ses propres séances, et on ne devine pas le côté.
  const program: Tags | undefined = inProgram.length && latest ? Object.fromEntries(inProgram.map(e => {
    const own = item.missing.filter(d => d.exercise === e.id).map(d => tags[groupOf[d.id]]).find(t => t.equipment) ?? latest;
    return [e.id, { equipment: own.equipment!, unilateral: (inProgram.length === 1 && own.unilateral) || undefined }];
  })) : undefined;
  const labels = [...new Set(Object.values(program ?? {}).map(t => `${EQUIPMENT_LABELS[t.equipment]}${t.unilateral ? ', unilatéral' : ''}`))];
  const ready = used.some(g => tags[g].equipment);
  const setTag = (g: number, patch: Partial<GroupTags>) => setTags(keepUsual({ ...tags, [g]: { ...tags[g], ...patch } }, Object.fromEntries(used.map(x => [x, daysOf(x).length])), g, item.usualKnown));
  const differs = (equipment?: ExerciseEquipment) => !!equipment && machineCanDiffer({ exerciseName: item.base, equipment });
  const choose = (g: number, value: string) => {
    const other = value.endsWith('+');
    const equipment = (value.replace('+', '') || undefined) as ExerciseEquipment | undefined;
    setTag(g, { before: undefined, equipment, other, same: !other && equipment === tags[g].equipment && (tags[g].other || tags[g].same) });
  };
  const text = (t: GroupTags) => `${t.equipment ? EQUIPMENT_LABELS[t.equipment] : ''}${t.unilateral ? ', unilatéral' : ''}`;
  // Le premier groupe sert de modèle : utile seulement si un autre groupe n'a pas la même chose.
  const model = tags[used[0]];
  const spread = !!model.equipment && used.some(g => tags[g].equipment !== model.equipment || (model.unilateral && !tags[g].unilateral));
  // Environ la moitié d'un autre groupe sur la même machine : souvent un côté à la fois.
  const halfOf = (g: number) => differs(tags[g].equipment) && canBeUnilateral({ exerciseName: item.base, unilateral: tags[g].unilateral } as SetLog)
    && used.some(x => x !== g && !tags[x].unilateral && tags[x].equipment === tags[g].equipment && isAboutHalf(daysOf(g).map(d => d.weight), daysOf(x).map(d => d.weight)));
  const move = (id: string, to: number) => {
    if (!tags[to]) setTags({ ...tags, [to]: { ...tags[groupOf[id]] } });
    setGroupOf({ ...groupOf, [id]: to });
    setLastNumber(Math.max(lastNumber, to));
  };

  return (
    <div className="px-4 pb-4">
      <p className="pb-3 text-sm text-foreground">Avec quel matériel ?</p>
      <div className="space-y-2">
        {used.map((g, i) => {
          const days = daysOf(g);
          const open = shown === g;
          const { equipment, unilateral, other } = tags[g];
          return (
            <div key={g} role="group" aria-label={range(days)} className="rounded-xl border border-border">
              <div className="space-y-2 px-3 pt-3">
                <p className="text-sm font-semibold text-foreground">{range(days)}</p>
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label={`Matériel, ${range(days)}`}
                    value={equipment ? `${equipment}${other ? '+' : ''}` : ''}
                    onChange={e => choose(g, e.target.value)}
                    className="min-h-11 min-w-0 flex-1 rounded-xl bg-secondary px-3 text-base text-foreground"
                  >
                    <option value="">À choisir</option>
                    {equipmentOptions(item.base).flatMap(eq => [
                      <option key={eq} value={eq}>{EQUIPMENT_LABELS[eq]}</option>,
                      ...(differs(eq) && (used.length > 1 || other) ? [<option key={`${eq}+`} value={`${eq}+`}>{otherMachineLabel({ exerciseName: item.base, equipment: eq })}</option>] : []),
                    ])}
                  </select>
                  <button type="button" aria-pressed={unilateral} onClick={() => setTag(g, unilateral ? { unilateral: false, other: false, same: false, ...tags[g].before, before: undefined } : { unilateral: true, other: false, same: false, before: { other, same: tags[g].same } })} className={`${pill} ${unilateral ? 'border-accent-blue bg-accent-blue/10 text-accent-blue' : 'border-border text-foreground'}`}>Unilatéral</button>
                </div>
                {other && <p className="text-xs text-muted-foreground">Comptée à part : son propre record et sa propre courbe.</p>}
                {halfOf(g) && <p className="text-xs text-muted-foreground">Environ la moitié du poids. Si c’était en unilatéral, touche « Unilatéral ».</p>}
                {i === 0 && spread && (
                  <button type="button" onClick={() => setTags(Object.fromEntries(Object.entries(tags).map(([k, t]) => [k, { ...t, equipment, unilateral: unilateral || t.unilateral, ...(t.equipment === equipment && (t.unilateral || !unilateral) ? {} : { other: false, same: false }) }])))} className="min-h-11 text-sm text-accent-blue">Mettre « {text(model)} » partout</button>
                )}
              </div>
              <button type="button" aria-expanded={open} aria-label={`${range(days)} : ${open ? 'cacher' : 'voir'} ${plural(days.length)}`} onClick={() => setShown(open ? null : g)} className="flex min-h-11 w-full items-center gap-1 px-3 text-xs text-accent-blue">
                {plural(days.length)} <ChevronDown size={12} aria-hidden className={open ? 'rotate-180' : ''} />
              </button>
              {open && <DayList days={days} targets={used.filter(x => x !== g).map(x => [x, `Avec ${range(daysOf(x))}`])} extra={days.length > 1 ? [lastNumber + 1, 'À part'] : undefined} onMove={move} />}
            </div>
          );
        })}
      </div>
      {used.some(g => tags[g].equipment === 'halteres') && <p className="mt-3 text-xs text-muted-foreground">Aux haltères, le poids est lu comme celui d’un seul haltère.</p>}
      {program && (
        <label className="mt-2 flex min-h-11 items-center gap-3 text-sm text-foreground">
          <input type="checkbox" className="h-5 w-5 shrink-0" checked={toProgram} onChange={e => setToProgram(e.target.checked)} />
          <span>Mettre aussi « {labels.join(' » et « ')} » dans mon programme</span>
        </label>
      )}
      <button type="button" disabled={!ready} onClick={() => onNext(edit, toProgram ? program : undefined)} className="btn-neon touch-target mt-3 w-full rounded-2xl py-3 font-semibold disabled:opacity-40">{ready && next(edit) ? 'Suivant' : 'Enregistrer'}</button>
      <button type="button" onClick={onForget} className="mt-1 min-h-11 w-full text-sm text-muted-foreground">Je ne sais plus</button>
    </div>
  );
};

/** Un exercice : les machines proposées, à corriger avant d'enregistrer. */
const SortOne = ({ proposal, action, onSave, onSame }: { action: string; proposal: SortProposal; onSave: (machineOf: Record<string, number>, usual: number, unilateral: number[], usually: boolean) => void; onSame: () => void }) => {
  const [machineOf, setMachineOf] = useState<Record<string, number>>(() => Object.fromEntries(proposal.days.map(d => [d.id, d.machine])));
  const [picked, setPicked] = useState(proposal.usual);
  const [oneSide, setOneSide] = useState<number[]>([]);
  // Un numéro n'est jamais repris, même quand sa machine a été vidée.
  const [lastNumber, setLastNumber] = useState(proposal.machines - 1);
  const [shown, setShown] = useState<number | null>(null);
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
              <button type="button" aria-expanded={open} aria-label={`${nameOf(m)} : ${open ? 'cacher' : 'voir'} ${plural(days.length)}`} onClick={() => { setShown(open ? null : m); }} className="flex min-h-11 w-full items-center gap-1 pl-11 pr-3 text-xs text-accent-blue">
                {plural(days.length)} <ChevronDown size={12} aria-hidden className={open ? 'rotate-180' : ''} />
              </button>
              {open && <DayList days={days} targets={used.filter(x => x !== m).map(x => [x, nameOf(x)])} extra={days.length > 1 ? [lastNumber + 1, 'Encore une autre'] : undefined} onMove={move} />}
            </div>
          );
        })}
      </div>
      <button type="button" onClick={() => onSave(machineOf, usual, sided, sided.includes(picked))} className="btn-neon touch-target mt-4 w-full rounded-2xl py-3 font-semibold">{action}</button>
      <button type="button" onClick={onSame} className="mt-1 min-h-11 w-full text-sm text-muted-foreground">C’est la même {noun}</button>
    </div>
  );
};

/** Un exercice, du matériel aux machines. Rien n'est écrit avant le dernier « Enregistrer ». */
const SortCard = ({ item, sessions, workoutTypes, onCommit }: { item: SortItem; sessions: SessionLog[]; workoutTypes: WorkoutType[]; onCommit: (edit: Edit, usually?: boolean, program?: Tags) => void }) => {
  const [program, setProgram] = useState<Tags>();
  // Les réponses déjà données, rejouées sur les séances du moment : une séance arrivée entre-temps n'est pas perdue.
  const [edits, setEdits] = useState<Edit[]>([]);
  const [usually, setUsually] = useState(false);
  const draft = useMemo(() => edits.reduce((all, edit) => edit(all), sessions), [edits, sessions]);
  const proposals = useMemo(() => (edits.length ? machinesOf(draft, workoutTypes, item.base) : item.proposals), [edits, draft, workoutTypes, item]);
  const all = (last: Edit): Edit => current => [...edits, last].reduce((done, edit) => edit(done), current);

  if (item.missing.length && !edits.length) {
    const more = (edit: Edit) => machinesOf(edit(sessions), workoutTypes, item.base).length > 0;
    return <TagGroups key={item.missing.map(d => d.id).join()} item={item} inProgram={programLacks(workoutTypes, item.base)} next={more} onNext={(edit, tags) => { if (more(edit)) { setEdits([edit]); setProgram(tags); } else onCommit(edit, false, tags); }} onForget={() => onCommit(current => forgetEquipment(current, item.base))} />;
  }
  const proposal = proposals[0];
  if (!proposal) return null;
  const answer = (edit: Edit, side = false) => {
    // Répondre pour une machine peut suffire à régler la suivante.
    const more = proposals.length > 1 && machinesOf(edit(draft), workoutTypes, item.base).length > 0;
    if (more) { setEdits([...edits, edit]); setUsually(usually || side); } else onCommit(all(edit), usually || side, program);
  };
  return (
    <>
      {edits.length > 0 && <button type="button" onClick={() => { setEdits([]); setUsually(false); }} className="min-h-11 px-4 text-sm text-accent-blue">Revenir au début</button>}
      {(proposals.length > 1 || edits.length > 0) && <p className="px-4 pb-3 text-sm text-foreground">{exerciseLabel(proposal.set)} : quelle machine ?</p>}
      <SortOne
        key={`${edits.length}${proposal.key}`}
        proposal={proposal}
        action={proposals.length > 1 ? 'Suivant' : 'Enregistrer'}
        onSave={(machineOf, usual, unilateral, side) => {
          const stamp = new Date().toISOString();
          answer(current => applySort(current, proposal.set, machineOf, usual, unilateral, stamp), side);
        }}
        onSame={() => answer(current => keepTogether(current, proposal.set))}
      />
    </>
  );
};

const summary = (item: SortItem) => (item.missing.length ? `${item.missing.length} sans matériel` : `${item.proposals[0].machines} machines ?`);
const nameOf = (item: SortItem) => (item.missing.length || item.proposals.length > 1 ? item.base : exerciseLabel(item.proposals[0].set));

/** Réglages > « Trier mes anciennes séances » : le matériel qui manque et les machines mélangées. */
const SortSessions = ({ sessions, workoutTypes, onChange }: { sessions: SessionLog[]; workoutTypes: WorkoutType[]; onChange: (partial: Partial<AppData>) => void }) => {
  const items = useMemo(() => sessionsToSort(sessions, workoutTypes), [sessions, workoutTypes]);
  const [open, setOpen] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ before: SessionLog[]; label: string; usually: boolean; program: Exercise[] } | null>(null);
  const commit = (item: SortItem, edit: Edit, usually = false, tags?: Tags) => {
    const program = tags ? programLacks(workoutTypes, item.base) : [];
    setUndo({ before: sessions, label: nameOf(item), usually, program });
    setOpen(null);
    onChange({ sessions: edit(sessions), ...(program.length ? { workoutTypes: tagProgram(workoutTypes, tags!) } : {}) });
  };

  const undoLast = () => {
    onChange({ sessions: restoreMarks(sessions, undo!.before), ...(undo!.program.length ? { workoutTypes: untagProgram(workoutTypes, undo!.program) } : {}) });
    setUndo(null);
  };

  return (
    <div>
      <h2 className="mb-1 text-center text-2xl font-bold text-foreground text-balance">Trier mes anciennes séances</h2>
      <p className="mb-5 text-center text-sm text-muted-foreground text-balance">
        {items.length ? 'Vérifie ce que l’app a deviné, puis enregistre. Tes poids ne changent pas.' : 'Tout est trié.'}
      </p>
      {undo && (
        <div role="status" className="glass-card mb-3 flex items-center gap-2 px-4 py-1">
          <span className="flex-1 text-sm text-foreground">
            {undo.label} : c’est enregistré
            {undo.usually && <span className="block py-1 text-xs text-muted-foreground">Toujours en unilatéral ? Coche « Unilatéral » sur cet exercice dans ton programme.</span>}
          </span>
          <button type="button" onClick={undoLast} className="min-h-11 px-2 text-sm font-semibold text-accent-blue">Annuler</button>
        </div>
      )}
      <div className="space-y-3">
        {items.map(item => (
          <section key={item.base} className="glass-card" aria-label={nameOf(item)}>
            <button type="button" aria-expanded={open === item.base} onClick={() => setOpen(open === item.base ? null : item.base)} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left">
              <span className="flex-1 text-sm font-semibold text-foreground">{nameOf(item)}</span>
              <span className="text-xs text-muted-foreground">{summary(item)}</span>
              <ChevronDown size={16} aria-hidden className={`text-accent-blue ${open === item.base ? 'rotate-180' : ''}`} />
            </button>
            {open === item.base && <SortCard item={item} sessions={sessions} workoutTypes={workoutTypes} onCommit={(edit, usually, tags) => commit(item, edit, usually, tags)} />}
          </section>
        ))}
      </div>
    </div>
  );
};

export default SortSessions;
