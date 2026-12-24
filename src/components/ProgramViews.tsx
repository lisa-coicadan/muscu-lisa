import { countExerciseBlocks } from '@/lib/superset';
import { todayIso as localToday } from '@/lib/today';
import { useState } from 'react';
import { AppData, Program, WorkoutType, Exercise, WORKOUT_COLORS } from '@/lib/types';
import { programDates, programSummary, programTrends, programCycles, reviewProgram, suggestReps, daysSince, REVIEW_AFTER_DAYS, ReviewItem } from '@/lib/programReview';
import { programFromNotes, draftsFromNotes, draftsDone, type DraftExercise, type DraftSession } from '@/lib/onboardingProgram';
import DraftsReview from './DraftsReview';
import MethodCard from './OnboardingMethod';
import { METHOD_LABELS } from './OnboardingExercise';
import { withNameDetectedTags } from '@/lib/exerciseNormalize';
import { currentChannel } from '@/lib/appChannel';
import { ArrowLeft, FileText, Pencil, Trash2 } from 'lucide-react';
import SessionList, { hasBlankCells } from './SessionList';
import LeaveConfirmDialog from './LeaveConfirmDialog';
import SwipeBackScreen from './SwipeBackScreen';

// « Oui, je l'ajuste à partir du bilan » n'est pas terminé : réservé à « Muscu DEV ».
const cycles = (n: number) => `${n} cycle${n > 1 ? 's' : ''}`;
const reviewEnabled = () => currentChannel() === 'dev' || import.meta.env.DEV;
const today = () => localToday();
const month = (date?: string) => (date ? new Date(`${date}T00:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }) : '');
const cta = 'w-full btn-neon touch-target rounded-2xl font-bold py-3 disabled:opacity-40';
const ghost = 'w-full touch-target rounded-2xl bg-secondary font-bold text-sm py-3';

export const ProgramCard = ({ program, data, onNew, onReview }: { program: Program; data: AppData; onNew: () => void; onReview: () => void }) => {
  const days = daysSince(programDates(program, data.workoutTypes, data.sessions).start, today());
  const weeks = Math.floor(days / 7);
  const locked = days < REVIEW_AFTER_DAYS;
  return (
    <div className="rounded-3xl p-4 border border-accent-blue/20 bg-gradient-to-br from-accent-blue/15 to-accent-purple/10">
      <p className="text-xl font-extrabold text-foreground">{program.name}</p>
      <p className="text-sm text-muted-foreground">
        Programme actif {weeks > 0 ? `depuis ${weeks} semaine${weeks > 1 ? 's' : ''}` : days > 0 ? `depuis ${days} jour${days > 1 ? 's' : ''}` : 'depuis aujourd’hui'}
      </p>
      <button onClick={onNew} className={`${cta} mt-3`}>Nouveau programme</button>
      <button onClick={onReview} disabled={locked} className={`${ghost} mt-2 disabled:text-muted-foreground`}>
        {locked ? `Bilan disponible dans ${REVIEW_AFTER_DAYS - days} jours` : 'Voir le bilan du programme'}
      </button>
    </div>
  );
};

/** `onQuit` : saisie en cours. Retoucher l'onglet demande alors confirmation au lieu de tout perdre. */
const Screen = ({ title, subtitle, onBack, onQuit, children }: { title: string; subtitle?: React.ReactNode; onBack: () => void; onQuit?: () => void; children: React.ReactNode }) => {
  const [asking, setAsking] = useState(false);
  return (
  <>
  {/* `key` : chaque page glisse à son arrivée et repart d'une position neuve. */}
  <SwipeBackScreen key={title} fixed onClose={onBack} tabReturn={onQuit && (() => setAsking(true))} className="fixed inset-0 z-40 bg-background overflow-y-auto px-4 pt-screen pb-24 animate-page-in">
  <div role="region" aria-label={title}>
    <button onClick={onBack} className="touch-target text-accent-blue" aria-label="Retour"><ArrowLeft size={20} /></button>
    <h2 className="text-2xl font-extrabold text-center text-foreground">{title}</h2>
    {subtitle && <p className="text-sm text-muted-foreground text-center mt-1">{subtitle}</p>}
    <div className="mt-5 space-y-3">{children}</div>
  </div>
  </SwipeBackScreen>
  {asking && onQuit && (
    <LeaveConfirmDialog description="Le nouveau programme que tu prépares sera perdu." onLeave={() => { setAsking(false); onQuit(); }} onCancel={() => setAsking(false)} />
  )}
  </>
  );
};

interface OldProps {
  data: AppData;
  programs: Program[];
  types: WorkoutType[];
  activeProgramId: string | null;
  onResume: (id: string) => void;
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
  onBack: () => void;
}

export const OldPrograms = ({ data, programs, types, activeProgramId, onResume, onRename, onDelete, onBack }: OldProps) => {
  const [openId, setOpenId] = useState<string | null>(null);
  const lastUse = (p: Program) => programDates(p, types, data.sessions).end ?? '';
  const old = programs.filter(p => p.id !== activeProgramId).sort((a, b) => lastUse(b).localeCompare(lastUse(a)));
  const program = old.find(p => p.id === openId);
  const period = (p: Program) => {
    const { start, end } = programDates(p, types, data.sessions);
    return start ? `${month(start)} à ${month(end)}` : 'jamais utilisé';
  };
  if (!program) {
    return (
      <Screen title="Anciens programmes" onBack={onBack}>
        {old.length === 0 && <p className="text-sm text-muted-foreground text-center">Aucun pour l’instant.</p>}
        {old.map(p => (
          <button key={p.id} onClick={() => setOpenId(p.id)} className="w-full glass-card p-3 text-left">
            <span className="block text-sm font-bold">{p.name}</span>
            <span className="block text-xs text-muted-foreground">{types.filter(t => t.programId === p.id).length} séances · <span className="text-accent-blue">{period(p)}</span></span>
          </button>
        ))}
      </Screen>
    );
  }
  const summary = programSummary(program, types, data.sessions);
  return (
    <Screen title={program.name} subtitle={<span className="text-accent-blue">{period(program)}</span>} onBack={() => setOpenId(null)}>
      <div className="glass-card p-3 text-sm space-y-2">
        <div className="flex justify-between"><span>Séances faites</span><b>{summary.count}</b></div>
        {summary.lifts.length > 0 && <p className="text-xs font-bold text-muted-foreground pt-1">Exercices les plus fréquents</p>}
        {summary.lifts.map(l => (
          <div key={l.name} className="flex justify-between gap-2"><span>{l.name}</span><b className="whitespace-nowrap text-success">{l.reps} × {l.weight} kg</b></div>
        ))}
      </div>
      {types.filter(t => t.programId === program.id).map(t => (
        <div key={t.id} className="glass-card p-3">
          <p className="text-sm font-bold mb-1">{t.name}</p>
          {t.exercises.map(e => (
            <div key={e.id} className="flex justify-between gap-2 text-sm py-0.5">
              <span>{e.name}</span>
              <span className={`whitespace-nowrap ${e.method ? 'text-primary font-bold' : 'text-muted-foreground'}`}>{e.method ? METHODS[e.method.type] : `${e.sets} × ${e.amrap ? 'max' : e.reps}${e.timed ? ' sec' : ''}`}</span>
            </div>
          ))}
        </div>
      ))}
      <button className={cta} onClick={() => { onResume(program.id); setOpenId(null); onBack(); }}>Reprendre ce programme</button>
      <div className="grid grid-cols-2 gap-2">
        <button className={`${ghost} flex items-center justify-center gap-1`} onClick={() => onRename(program.id)}><Pencil size={14} /> Renommer</button>
        <button className={`${ghost} flex items-center justify-center gap-1 text-destructive`} onClick={() => onDelete(program.id)}><Trash2 size={14} /> Supprimer</button>
      </div>
    </Screen>
  );
};

/** Bilan consultable à tout moment : on regarde, on ne décide rien ici. */
export const ProgramReview = ({ data, program, types, onBack }: { data: AppData; program: Program; types: WorkoutType[]; onBack: () => void }) => {
  const [soon, setSoon] = useState(false);
  const trends = programTrends(program, types, data.sessions);
  if (soon) {
    return (
      <Screen title="Modifier mon programme" onBack={() => setSoon(false)}>
        <p className="text-center text-muted-foreground">À venir.</p>
      </Screen>
    );
  }
  return (
    <Screen title="Bilan" subtitle={`${programSummary(program, types, data.sessions).count} séances faites · ${cycles(programCycles(program, types, data.sessions))}`} onBack={onBack}>
      {trends.length === 0 && (
        <p className="text-sm text-muted-foreground text-center">Pas encore assez de données : il faut 3 séances d’un même exercice, avec le même matériel.</p>
      )}
      {(['skipped', 'progress', 'stalled', 'down'] as const).map(status => {
        const list = trends.filter(i => i.status === status);
        if (list.length === 0) return null;
        const [label, color] = STATUS[status];
        return (
          <section key={status}>
            <h3 className={`text-sm font-bold mb-1 ${color}`}>{label}</h3>
            <div className="glass-card divide-y divide-border">
              {list.map(i => (
                <div key={`${i.typeId}:${i.exercise.id}`} className="p-3 flex justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    {i.exercise.name}
                    <span className="block text-xs text-muted-foreground">
                      {i.change ? `${i.change.from} → ${i.change.to} · ${i.detail}` : i.detail}
                    </span>
                  </span>
                  {i.change && (
                    <b className={`whitespace-nowrap text-right ${color}`}>{i.change.percent > 0 ? '+' : ''}{i.change.percent} %<span className="block text-[10px] font-normal text-muted-foreground">1RM estimé</span></b>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      })}
      <button className={cta} onClick={() => setSoon(true)}>Modifier mon programme</button>
    </Screen>
  );
};

interface NewProps {
  data: AppData;
  program: Program;
  types: WorkoutType[];
  simple: boolean;
  onActivate: (program: Program, types: WorkoutType[]) => void;
  onBack: () => void;
}

type Step = 'structure' | 'notes' | 'pick' | 'review' | 'edit' | 'tm' | 'activate';
const METHODS = { '531': '5/3/1', cluster: 'Cluster', emom: 'EMOM' } as const;
const STATUS = { progress: ['Progresse', 'text-success'], stalled: ['Stagne', 'text-warning'], down: ['En baisse', 'text-destructive'], skipped: ['Souvent sauté', 'text-accent-purple'] } as const;

export const NewProgram = ({ data, program, types, simple, onActivate, onBack }: NewProps) => {
  const [stamp] = useState(() => Date.now());
  const own = types.filter(t => t.programId === program.id && !t.hidden);
  // Brouillon : des copies, pour que l'ancien programme reste intact.
  const copy = () => own.map((t, i) => ({ ...t, id: `wt${stamp}_${i}`, exercises: t.exercises.map(e => structuredClone(e)) }));
  const [step, setStep] = useState<Step>('structure');
  const [history, setHistory] = useState<Step[]>([]);
  const [draft, setDraft] = useState<WorkoutType[]>([]);
  const [name, setName] = useState(`${program.name} 2`);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [picks, setPicks] = useState<DraftSession[] | null>(null);
  const [tmIdx, setTmIdx] = useState(0);
  const [tmTouched, setTmTouched] = useState<string[]>([]);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [reps, setReps] = useState<Record<string, number>>({});
  const [replacement, setReplacement] = useState<Record<string, string>>({});
  const items = reviewProgram(program, types, data.sessions);

  const go = (next: Step) => { setHistory(h => [...h, step]); setStep(next); };
  const back = () => {
    const previous = history.at(-1);
    if (!previous) return onBack();
    setHistory(h => h.slice(0, -1));
    setStep(previous);
  };

  // Dès la deuxième étape, il y a quelque chose à perdre.
  const quit = history.length > 0 ? onBack : undefined;

  const readNotes = () => {
    const drafts = draftsFromNotes(text);
    if (drafts.every(d => d.exercises.length === 0)) return setError('Aucun exercice reconnu.');
    setError('');
    // Lignes non comprises, « A ou B », matériel en doute : on les règle d'abord, comme au premier démarrage.
    if (!draftsDone(drafts)) { setPicks(drafts); return go('pick'); }
    finishNotes(drafts);
  };
  const finishNotes = (drafts: DraftSession[]) => {
    const next = programFromNotes(drafts, simple ? 'simple' : 'complete', own.flatMap(t => t.exercises))
      .map((t, i) => ({ ...t, id: `wt${stamp}_${i}` }));
    setDraft(next);
    go('edit');
  };

  const choiceKey = (item: ReviewItem) => `${item.typeId}:${item.exercise.id}`;
  const applyReview = () => {
    const next = copy();
    items.forEach(item => {
      const choice = choices[choiceKey(item)];
      const type = next[own.findIndex(t => t.id === item.typeId)];
      const at = type?.exercises.findIndex(e => e.id === item.exercise.id) ?? -1;
      if (!choice || at < 0) return;
      const ex = type.exercises[at];
      if (choice === 'reps') type.exercises[at] = { ...ex, reps: suggestReps(ex.reps) };
      if (choice === 'custom') type.exercises[at] = { ...ex, reps: reps[choiceKey(item)] || ex.reps };
      if (choice === 'swap' && replacement[choiceKey(item)]?.trim()) {
        type.exercises[at] = withNameDetectedTags({ id: `e${stamp}-r${at}`, name: replacement[choiceKey(item)].trim(), sets: ex.sets, reps: ex.reps });
      }
      if (choice === 'remove') type.exercises.splice(at, 1);
      if (choice === 'earlier') type.exercises.splice(Math.min(2, at), 0, ...type.exercises.splice(at, 1));
    });
    setDraft(next);
    go('edit');
  };

  const withMax = draft.flatMap(t => t.exercises).filter(e => e.method);
  const setTm = (id: string, trainingMax: number) => setDraft(d => d.map(t => ({
    ...t,
    exercises: t.exercises.map(e => (e.id === id && e.method ? { ...e, method: { ...e.method, trainingMax } } : e)),
  })));

  if (step === 'structure') {
    return (
      <Screen title="Tu gardes la même structure ?" subtitle={`Aujourd’hui : ${own.map(t => t.name).join(', ') || 'aucune séance'}.`} onBack={back} onQuit={quit}>
        {reviewEnabled() && (
          <button className="w-full text-left rounded-3xl p-4 bg-gradient-to-br from-accent-blue/15 to-accent-purple/10" onClick={() => go('review')}>
            <b className="block">Oui, je l’ajuste à partir du bilan</b>
            <span className="text-sm text-muted-foreground">Mêmes séances. Je change des exercices, des séries ou des méthodes.</span>
          </button>
        )}
        {['Oui, je l’importe de mes notes', 'Non, je change de découpage'].map(label => (
          <button key={label} className="w-full glass-card p-4 flex items-center gap-3 text-left font-bold" onClick={() => go('notes')}>
            <FileText size={18} className="text-accent-blue shrink-0" /> {label}
          </button>
        ))}
      </Screen>
    );
  }

  if (step === 'notes') {
    return (
      <Screen title="Colle tes notes" subtitle="Tu vérifies ensuite ce que l’app a lu." onBack={back} onQuit={quit}>
        <textarea value={text} onChange={e => setText(e.target.value)} rows={10} aria-label="Tes notes"
          placeholder={'Push\nDéveloppé couché 4x6\nDéveloppé militaire 4x8'}
          className="w-full bg-secondary rounded-2xl p-3 text-base font-mono outline-none" />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <button className={cta} onClick={readNotes} disabled={!text.trim()}>Lire mes notes</button>
      </Screen>
    );
  }

  if (step === 'pick' && picks) {
    const done = draftsDone(picks);
    return (
      <Screen title="Vérifions ensemble" subtitle="Ce programme est indicatif, tu pourras toujours le changer en séance." onBack={back} onQuit={quit}>
        <DraftsReview drafts={picks} onChange={setPicks} />
        {!done && <p className="text-center text-xs font-semibold text-destructive" role="status">Remplis les champs manquants pour continuer.</p>}
        <button className={cta} onClick={() => finishNotes(picks)} disabled={!done}>Continuer</button>
      </Screen>
    );
  }

  if (step === 'review') {
    const summary = programSummary(program, types, data.sessions);
    const total = own.reduce((n, t) => n + t.exercises.length, 0);
    return (
      <Screen title="Bilan" subtitle={`${summary.count} séances faites · ${cycles(programCycles(program, types, data.sessions))}`} onBack={back} onQuit={quit}>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center">Rien à signaler : aucun exercice ne stagne, ne baisse ou n’est souvent sauté.</p>
        ) : (
          <>
            <div className="flex justify-between text-sm font-bold">
              <span>À décider</span>
              <span className="text-muted-foreground">{items.filter(i => choices[choiceKey(i)]).length} sur {items.length}</span>
            </div>
            <div className="glass-card divide-y divide-border">
              {items.map(item => {
                const key = choiceKey(item);
                const [label, color] = STATUS[item.status];
                const ex = item.exercise;
                return (
                  <div key={key} className="p-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm">{ex.name}</p>
                        <p className="text-xs text-muted-foreground">
                          <span className={color}>{label}</span> · {item.detail}{!ex.method && ` · au programme ${ex.sets} × ${ex.reps}`}
                        </p>
                      </div>
                      <select value={choices[key] ?? ''} onChange={e => setChoices(c => ({ ...c, [key]: e.target.value }))} aria-label={`Décision pour ${ex.name}`}
                        className={`bg-transparent text-xs font-bold min-h-[44px] w-28 text-right ${choices[key] ? 'text-accent-blue' : 'text-warning'}`}>
                        <option value="" disabled>À choisir</option>
                        <option value="keep">Garder</option>
                        {item.status === 'stalled' && !ex.method && <option value="reps">Passer à {ex.sets} × {suggestReps(ex.reps)}</option>}
                        {item.status === 'stalled' && !ex.method && <option value="custom">Autres reps</option>}
                        {item.status === 'skipped' && <option value="earlier">Placer plus tôt</option>}
                        <option value="swap">Changer d’exercice</option>
                        {item.status !== 'stalled' && <option value="remove">Retirer</option>}
                      </select>
                    </div>
                    {choices[key] === 'custom' && (
                      <input type="number" inputMode="numeric" value={reps[key] || ''} onChange={e => setReps(r => ({ ...r, [key]: parseInt(e.target.value) || 0 }))}
                        placeholder="Répétitions" aria-label={`Nouvelles répétitions de ${ex.name}`} className="mt-2 w-full bg-secondary rounded-lg min-h-[44px] px-3 text-base" />
                    )}
                    {choices[key] === 'swap' && (
                      <input value={replacement[key] ?? ''} onChange={e => setReplacement(r => ({ ...r, [key]: e.target.value }))}
                        placeholder="Nouvel exercice" aria-label={`Remplaçant de ${ex.name}`} className="mt-2 w-full bg-secondary rounded-lg min-h-[44px] px-3 text-base" />
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
        <p className="text-xs text-muted-foreground text-center">{total - items.length} autres exercices gardés</p>
        <button className={cta} onClick={applyReview}>Continuer</button>
      </Screen>
    );
  }

  if (step === 'edit') {
    return (
      <Screen title="Ton nouveau programme" subtitle="Vérifie chaque séance." onBack={back} onQuit={quit}>
        <input value={name} onChange={e => setName(e.target.value)} aria-label="Nom du programme" className="w-full bg-secondary rounded-xl min-h-[44px] px-3 text-base font-bold" />
        <SessionList types={draft} onChange={setDraft} simple={simple} openIds={draft.slice(0, 1).map(t => t.id)} />
        <button className={ghost} onClick={() => setDraft(d => [...d, { id: `wt${Date.now()}`, name: '', color: WORKOUT_COLORS[d.length % WORKOUT_COLORS.length], exercises: [] }])}>Ajouter une séance</button>
        <button className={cta} disabled={!name.trim() || draft.length === 0 || hasBlankCells(draft)} onClick={() => go(!simple && withMax.length > 0 ? 'tm' : 'activate')}>Continuer</button>
      </Screen>
    );
  }

  if (step === 'tm') {
    // Une page par exercice à méthode, comme au premier démarrage (ici le programme se construit en pages).
    const current = withMax[Math.min(tmIdx, withMax.length - 1)];
    if (!current) return null;
    const method = current.method!;
    const filled = tmTouched.includes(current.id) || method.trainingMax > 0;
    const { type: _kind, ...settings } = method;
    const asDraft = { name: current.name, sets: current.sets, reps: current.reps, method: method.type, settings } as unknown as DraftExercise;
    const last = tmIdx + 1 >= withMax.length;
    return (
      <Screen title={`Ton Training Max · ${METHOD_LABELS[method.type]}`} subtitle="Il sert à calculer tes charges." onBack={() => (tmIdx > 0 ? setTmIdx(tmIdx - 1) : back())} onQuit={quit}>
        {withMax.length > 1 && <p className="text-center text-xs text-muted-foreground">Exercice {tmIdx + 1} sur {withMax.length}</p>}
        <MethodCard
          key={current.id}
          exercise={asDraft}
          simple={false}
          tmFilled={filled}
          onChange={p => {
            if ('trainingMax' in p) setTmTouched(t => (t.includes(current.id) ? t : [...t, current.id]));
            setDraft(d => d.map(t => ({ ...t, exercises: t.exercises.map(e => (e.id === current.id ? { ...e, method: { ...e.method!, ...p } as Exercise['method'] } : e)) })));
          }}
        />
        {!filled && <p className="text-center text-xs text-muted-foreground" role="status">Remplis le Training Max pour valider.</p>}
        <button className={cta} disabled={!filled} onClick={() => { if (last) go('activate'); else setTmIdx(tmIdx + 1); }}>Continuer</button>
      </Screen>
    );
  }

  return (
    <Screen title="C’est prêt." subtitle={name} onBack={back} onQuit={quit}>
      <div className="glass-card divide-y divide-border">
        {draft.map(t => (
          <div key={t.id} className="p-3 flex justify-between text-sm"><span>{t.name || 'Séance'}</span><span className="text-muted-foreground">{countExerciseBlocks(t.exercises)} exercice{countExerciseBlocks(t.exercises) > 1 ? 's' : ''}</span></div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground text-center">L’ancien est rangé dans « Anciens programmes ».</p>
      <button className={cta} onClick={() => {
        const id = `p${stamp}`;
        onActivate({ id, name: name.trim(), startedAt: today() }, draft.map(t => ({ ...t, name: t.name || 'Séance', programId: id, hidden: false })));
      }}>Activer ce programme</button>
    </Screen>
  );
};

