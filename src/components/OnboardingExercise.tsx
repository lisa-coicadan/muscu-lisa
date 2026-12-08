import { useEffect, useState } from 'react';
import { Check, Infinity as InfinityIcon, MoreHorizontal, Trash2 } from 'lucide-react';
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
  onChange: (next: DraftSession) => void;
}

const chip = (on: boolean) => `touch-target rounded-full border px-3 text-sm ${on ? 'border-accent-blue bg-accent-blue/15 text-accent-blue' : 'border-border text-foreground'}`;

// Zone de toucher de 44 px autour d'une case de 36 px.
const box = (missing: boolean) => `onb-num text-foreground outline-none ${missing ? 'missing' : ''}`;

/** Un exercice = un bloc : son nom, ses séries et répétitions, son matériel. « ⋯ » pour le reste. */
const ExerciseRow = ({ session, exercise: e, onChange }: Props) => {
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

  const label = e.name || 'exercice';
  const asksEquipment = equipmentInDoubt(e.name) && !gone;

  return (
    <div className="rounded-2xl bg-secondary/40 px-3 py-1">
      <div className="flex items-start gap-1">
        {/* Le nom s'écrit directement ; la copie invisible donne sa hauteur au champ (noms sur deux lignes). */}
        <div className="grid min-w-0 flex-1 self-center text-base font-medium">
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 whitespace-pre-wrap break-words py-1">{e.name || ' '}</span>
          <textarea
            rows={1}
            value={e.name}
            onChange={ev => patch({ name: ev.target.value.replace(/\n/g, ''), alternatives: undefined, chosen: undefined })}
            onKeyDown={ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.currentTarget.blur(); } }}
            aria-label={`Nom de l’exercice : ${label}`}
            placeholder="Nom de l’exercice"
            className="onb-name col-start-1 row-start-1 resize-none overflow-hidden break-words text-foreground outline-none focus:text-accent-blue"
          />
        </div>
        <button type="button" onClick={() => setOpen(true)} aria-label={`Options de ${label}`} className="touch-target -mr-2 flex shrink-0 items-center justify-center text-muted-foreground active:scale-95">
          <MoreHorizontal size={20} />
        </button>
      </div>
      <div className="flex min-h-11 flex-wrap items-center gap-x-1.5">
        {e.method ? (
          <span className="flex min-h-9 items-center text-sm font-semibold text-[#ff1fa9]">{METHOD_LABELS[e.method]}</span>
        ) : (
          <>
            <input inputMode="numeric" value={e.sets || ''} onChange={ev => patch({ sets: number(ev.target.value) })} aria-label={`Séries : ${label}`} className={box(!e.sets)} />
            <span className="text-muted-foreground">×</span>
            <input
              inputMode="numeric"
              value={e.maxReps ? '' : e.reps || ''}
              placeholder={e.maxReps ? 'max' : ''}
              onChange={ev => patch({ reps: number(ev.target.value), maxReps: undefined })}
              aria-label={`${e.timed ? 'Secondes' : 'Répétitions'} : ${label}`}
              className={`${box(!e.reps && !e.maxReps)} placeholder:italic placeholder:text-foreground`}
            />
            {e.timed ? (
              <span className="text-xs text-muted-foreground">sec</span>
            ) : (
              <button
                type="button"
                aria-pressed={!!e.maxReps}
                aria-label={`Au maximum : ${label}`}
                onClick={() => patch({ maxReps: !e.maxReps || undefined, reps: 0 })}
                className={`flex h-11 w-9 items-center justify-center rounded-xl active:scale-95 ${e.maxReps ? 'text-accent-blue' : 'text-muted-foreground'}`}
              >
                <InfinityIcon size={18} />
              </button>
            )}
          </>
        )}
      </div>
      {(tags || asksEquipment) && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{tags}</span>
          {asksEquipment && (
            <span className={`ml-auto flex items-center transition-opacity duration-500 ${answered ? 'opacity-0' : 'opacity-100'}`}>
              <EquipmentSelect compact exerciseName={e.name} value={draftEquipment(e)} onChange={v => patch({ equipment: v ?? null })} />
              <button type="button" onClick={() => patch({ equipment: draftEquipment(e) ?? null })} aria-label={`Valider le matériel : ${label}`} className="-mr-2 flex h-11 w-9 items-center justify-center text-success active:scale-95">
                <Check size={18} />
              </button>
            </span>
          )}
        </div>
      )}
      {!tags && !asksEquipment && <div className="h-1" />}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl" onOpenAutoFocus={ev => ev.preventDefault()}>
          <SheetHeader>
            <SheetTitle>{e.name}</SheetTitle>
            <SheetDescription className="sr-only">Options de l’exercice</SheetDescription>
          </SheetHeader>
          <div className="mt-3 space-y-4 text-sm">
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
