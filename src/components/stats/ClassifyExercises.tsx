import { useState } from 'react';
import type { AppData } from '@/lib/types';
import { foldAccents, MOVEMENT_NAMES } from '@/lib/exerciseNormalize';
import { choiceKey, MOVEMENT_MUSCLES, Muscle, MUSCLES, unknownExercises } from '@/lib/muscles';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { focusPopup, POPUP } from './popup';

type Choice = NonNullable<AppData['muscleChoices']>[string];
const summary = (c: Choice) => [c.p.join(', '), c.s.length ? `puis ${c.s.join(', ')}` : ''].filter(Boolean).join(', ') || 'Aucun muscle';
const ROW = 'block min-h-11 w-full rounded-xl border px-3 py-2 text-left text-sm active:brightness-125';

/** Une ligne « à classer » et sa fenêtre : ressemble à un exercice connu, ou muscles choisis à la main.
 *  Le choix vaut pour toutes les séances, passées comprises. */
const ClassifyExercises = ({ data, onUpdateData }: { data: AppData; onUpdateData: (partial: Partial<AppData>) => void }) => {
  const [open, setOpen] = useState(false);
  const [redo, setRedo] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [manual, setManual] = useState(false);
  const [draft, setDraft] = useState<Choice | null>(null);
  const unknown = unknownExercises(data);
  const done = data.sessions.flatMap(s => s.sets.map(x => x.exerciseName))
    .filter((n, i, all) => data.muscleChoices?.[choiceKey(n)] && all.findIndex(m => choiceKey(m) === choiceKey(n)) === i);
  if (!unknown.length && !done.length) return null;
  const name = redo ?? unknown[0];

  const reset = () => { setRedo(null); setSearch(''); setManual(false); setDraft(null); };
  const save = () => {
    onUpdateData({ muscleChoices: { ...data.muscleChoices, [choiceKey(name)]: draft! } });
    if (!redo && unknown.length <= 1) setOpen(false);
    reset();
  };
  // 1 touche : principal ; 2 : secondaire ; 3 : retiré.
  const cycle = (m: Muscle) => setDraft(d => {
    const p = d?.p ?? [], s = d?.s ?? [];
    const next = p.includes(m) ? { p: p.filter(x => x !== m), s: [...s, m] }
      : s.includes(m) ? { p, s: s.filter(x => x !== m) } : { p: [...p, m], s };
    return next.p.length || next.s.length ? next : null;
  });
  const matches = MOVEMENT_NAMES
    .filter(n => MOVEMENT_MUSCLES[n]?.[0].length && foldAccents(n).includes(foldAccents(search.trim())))
    .sort((a, b) => a.localeCompare(b));

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="block min-h-11 w-full rounded-xl border border-accent-blue/50 px-3 text-left text-sm font-semibold text-accent-blue active:brightness-125">
        {unknown.length ? `${unknown.length} exercice${unknown.length > 1 ? 's' : ''} à classer ›` : 'Mes exercices classés ›'}
      </button>
      <Dialog open={open} onOpenChange={o => { setOpen(o); if (!o) reset(); }}>
        <DialogContent onOpenAutoFocus={focusPopup} className={POPUP}>
          <DialogTitle className="pr-10 text-sm font-bold leading-snug text-foreground">{name ? `« ${name} »` : 'Mes exercices classés'}</DialogTitle>
          <DialogDescription className="text-[11px] text-muted-foreground">
            {!name ? 'Touche un exercice pour changer ses muscles.' : manual ? 'Touche 1 fois : principal. 2 fois : secondaire.' : 'Il ressemble à quel exercice ?'}
          </DialogDescription>

          {/* Regroupés : un bouton posé directement dans la fenêtre prendrait le style de la croix. */}
          <div className="min-w-0 space-y-3">
          {name && !manual && (
            <>
              <input value={search} onChange={e => setSearch(e.target.value)} aria-label="Chercher un exercice" placeholder="Chercher un exercice"
                className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground" />
              <div className="max-h-[35vh] space-y-1.5 overflow-y-auto">
                {matches.map(n => {
                  const [p, s = []] = MOVEMENT_MUSCLES[n];
                  const value = { p, s };
                  const on = draft !== null && draft.p === p;
                  return (
                    <button key={n} type="button" aria-pressed={on} onClick={() => setDraft(value)}
                      className={`${ROW} ${on ? 'border-accent-blue text-accent-blue' : 'border-border text-foreground'}`}>
                      {n}<span className="block text-[11px] text-muted-foreground">{summary(value)}</span>
                    </button>
                  );
                })}
              </div>
              <button type="button" aria-pressed={draft !== null && !draft.p.length && !draft.s.length} onClick={() => setDraft({ p: [], s: [] })}
                className={`${ROW} ${draft && !draft.p.length && !draft.s.length ? 'border-accent-blue text-accent-blue' : 'border-border text-foreground'}`}>
                Aucun muscle (cardio…)
              </button>
              <button type="button" onClick={() => { setManual(true); setDraft(null); }}
                className="min-h-11 text-left text-xs text-muted-foreground">Choisir les muscles moi-même ›</button>
            </>
          )}

          {name && manual && (
            <div className="flex flex-wrap gap-1.5">
              {MUSCLES.map(m => {
                const role = draft?.p.includes(m) ? 'principal' : draft?.s.includes(m) ? 'secondaire' : null;
                return (
                  <button key={m} type="button" aria-pressed={!!role} onClick={() => cycle(m)}
                    className={`min-h-11 rounded-full border px-3 text-sm text-foreground ${role === 'principal' ? 'border-transparent bg-[hsl(var(--muscle))]' : role ? 'border-transparent bg-[hsl(var(--muscle)/0.4)]' : 'border-border'}`}>
                    {m}{role && <span className="sr-only">, {role}</span>}
                  </button>
                );
              })}
            </div>
          )}

          {name && (
            <button type="button" disabled={!draft} onClick={save}
              className="min-h-11 w-full rounded-xl bg-accent-blue text-sm font-bold text-background disabled:opacity-40">Enregistrer</button>
          )}

          {!redo && done.length > 0 && (
            <div className="space-y-1.5">
              {name && <p className="text-[11px] text-muted-foreground">Déjà classés</p>}
              {done.map(n => (
                <button key={n} type="button" onClick={() => { reset(); setRedo(n); }} className={`${ROW} border-border text-foreground`}>
                  {n}<span className="block text-[11px] text-muted-foreground">{summary(data.muscleChoices![choiceKey(n)])}</span>
                </button>
              ))}
            </div>
          )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ClassifyExercises;
