import { useEffect, useState } from 'react';
import { MoreHorizontal, Trash2 } from 'lucide-react';
import EquipmentSelect from './EquipmentSelect';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { equipmentInDoubt } from '@/lib/equipment';
import {
  draftEquipment, pairExercises, patchExercise, removeExercise, setTechnique, unpairExercise,
  type DraftExercise, type DraftSession,
} from '@/lib/onboardingProgram';

export const METHOD_LABELS = { '531': '5/3/1', cluster: 'Cluster', emom: 'EMOM' } as const;

interface Props {
  session: DraftSession;
  exercise: DraftExercise;
  /** « 3 × 8 » */
  spec: string;
  onChange: (next: DraftSession) => void;
}

const field = 'min-h-11 w-full rounded-lg bg-secondary px-3 text-base text-foreground outline-none';
const chip = (on: boolean) => `touch-target rounded-full border px-3 text-sm ${on ? 'border-accent-blue bg-accent-blue/15 text-accent-blue' : 'border-border text-foreground'}`;

/** Une ligne de la vérification : le nom, ce qui est réglé en petit dessous, et « ⋯ » pour tout modifier. */
const ExerciseRow = ({ session, exercise: e, spec, onChange }: Props) => {
  const [open, setOpen] = useState(false);
  const patch = (p: Partial<DraftExercise>) => onChange(patchExercise(session, e.id, p));

  // Matériel demandé seulement en cas de doute ; une fois choisi, il s'efface en douceur.
  const answered = e.equipment !== undefined;
  const [gone, setGone] = useState(answered);
  useEffect(() => {
    if (!answered) { setGone(false); return; }
    const t = setTimeout(() => setGone(true), 600);
    return () => clearTimeout(t);
  }, [answered]);

  const tags = [e.dropset && 'Drop set', e.unilateral && 'Unilatéral'].filter(Boolean).join(' · ');
  const partners = session.exercises.filter(x => x.id !== e.id && !x.supersetGroupId && !x.method);
  const number = (v: string) => Math.max(0, Math.min(999, parseInt(v.replace(/\D/g, ''), 10) || 0));

  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <span className="text-foreground">{e.name}</span>
          {equipmentInDoubt(e.name) && !gone && (
            <span className={`transition-opacity duration-500 ${answered ? 'opacity-0' : 'opacity-100'}`}>
              <EquipmentSelect compact exerciseName={e.name} value={draftEquipment(e)} onChange={v => patch({ equipment: v ?? null })} />
            </span>
          )}
        </div>
        {(e.method || tags) && (
          <p className={`text-xs text-muted-foreground ${equipmentInDoubt(e.name) && !gone ? '-mt-2' : ''}`}>
            {e.method && <span className="text-[#ff1fa9]">{METHOD_LABELS[e.method]}</span>}
            {e.method && tags ? ' · ' : ''}{tags}
          </p>
        )}
      </div>
      <span className="shrink-0 text-muted-foreground">{spec}</span>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Options de ${e.name}`} className="touch-target -mr-2 flex shrink-0 items-center justify-center text-muted-foreground">
        <MoreHorizontal size={20} />
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl" onOpenAutoFocus={ev => ev.preventDefault()}>
          <SheetHeader>
            <SheetTitle>{e.name}</SheetTitle>
            <SheetDescription className="sr-only">Options de l’exercice</SheetDescription>
          </SheetHeader>
          <div className="mt-3 space-y-4 text-sm">
            <label className="block">
              <span className="text-muted-foreground">Nom</span>
              <input
                key={e.name}
                defaultValue={e.name}
                onBlur={ev => { const name = ev.target.value.trim(); if (name && name !== e.name) patch({ name, alternatives: undefined, chosen: undefined }); }}
                onKeyDown={ev => ev.key === 'Enter' && ev.currentTarget.blur()}
                aria-label={`Nom de l’exercice : ${e.name}`}
                className={field}
              />
            </label>
            {!e.method && (
              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="text-muted-foreground">Séries</span>
                  <input inputMode="numeric" value={e.sets || ''} onChange={ev => patch({ sets: number(ev.target.value) })} aria-label="Nombre de séries" className={field} />
                </label>
                <label>
                  <span className="text-muted-foreground">{e.timed ? 'Secondes' : 'Répétitions'}</span>
                  <input inputMode="numeric" value={e.reps || ''} onChange={ev => patch({ reps: number(ev.target.value), maxReps: undefined })} aria-label={e.timed ? 'Nombre de secondes' : 'Nombre de répétitions'} className={field} />
                </label>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Matériel</span>
              <EquipmentSelect compact exerciseName={e.name} value={draftEquipment(e)} onChange={v => patch({ equipment: v ?? null })} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={!!e.unilateral} onClick={() => patch({ unilateral: !e.unilateral || undefined })} className={chip(!!e.unilateral)}>Unilatéral</button>
              <button type="button" aria-pressed={!!e.timed} onClick={() => patch({ timed: !e.timed || undefined, reps: 0, maxReps: undefined })} className={chip(!!e.timed)}>Au temps</button>
              <button type="button" aria-pressed={!!e.maxReps} onClick={() => patch({ maxReps: !e.maxReps || undefined, reps: 0 })} className={chip(!!e.maxReps)}>Max de reps</button>
              <button type="button" aria-pressed={!!e.dropset} onClick={() => patch(setTechnique(e, e.dropset ? 'none' : 'dropset'))} className={chip(!!e.dropset)}>Drop set</button>
            </div>
            {!e.supersetGroupId && (
              <div>
                <p className="mb-1 text-muted-foreground">Méthode de force</p>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(METHOD_LABELS) as (keyof typeof METHOD_LABELS)[]).map(m => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={e.method === m}
                      onClick={() => patch(setTechnique(e, e.method === m ? 'none' : m))}
                      className={`touch-target rounded-full border px-3 text-sm ${e.method === m ? 'border-[#ff1fa9] bg-[#ff1fa9]/10 text-[#ff1fa9]' : 'border-border text-foreground'}`}
                    >
                      {METHOD_LABELS[m]}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {e.supersetGroupId ? (
              <button type="button" onClick={() => onChange(unpairExercise(session, e.id))} className="touch-target text-primary">Dissocier le superset</button>
            ) : !e.method && partners.length > 0 && (
              <div>
                <p className="mb-1 text-muted-foreground">Superset avec</p>
                <div className="flex flex-wrap gap-2">
                  {partners.map(p => (
                    <button key={p.id} type="button" onClick={() => { setOpen(false); onChange(pairExercises(session, e.id, p.id)); }} className={chip(false)}>{p.name}</button>
                  ))}
                </div>
              </div>
            )}
            <button type="button" onClick={() => { setOpen(false); onChange(removeExercise(session, e.id)); }} className="touch-target flex items-center gap-2 text-destructive">
              <Trash2 size={16} /> Supprimer l’exercice
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default ExerciseRow;
