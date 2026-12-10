import ExerciseRow from './OnboardingExercise';
import { SupersetBlock } from './ExerciseCard';
import { SortableList, DragHandle } from './SortableBlock';
import Collapse from './Collapse';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { buildExerciseBlocks, flattenBlocks } from '@/lib/superset';
import type { Exercise } from '@/lib/types';
import { addExercise, chooseAlternative, dropRejectedLine, exerciseDone, recoverLine, sessionDone, type DraftSession } from '@/lib/onboardingProgram';

const AddExercise = ({ session, onAdd }: { session: string; onAdd: (text: string) => void }) => {
  const [text, setText] = useState<string | null>(null);
  if (text === null) {
    return (
      <button type="button" onClick={() => setText('')} aria-label={`Ajouter un exercice à ${session}`} className="mt-2 flex touch-target items-center gap-1 text-sm text-primary">
        <Plus size={14} /> Ajouter un exercice
      </button>
    );
  }
  const submit = () => { onAdd(text); setText(null); };
  return (
    <div className="mt-2 flex items-center gap-2">
      <input
        autoFocus
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && submit()}
        placeholder="Squat 3x8"
        aria-label={`Nouvel exercice de ${session}`}
        className="min-h-11 min-w-0 flex-1 rounded-lg px-3 text-base text-foreground outline-none"
      />
      <button type="button" onClick={submit} className={`touch-target px-2 text-sm ${text.trim() ? 'text-primary font-semibold' : 'text-muted-foreground'}`}>Ajouter</button>
    </div>
  );
};

/** Une ligne comme « Leg press 3x » : il manque les répétitions (ou les séries) ; la case reste bleue et vide. */

// Lignes que le lecteur n'a pas comprises : on les montre pour décider de les écarter ou de les corriger.
const RejectedLines = ({ session, onChange }: { session: DraftSession; onChange: (s: DraftSession) => void }) => {
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [errorFor, setErrorFor] = useState<string | null>(null);
  return (
    <div className="mt-3 rounded-lg border border-destructive/70 bg-destructive/10 p-3" role="note">
      <p className="mb-2 text-xs font-semibold text-destructive">Lignes à corriger</p>
      <ul className="space-y-3">
        {session.rejected.map(line => (
          <li key={line}>
            <label className="sr-only" htmlFor={`rej-${line}`}>Corriger : {line}</label>
            <textarea
              id={`rej-${line}`}
              rows={Math.max(2, Math.ceil((edits[line] ?? line).length / 30))}
              value={edits[line] ?? line}
              onChange={e => { setEdits(p => ({ ...p, [line]: e.target.value.replace(/\n/g, ' ') })); setErrorFor(null); }}
              className="w-full resize-none bg-secondary text-foreground rounded-lg px-3 py-2 text-sm outline-none min-h-[44px]"
            />
            {errorFor === line && <p role="alert" className="text-[11px] text-destructive mt-1">Toujours pas compris. Essaie par exemple « Squat 3x8 ».</p>}
            <div className="flex gap-2 mt-1">
              <button
                className={`touch-target px-3 text-sm ${recoverLine(session, line, edits[line] ?? line) ? 'text-primary font-semibold' : 'text-muted-foreground'}`}
                onClick={() => {
                  const next = recoverLine(session, line, edits[line] ?? line);
                  if (next) onChange(next); else setErrorFor(line);
                }}
              >
                Ajouter
              </button>
              <button className="touch-target px-3 text-sm font-semibold text-destructive" onClick={() => onChange(dropRejectedLine(session, line))}>Supprimer</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};


/**
 * Les séances lues dans des notes, à vérifier : rouge ce qui manque, vert quand une séance est réglée.
 * Partagé par le premier démarrage et « Nouveau programme ».
 */
const DraftsReview = ({ drafts, onChange }: { drafts: DraftSession[]; onChange: (next: DraftSession[]) => void }) => {
  const upd = (i: number, next: DraftSession) => onChange(drafts.map((d, k) => (k === i ? next : d)));
  return (
        <div className="space-y-4 mb-5">
          {drafts.map((d, i) => (
            <section key={i} className="glass-card p-4 transition-colors duration-500" style={sessionDone(d) ? { background: 'hsl(var(--success) / 0.13)', borderColor: 'hsl(var(--success) / 0.55)' } : undefined} aria-label={d.name} data-done={sessionDone(d)}>
              <h3 className="text-foreground font-bold mb-2">{d.name}</h3>
              <SortableList
                items={buildExerciseBlocks(d.exercises as unknown as Exercise[])}
                onReorder={blocks => upd(i, { ...d, exercises: flattenBlocks(blocks, d.exercises as unknown as Exercise[]) as unknown as DraftSession['exercises'] })}
              >
                {block => {
                  const rows = block.exerciseIds.map(id => {
                    const e = d.exercises.find(x => x.id === id);
                    return (
                      <div key={id} className="text-sm">
                        <ExerciseRow session={d} exercise={e} bare={block.isSuperset} todo={!exerciseDone(e)} onChange={next => upd(i, next)} />
                        {e.alternatives && (
                          <Collapse open={e.chosen === undefined}>
                          <fieldset className="mt-2">
                            <legend className={`text-xs mb-1 ${e.chosen === undefined ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>Lequel veux-tu garder dans ton programme ?</legend>
                            <div className="flex flex-wrap gap-2" role="radiogroup">
                              {e.alternatives.map((alt, ai) => {
                                const selected = e.chosen === ai;
                                return (
                                  <button
                                    key={ai}
                                    role="radio"
                                    aria-checked={selected}
                                    onClick={() => upd(i, { ...d, exercises: d.exercises.map(x => (x.id === id ? chooseAlternative(x, ai) : x)) })}
                                    className={`touch-target rounded-full px-3 text-sm border ${selected ? 'border-primary text-primary bg-primary/10' : 'border-border text-foreground'}`}
                                  >
                                    {alt[0].toUpperCase() + alt.slice(1)}
                                  </button>
                                );
                              })}
                            </div>
                          </fieldset>
                          </Collapse>
                        )}
                      </div>
                    );
                  });
                  return (
                    <div className="flex items-start gap-2 py-1">
                      <DragHandle className="mt-4" />
                      <div className="min-w-0 flex-1">
                        {block.isSuperset ? (
                          <SupersetBlock>{rows}</SupersetBlock>
                        ) : rows}
                      </div>
                    </div>
                  );
                }}
              </SortableList>
              {d.rejected.length > 0 && <RejectedLines session={d} onChange={next => upd(i, next)} />}
              <AddExercise session={d.name} onAdd={text => upd(i, addExercise(d, text))} />
            </section>
          ))}
        </div>
  );
};

export default DraftsReview;
