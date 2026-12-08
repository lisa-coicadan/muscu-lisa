import EquipmentSelect from './EquipmentSelect';
import { equipmentInDoubt } from '@/lib/equipment';
import { draftEquipment } from '@/lib/onboardingProgram';
import { useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, FileText, Pencil, Plus, Upload } from 'lucide-react';
import type { AppData, Gender } from '@/lib/types';
import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { splitEquipmentVariant } from '@/lib/exerciseNormalize';
import { parseDecimalInput, sanitizeDecimalInput } from '@/lib/decimalInput';
import { loadData, migrateData } from '@/lib/storage';
import { parseBackupFile } from '@/lib/backupFile';
import type { ExperienceMode } from '@/lib/experienceMode';
import {
  addExercise, setTechnique, backupIsProminent, buildWorkoutTypes, chooseAlternative, completeOnlyFeatures, countExercises, draftsFromNotes, dropRejectedLine,
  recoverLine, type DraftSession,
} from '@/lib/onboardingProgram';
import { cloudAccountsAvailable } from '@/lib/cloudSync/client';
import { parseMultiSessionNotes } from '@/lib/notesParser';
import { toast } from '@/hooks/use-toast';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import AccountFlow from '@/components/AccountFlow';
import SetupWizard from '@/components/SetupWizard';
import BrandMark from '@/components/BrandMark';
import './onboarding.css';

// Premier lancement. Ordre voulu par Lisa : HISTORIQUE D'ABORD (sauvegarde ou notes, puis vérification),
// COMPTE ENSUITE (l'envoi part juste après le code), puis profil et objectifs, le mode, les exercices en Force
// (mode Complet seulement), puis « Démarrer ». Une sauvegarde reprise a déjà tout cela : on ne le redemande pas.
// Rien n'est écrit dans le téléphone avant « Démarrer » (onComplete) ; abandonner avant le compte ne crée rien en ligne.

type Step = 'accueil' | 'demo' | 'login' | 'sauvegarde' | 'notes' | 'verif' | 'compte' | 'profil' | 'mode' | 'force' | 'pret';

interface Props {
  onComplete: (data: Partial<AppData>) => void;
  onDemoRequest?: () => void;
  /** Injectable pour les tests. */
  now?: Date;
  /** Injectable pour les tests : le compte en ligne est-il proposé ? */
  cloudAvailable?: boolean;
}

// "A ou B" : le premier choix est retenu d'office, la personne peut changer à la vérification.
const autoChoose = (d: DraftSession): DraftSession => ({
  ...d,
  exercises: d.exercises.map(e => (e.alternatives && e.chosen === undefined ? chooseAlternative(e, 0) : e)),
});

const PUNCHLINE = 'Ton programme, tes charges, tes progrès.';
const WEEKLY_GOAL = 4;
const CARDIO_GOAL = 2; // même valeur de départ que dans Réglages

/** « 3 × 8 », « 3 × 45 s », ou « 5/3/1 » pour une ligne 5/3/1 sans séries écrites (jamais « ? × ? »). */
const specLabel = (e: DraftSession['exercises'][number]): string => {
  if (e.method === '531' && !e.sets && !e.reps) return '5/3/1';
  const reps = e.maxReps ? 'max' : e.reps ? (e.timed ? `${e.reps} s` : `${e.reps}`) : '?';
  return `${e.sets || '?'} × ${reps}`;
};

/** Regroupe les exercices d'un même superset pour les montrer ensemble, reliés. */
const groupSupersets = (exs: DraftSession['exercises']) => {
  const groups: { linked: boolean; items: { e: DraftSession['exercises'][number]; k: number }[] }[] = [];
  exs.forEach((e, k) => {
    const last = groups[groups.length - 1];
    if (e.supersetGroupId && last?.linked && last.items[0].e.supersetGroupId === e.supersetGroupId) last.items.push({ e, k });
    else groups.push({ linked: !!e.supersetGroupId, items: [{ e, k }] });
  });
  return groups.map(g => (g.linked && g.items.length < 2 ? { ...g, linked: false } : g));
};

const primaryBtn = 'w-full btn-neon font-semibold py-4 rounded-2xl touch-target text-lg flex items-center justify-center gap-2 transition-transform active:scale-95 disabled:opacity-40';
const secondaryBtn = 'w-full glass-card font-semibold py-4 rounded-2xl touch-target text-lg text-foreground transition-transform active:scale-95';
const smallLink = 'touch-target px-2 text-xs text-muted-foreground underline underline-offset-4 active:text-foreground';

const exportSteps = [
  <>Ouvre l’ancienne app, puis <b>Réglages</b>.</>,
  <>Dans <b>Export / import</b>, touche <b>Exporter</b>.</>,
  <>Un fichier se crée : enregistre-le dans <b>Fichiers</b>.</>,
  <>Reviens ici, touche <b>Reprendre mes séances</b> et choisis ce fichier.</>,
];

const notesExample: [string, string][] = [
  ['Push', '1re ligne : le nom de la séance'],
  ['Développé couché 3x8', 'un exercice par ligne'],
  ['Dips 3x8-12', 'fourchette : on arrondit en bas (8)'],
  ['Tractions ou rowing 3x10', '« A ou B » : on te demandera lequel garder'],
];

const notesRules = [
  <>Repos et commentaires sont <b>ignorés</b>.</>,
];

const SimpleSheet = ({ open, onOpenChange, title, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; children: React.ReactNode }) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl">
      <SheetHeader>
        <SheetTitle>{title}</SheetTitle>
        <SheetDescription className="sr-only">{title}</SheetDescription>
      </SheetHeader>
      <div className="text-sm text-foreground/90 leading-relaxed mt-3">{children}</div>
    </SheetContent>
  </Sheet>
);

const Dots = ({ index, total }: { index: number; total: number }) => (
  <div role="progressbar" aria-valuenow={index} aria-valuemin={1} aria-valuemax={total} aria-label={`Étape ${index} sur ${total}`} className="onb-dots">
    {Array.from({ length: total }).map((_, i) => <i key={i} className={i + 1 <= index ? 'ok' : ''} />)}
  </div>
);

const Frame = ({ onBack, backLabel, dots, children }: { onBack?: () => void; backLabel?: string; dots?: { index: number; total: number }; children: React.ReactNode }) => (
  <div className="onb min-h-screen px-5 pt-screen pb-8 animate-slide-up max-w-lg mx-auto flex flex-col">
    <div className="onb-nav">
      {onBack ? (
        <button onClick={onBack} aria-label={backLabel ?? 'Retour'} className="onb-back touch-target"><ChevronLeft size={24} /></button>
      ) : <span className="onb-back" />}
      {dots ? <Dots {...dots} /> : <span />}
      <span className="onb-back" />
    </div>
    {children}
  </div>
);

/** Premier mot du pseudo « Prénom Nom » ; une simple initiale n’est pas un prénom. */
const firstNameOf = (pseudo?: string): string => {
  const first = pseudo?.trim().split(/\s+/)[0] ?? '';
  return first.replace(/\./g, '').length > 1 ? first : '';
};

const Onboarding = ({ onComplete, onDemoRequest, now, cloudAvailable }: Props) => {
  const cloud = cloudAvailable ?? cloudAccountsAvailable();
  const prominent = backupIsProminent(now);
  const [step, setStep] = useState<Step>('accueil');
  const [notesText, setNotesText] = useState('');
  const askedRef = useRef(new Set<string>()); // lignes pour lesquelles on a posé la question « combien de répétitions ? »
  const [drafts, setDrafts] = useState<DraftSession[]>([]);
  const [imported, setImported] = useState<AppData | null>(null);
  const [mode, setMode] = useState<ExperienceMode>('simple');
  const [firstName, setFirstName] = useState('');
  const [opened, setOpened] = useState<Record<number, boolean>>({ 0: true }); // vérification : la première séance ouverte
  const [gender, setGender] = useState<Gender | undefined>();
  const [weight, setWeight] = useState('');
  const [weeklyGoal, setWeeklyGoal] = useState(WEEKLY_GOAL);
  const [cardioGoal, setCardioGoal] = useState(CARDIO_GOAL);
  const [forcePick, setForcePick] = useState<string[] | null>(null); // null : pas touché, on garde la présélection
  const [exportOpen, setExportOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const programId = useRef(`p${Date.now()}`);
  const base = useMemo(() => loadData(), []);

  useLayoutEffect(() => { window.scrollTo(0, 0); }, [step]);

  // Étapes affichées (pour les points de progression) : l'écran « sauvegarde » disparaît après la date, le compte sans cloud.
  const flow: Step[] = [
    ...(prominent ? (['sauvegarde'] as Step[]) : []),
    'notes', 'verif',
    ...(cloud ? (['compte'] as Step[]) : []),
    ...(imported ? [] : (['profil', 'mode'] as Step[])),
    ...(!imported && mode === 'complete' ? (['force'] as Step[]) : []),
    'pret',
  ];
  const dots = (s: Step) => ({ index: Math.max(1, flow.indexOf(s) + 1), total: flow.length });

  // Présélection : les mouvements de force déjà présents dans le programme.
  const inProgram = new Set(drafts.flatMap(d => d.exercises.map(e => splitEquipmentVariant(e.name).base)));
  const forceExercises = forcePick ?? FORCE_ELIGIBLE_MOVEMENTS.filter(m => inProgram.has(m));
  const bodyWeight = parseDecimalInput(weight);
  const profileDone = !!gender && !!bodyWeight && bodyWeight > 0;

  // Ce que l'app recevra à « Démarrer ».
  const partial = (m: ExperienceMode): Partial<AppData> => {
    if (imported) return imported;
    const program = { id: programId.current, name: 'Mon programme' };
    return {
      workoutTypes: buildWorkoutTypes(drafts, m, programId.current),
      weeklyGoal,
      cardioWeeklyGoal: cardioGoal,
      ...(gender ? { gender } : {}),
      ...(bodyWeight && bodyWeight > 0 ? { bodyWeightLogs: [{ date: new Date().toISOString().split('T')[0], weight: bodyWeight }] } : {}),
      ...(m === 'complete' ? { forceExercises } : {}),
      setupComplete: true,
      programs: [program],
      activeProgramId: program.id,
      experienceMode: m,
    };
  };
  // Données montrées au parcours de compte : l'ensemble qui sera envoyé.
  const draftData = useMemo<AppData>(() => ({ ...base, ...partial(mode) } as AppData), [base, imported, drafts, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = migrateData(await parseBackupFile(file));
      setImported(data);
      setStep('verif');
    } catch (err) {
      toast({ title: 'Import impossible', description: err instanceof Error ? err.message : 'Fichier JSON invalide.', variant: 'destructive' });
    }
  };

  const liveDrafts = useMemo(() => draftsFromNotes(notesText), [notesText]);
  const liveCount = countExercises(liveDrafts);
  // Des notes de cardio seul ne créent aucune séance : l’explication doit alors venir ici.
  const onlyCardio = liveCount === 0 && parseMultiSessionNotes(notesText).some(r => r.cardioLines?.length);
  const hiddenFile = (
    <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Fichier de sauvegarde" onChange={handleImportFile} />
  );

  const afterVerif = () => setStep(cloud ? 'compte' : imported ? 'pret' : 'profil');
  const afterAccount = (pseudo?: string) => {
    setFirstName(firstNameOf(pseudo));
    setStep(imported ? 'pret' : 'profil');
  };

  // ============================================================ Démo
  if (step === 'demo') {
    return <SetupWizard onComplete={onComplete} onDemoRequest={onDemoRequest} initialStep="demoIntro" onExit={() => setStep('accueil')} />;
  }

  // ============================================================ Accueil
  if (step === 'accueil') {
    return (
      <div className="onb onb-welcome min-h-screen flex flex-col items-center justify-center px-6 animate-slide-up">
        <div className="relative text-center mb-10">
          <div className="relative w-24 h-24 mx-auto mb-6">
            <div className="absolute inset-0 bg-primary/25 rounded-full blur-2xl animate-pulse-glow" />
            <BrandMark size={96} className="relative" />
          </div>
          <div className="mb-4 leading-none onb-lock">
            <span className="m">muscu</span>
            <span className="l">lisa</span>
          </div>
          <p className="onb-punch text-foreground max-w-[16rem] mx-auto mt-5">{PUNCHLINE}</p>
        </div>
        <div className="relative w-full max-w-xs space-y-3">
          <button className={primaryBtn} onClick={() => setStep(prominent ? 'sauvegarde' : 'notes')}>
            {cloud ? 'Créer un compte' : 'Commencer'}
          </button>
          {cloud && <button className={secondaryBtn} onClick={() => setStep('login')}>Se connecter</button>}
          {onDemoRequest && (
            <div className="text-center">
              <button className={smallLink} onClick={() => setStep('demo')}>Voir une démo</button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================ Se connecter
  if (step === 'login') {
    return (
      <Frame onBack={() => setStep('accueil')} backLabel="Retour à l'accueil">
        <div className="onb-account w-full"><AccountFlow data={draftData} allowSignup initialView="login" restoreOnLogin variant="onboarding" /></div>
      </Frame>
    );
  }

  // ============================================================ Sauvegarde
  if (step === 'sauvegarde') {
    return (
      <Frame onBack={() => setStep('accueil')} backLabel="Retour à l'accueil" dots={dots('sauvegarde')}>
        <h2 className="text-2xl font-bold text-foreground text-center">Crée tes séances</h2>
        <p className="text-muted-foreground text-sm text-center mt-1 mb-6">Deux façons de commencer.</p>
        <div className="glass-card onb-hero p-4 mb-3 text-left">
          <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-primary bg-primary/10 rounded-full px-2.5 py-1 mb-2">J’utilisais déjà l’appli</span>
          <button onClick={() => fileRef.current?.click()} className="block w-full text-left text-foreground font-bold text-lg touch-target">
            <Upload size={16} className="inline mr-2 -mt-0.5" />Reprendre mes séances
          </button>
          <p className="text-sm text-muted-foreground">Avec le fichier exporté depuis l’ancienne app.</p>
          <button onClick={() => setExportOpen(true)} className={`${smallLink} mt-2`}>Comment l’exporter ?</button>
        </div>
        <button onClick={() => setStep('notes')} className="w-full glass-card p-4 text-left transition-transform active:scale-[0.99]">
          <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-primary bg-primary/10 rounded-full px-2.5 py-1 mb-2">Je découvre l’appli</span>
          <span className="block text-foreground font-bold text-lg"><FileText size={16} className="inline mr-2 -mt-0.5" />Partir de mes notes</span>
          <span className="block text-sm text-muted-foreground">Je colle mon programme, l’app crée les séances.</span>
        </button>
        {hiddenFile}
        <SimpleSheet open={exportOpen} onOpenChange={setExportOpen} title="Comment exporter mes séances ?">
          <ol className="list-decimal pl-5 space-y-2">{exportSteps.map((t, i) => <li key={i}>{t}</li>)}</ol>
          <p className="mt-3 text-muted-foreground">Ton ancienne app reste intacte : on ne touche à rien.</p>
        </SimpleSheet>
      </Frame>
    );
  }

  // ============================================================ Notes
  if (step === 'notes') {
    const detected = liveDrafts.length;
    return (
      <Frame onBack={() => setStep(prominent ? 'sauvegarde' : 'accueil')} backLabel="Retour" dots={dots('notes')}>
        <h2 className="text-2xl font-bold text-foreground text-center">Colle tes notes</h2>
        <p className="text-muted-foreground text-sm text-center mt-1 mb-4">Telles qu’elles sont, tu corrigeras ensuite.</p>
        <textarea
          value={notesText}
          onChange={e => setNotesText(e.target.value)}
          placeholder={'Push\nDéveloppé couché : 3x8\nDéveloppé militaire 4x12\n\nPull\nTractions 4x6\nRowing 3x10'}
          rows={9}
          aria-label="Tes notes"
          className="w-full flex-1 text-foreground px-3 py-3 text-sm outline-none resize-none min-h-[220px] mb-3 font-mono"
        />
        <div className="mt-auto pt-2 pb-4">
          {liveCount > 0 ? (
            <p className="onb-live" role="status">
              {detected} séance{detected > 1 ? 's' : ''} · {liveCount} exercice{liveCount > 1 ? 's' : ''} détecté{liveCount > 1 ? 's' : ''}
            </p>
          ) : (
            <p className="onb-live off" role="status">
              {notesText.trim() === '' ? 'Colle ou écris tes notes pour continuer.' : onlyCardio ? 'Le programme ne contient que de la musculation : ton cardio se note au fil de tes séances.' : 'Aucun exercice reconnu pour l’instant : vérifie le format (voir l’aide).'}
            </p>
          )}
          <button className={primaryBtn} disabled={liveCount === 0} onClick={() => { setDrafts(liveDrafts.map(autoChoose)); setStep('verif'); }}>
            Voir mes séances <ChevronRight size={20} />
          </button>
          <div className="text-center mt-3 space-y-1">
            <button className={smallLink} onClick={() => setRulesOpen(true)}>Comment écrire mes notes ?</button>
            {!prominent && (
              <div><button className={smallLink} onClick={() => fileRef.current?.click()}>J’ai une sauvegarde de l’ancienne app</button></div>
            )}
          </div>
        </div>
        {hiddenFile}
        <SimpleSheet open={rulesOpen} onOpenChange={setRulesOpen} title="Comment écrire mes notes ?">
          <p className="font-semibold text-foreground mb-3">Copie simplement ton programme depuis tes notes.</p>
          <div className="onb-example" aria-label="Exemple de séance">
            {notesExample.map(([line, note]) => (
              <div key={line} className="onb-example-row">
                <code>{line}</code>
                <span>{note}</span>
              </div>
            ))}
          </div>
          <ul className="list-disc pl-5 space-y-2 mt-4">{notesRules.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </SimpleSheet>
      </Frame>
    );
  }

  // ============================================================ Vérification
  if (step === 'verif') {
    if (imported) {
      const nSessions = (imported.sessions?.length ?? 0) + (imported.cardioSessions?.length ?? 0);
      const nTypes = imported.workoutTypes?.length ?? 0;
      return (
        <Frame onBack={() => { setImported(null); setStep(prominent ? 'sauvegarde' : 'notes'); }} backLabel="Retour" dots={dots('verif')}>
          <h2 className="text-2xl font-bold text-foreground text-center">Sauvegarde lue</h2>
          <p className="text-muted-foreground text-sm text-center mt-1 mb-6">Voilà ce qu’on a trouvé dans ton fichier.</p>
          <div className="glass-card p-4 mb-6 space-y-2 text-foreground">
            <div className="flex justify-between"><span>Séances enregistrées</span><b>{nSessions}</b></div>
            <div className="flex justify-between"><span>Séances types</span><b>{nTypes}</b></div>
          </div>
          <button className={primaryBtn} onClick={afterVerif}>Continuer <ChevronRight size={20} /></button>
        </Frame>
      );
    }

    const updateDraft = (i: number, next: DraftSession) => setDrafts(prev => prev.map((d, k) => (k === i ? next : d)));
    const cardio = drafts.flatMap(d => d.cardio);
    const total = countExercises(drafts);
    const incomplete = drafts.some(d => d.exercises.some(missingSpec));
    return (
      <Frame onBack={() => setStep('notes')} backLabel="Retour à mes notes" dots={dots('verif')}>
        <h2 className="text-2xl font-bold text-foreground text-center">Une dernière vérification</h2>
        <p className="text-muted-foreground text-sm text-center mt-1 mb-5">Vérifie, tu pourras tout modifier ensuite.</p>
        <div className="space-y-4 mb-5">
          {drafts.map((d, i) => (
            <section key={i} className="glass-card p-4" aria-label={d.name}>
              <h3>
                <button
                  type="button"
                  aria-expanded={!!opened[i]}
                  onClick={() => setOpened(o => ({ ...o, [i]: !o[i] }))}
                  className="flex w-full touch-target items-center gap-2 text-left text-foreground font-bold"
                >
                  {d.name}
                  {(d.rejected.length > 0 || d.exercises.some(missingSpec)) && (
                    <span role="img" aria-label="à corriger" className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                  )}
                  <span className="ml-auto text-xs font-normal text-muted-foreground">{d.exercises.length} exercice{d.exercises.length > 1 ? 's' : ''}</span>
                  <ChevronDown size={16} className={`shrink-0 text-muted-foreground transition-transform ${opened[i] ? 'rotate-180' : ''}`} />
                </button>
              </h3>
              <div hidden={!opened[i]} className="mt-2">
              <ul className="space-y-3">
                {groupSupersets(d.exercises).map((g, gi) => {
                  const rows = g.items.map(({ e, k }) => (
                    <li key={k} className="text-sm">
                      <div className="flex flex-wrap items-center gap-x-2">
                        <ExerciseName
                          name={e.name}
                          onRename={name => updateDraft(i, { ...d, exercises: d.exercises.map((x, xi) => (xi === k ? { ...x, name, alternatives: undefined, chosen: undefined } : x)) })}
                        />
                        {equipmentInDoubt(e.name) && (
                          <EquipmentSelect
                            compact
                            exerciseName={e.name}
                            value={draftEquipment(e)}
                            onChange={v => updateDraft(i, { ...d, exercises: d.exercises.map((x, xi) => (xi === k ? { ...x, equipment: v ?? null } : x)) })}
                          />
                        )}
                        <span className="ml-auto text-muted-foreground shrink-0">{specLabel(e)}</span>
                      </div>
                      <Technique
                        exercise={e}
                        onChange={value => updateDraft(i, { ...d, exercises: d.exercises.map((x, xi) => (xi === k ? setTechnique(x, value) : x)) })}
                      />
                      {(() => {
                        const key = `${i}-${k}`;
                        if (missingSpec(e)) askedRef.current.add(key);
                        return askedRef.current.has(key) ? (
                          <MissingSpec
                            key={key}
                            exercise={e}
                            onChange={(sets, reps, maxReps) => updateDraft(i, { ...d, exercises: d.exercises.map((x, xi) => (xi === k ? { ...x, sets, reps, maxReps } : x)) })}
                          />
                        ) : null;
                      })()}
                      {e.alternatives && (
                        <fieldset className="mt-2">
                          <legend className="text-xs text-muted-foreground mb-1">Lequel veux-tu garder dans ton programme ?</legend>
                          <div className="flex flex-wrap gap-2" role="radiogroup">
                            {e.alternatives.map((alt, ai) => {
                              const selected = e.chosen === ai;
                              return (
                                <button
                                  key={ai}
                                  role="radio"
                                  aria-checked={selected}
                                  onClick={() => updateDraft(i, { ...d, exercises: d.exercises.map((x, xi) => (xi === k ? chooseAlternative(x, ai) : x)) })}
                                  className={`touch-target rounded-full px-3 text-sm border ${selected ? 'border-primary text-primary bg-primary/10' : 'border-border text-foreground'}`}
                                >
                                  {alt[0].toUpperCase() + alt.slice(1)}
                                </button>
                              );
                            })}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-1">Tu pourras toujours changer en séance.</p>
                        </fieldset>
                      )}
                    </li>
                  ));
                  return g.linked ? (
                    <li key={`g${gi}`} className="onb-superset" aria-label="Superset">
                      <span className="onb-superset-tag">Superset</span>
                      <ul className="space-y-3">{rows}</ul>
                    </li>
                  ) : rows;
                })}
              </ul>
              {d.rejected.length > 0 && <RejectedLines session={d} onChange={next => updateDraft(i, next)} />}
              <AddExercise session={d.name} onAdd={text => updateDraft(i, addExercise(d, text))} />
              </div>
            </section>
          ))}
        </div>
        {drafts.some(d => d.exercises.some(e => e.weight)) && (
          <p className="text-sm text-muted-foreground mb-3 px-1" role="note">
            Charges non reprises : elles arrivent après ta 1re séance.
          </p>
        )}
        {cardio.length > 0 && (
          <div className="rounded-xl border border-border bg-secondary/40 p-3 mb-5 text-sm" role="note">
            <p className="text-foreground font-semibold mb-1">Cardio non ajouté</p>
            <p className="text-muted-foreground">Le programme ne contient que des séances de musculation. Ton cardio se note au fil de tes séances.</p>
            <ul className="mt-2 text-xs text-muted-foreground list-disc pl-5">{cardio.map((l, i) => <li key={i}>{l}</li>)}</ul>
          </div>
        )}
        {incomplete && <p className="text-center text-xs text-muted-foreground mb-3" role="status">Complète les lignes ci-dessus pour continuer.</p>}
        <button className={primaryBtn} disabled={total === 0 || incomplete} onClick={afterVerif}>Continuer <ChevronRight size={20} /></button>
      </Frame>
    );
  }

  // ============================================================ Compte
  if (step === 'compte') {
    return (
      <Frame onBack={() => setStep('verif')} backLabel="Retour à la vérification" dots={dots('compte')}>
        <div className="onb-account w-full"><AccountFlow data={draftData} allowSignup initialView="signup" restoreOnLogin onUploadDone={afterAccount} uploadNow variant="onboarding" /></div>
      </Frame>
    );
  }

  // ============================================================ Profil et objectifs
  if (step === 'profil') {
    return (
      <Frame onBack={() => setStep(cloud ? 'compte' : 'verif')} backLabel="Retour" dots={dots('profil')}>
        <h2 className="text-2xl font-bold text-foreground text-center mb-5">Parle-nous de toi</h2>
        <section className="glass-card p-4 mb-3" aria-label="Profil">
          <h3 className="text-foreground font-semibold mb-3">Profil</h3>
          <div className="grid grid-cols-2 gap-2 mb-3">
            {(['F', 'H'] as const).map(g => (
              <button
                key={g}
                aria-pressed={gender === g}
                onClick={() => setGender(gender === g ? undefined : g)}
                className={`touch-target rounded-full text-sm border ${gender === g ? 'border-primary text-primary bg-primary/10' : 'border-border text-foreground'}`}
              >
                {g === 'F' ? 'Femme' : 'Homme'}
              </button>
            ))}
          </div>
          <label className="onb-field !flex items-center gap-3">
            <span className="text-sm text-muted-foreground">Poids</span>
            <input type="text" inputMode="decimal" aria-label="Poids (kg)" className="min-w-0 flex-1 text-center" value={weight} onChange={e => setWeight(sanitizeDecimalInput(e.target.value))} />
            <span className="text-sm text-muted-foreground">kg</span>
          </label>
        </section>
        <section className="glass-card p-4 mb-3" aria-label="Objectifs par semaine">
          <h3 className="text-foreground font-semibold mb-3">Objectifs par semaine</h3>
          <GoalSlider label="Musculation" tone="text-[#ff1fa9]" accent="accent-[#ff1fa9]" name="Objectif hebdomadaire de séances" min={1} value={weeklyGoal} unit="séance" onChange={setWeeklyGoal} />
          <GoalSlider label="Cardio" tone="text-[#22d3ee]" accent="accent-[#22d3ee]" name="Objectif hebdomadaire d’activités cardio" min={0} value={cardioGoal} unit="activité" onChange={setCardioGoal} />
        </section>
        <p className="text-center text-[11px] text-muted-foreground mb-5">Tu pourras tout modifier dans Réglages.</p>
        {!profileDone && <p className="text-center text-xs text-muted-foreground mb-3" role="status">Choisis Femme ou Homme et indique ton poids pour continuer.</p>}
        <button className={primaryBtn} disabled={!profileDone} onClick={() => setStep('mode')}>Continuer <ChevronRight size={20} /></button>
      </Frame>
    );
  }

  // ============================================================ Mode
  if (step === 'mode') {
    const needs = completeOnlyFeatures(drafts);
    const options: { value: ExperienceMode; title: string; items: string[] }[] = [
      { value: 'simple', title: 'Simple', items: ['Noter mes séries', 'Suivre mon historique', 'Voir mes stats'] },
      {
        value: 'complete',
        title: 'Complet',
        items: ['Méthodes d’intensification (5/3/1, Cluster, EMOM)', 'Training Max et tests de 1RM', 'Suivi du RPE', 'Proposition de décharge (deload)', 'Records de force'],
      },
    ];
    return (
      <Frame onBack={() => setStep('profil')} backLabel="Retour" dots={dots('mode')}>
        <h2 className="text-2xl font-bold text-foreground text-center">Comment tu t’entraînes ?</h2>
        <p className="text-muted-foreground text-sm text-center mt-1 mb-5">Choisis ta façon d’utiliser l’app.</p>
        <div className="space-y-3 mb-3" role="radiogroup" aria-label="Mode d'utilisation">
          {options.map(o => {
            const selected = mode === o.value;
            return (
              <button
                key={o.value}
                role="radio"
                aria-checked={selected}
                onClick={() => setMode(o.value)}
                className={`w-full glass-card p-4 text-left transition-all active:scale-[0.99] ${selected ? 'border-primary/60 ring-1 ring-primary/40' : ''}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <p className="text-foreground font-semibold flex items-center gap-2">
                    {o.title}
                    {o.value === 'complete' && needs.length > 0 && <span className="onb-chip">Conseillé</span>}
                  </p>
                  {selected && <Check size={18} className="text-primary" />}
                </div>
                <ul className="space-y-1.5">
                  {o.items.map(t => (
                    <li key={t} className="flex gap-2 text-sm text-foreground/90"><Check size={14} className="text-success mt-0.5 shrink-0" />{t}</li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
        {needs.length > 0 && (
          <p className="text-sm text-primary mb-3 px-1" role="note">
            Ton programme contient {needs.join(', ').replace(/, ([^,]*)$/, ' et $1')}, qui demande{needs.length > 1 ? 'nt' : ''} le mode Complet.
          </p>
        )}
        <p className="text-center text-[11px] text-muted-foreground mb-5">Tu pourras changer à tout moment dans Réglages.</p>
        <button className={primaryBtn} onClick={() => setStep(mode === 'complete' ? 'force' : 'pret')}>Continuer <ChevronRight size={20} /></button>
      </Frame>
    );
  }

  // ============================================================ Exercices en Force (mode Complet)
  if (step === 'force') {
    return (
      <Frame onBack={() => setStep('mode')} backLabel="Retour" dots={dots('force')}>
        <h2 className="text-2xl font-bold text-foreground text-center mb-5">Les records à suivre</h2>
        <p className="text-sm text-foreground mb-2 px-1">Pour chaque exercice coché :</p>
        <ul className="space-y-1.5 mb-4 px-1">
          {['Suivi détaillé du RPE', 'Accompagnement au test 1RM', 'Statistiques à part'].map(t => (
            <li key={t} className="flex gap-2 text-sm text-foreground/90"><Check size={14} className="text-success mt-0.5 shrink-0" />{t}</li>
          ))}
        </ul>
        <div className="space-y-2 mb-3" role="group" aria-label="Exercices en Force">
          {FORCE_ELIGIBLE_MOVEMENTS.map(m => {
            const on = forceExercises.includes(m);
            return (
              <button
                key={m}
                role="checkbox"
                aria-checked={on}
                onClick={() => setForcePick(on ? forceExercises.filter(x => x !== m) : [...forceExercises, m])}
                className="w-full glass-card px-4 py-3 touch-target flex items-center justify-between text-left text-foreground"
              >
                {m}
                <span className={`onb-box ${on ? 'on' : ''}`}>{on && <Check size={16} />}</span>
              </button>
            );
          })}
        </div>
        <p className="text-center text-[11px] text-muted-foreground mb-5">Tu pourras en ajouter d’autres dans Réglages.</p>
        <button className={primaryBtn} onClick={() => setStep('pret')}>Continuer <ChevronRight size={20} /></button>
      </Frame>
    );
  }

  // ============================================================ Prêt
  const types = imported ? imported.workoutTypes ?? [] : buildWorkoutTypes(drafts, mode, programId.current);
  // Un 5/3/1 sans Training Max ne donne aucune charge : on le rappelle avant de démarrer.
  const needsTM = types.some(t => t.exercises.some(e => e.method?.type === '531' && !(e.method.trainingMax > 0)));
  return (
    <Frame onBack={() => setStep(imported ? (cloud ? 'compte' : 'verif') : mode === 'complete' ? 'force' : 'mode')} backLabel="Retour" dots={dots('pret')}>
      <div className="w-16 h-16 mx-auto mb-4"><BrandMark size={64} /></div>
      <h2 className="text-2xl font-bold text-foreground text-center mb-5">{firstName ? `C’est prêt, ${firstName}.` : 'C’est prêt.'}</h2>
      <div className="glass-card p-4 mb-6 space-y-2 text-foreground">
        {types.slice(0, 6).map(t => (
          <div key={t.id} className="flex justify-between"><b>{t.name}</b><span className="text-muted-foreground">{t.exercises.length} exercice{t.exercises.length > 1 ? 's' : ''}</span></div>
        ))}
        {!imported && <div className="flex justify-between"><b>Mode</b><span className="text-muted-foreground">{mode === 'simple' ? 'Simple' : 'Complet'}</span></div>}
      </div>
      {needsTM && (
        <p className="text-sm text-primary mb-5 px-1" role="note">
          Ton 5/3/1 attend ton Training Max : renseigne-le dans Réglages.
        </p>
      )}
      <button className={primaryBtn} onClick={() => onComplete(partial(mode))}>Démarrer</button>
    </Frame>
  );
};

const GoalSlider = ({ label, name, min, value, unit, tone, accent, onChange }: { tone: string; accent: string; label: string; name: string; min: number; value: number; unit: string; onChange: (v: number) => void }) => (
  <div className="mb-2 last:mb-0">
    <div className="flex items-center justify-between text-sm">
      <span className="text-foreground">{label}</span>
      <span className={`font-bold ${tone}`}>{value} {unit}{value > 1 ? 's' : ''}</span>
    </div>
    <input type="range" aria-label={name} min={min} max={7} value={value} onChange={e => onChange(parseInt(e.target.value, 10))} className={`w-full h-11 ${accent}`} />
  </div>
);

const TECHNIQUES = { none: 'Normal', dropset: 'Drop set', cluster: 'Cluster', emom: 'EMOM', '531': '5/3/1' } as const;

/** Méthode reconnue, en petit gris sous le nom ; la toucher permet de la changer. */
const Technique = ({ exercise, onChange }: { exercise: DraftSession['exercises'][number]; onChange: (value: keyof typeof TECHNIQUES) => void }) => {
  const value = exercise.method ?? (exercise.dropset ? 'dropset' : undefined);
  if (!value && !exercise.unilateral) return null;
  return (
    <div className="-mt-2 flex items-center gap-1 text-xs text-muted-foreground">
      {value && (
        <select
          value={value}
          onChange={e => onChange(e.target.value as keyof typeof TECHNIQUES)}
          aria-label={`Méthode : ${exercise.name}`}
          className="min-h-9 appearance-none border-0 bg-transparent text-xs text-muted-foreground outline-none [field-sizing:content]"
        >
          {Object.entries(TECHNIQUES).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
      )}
      {exercise.unilateral && <span className="min-h-9 content-center">{value ? '· ' : ''}Unilatéral</span>}
    </div>
  );
};

/** Nom d'un exercice reconnu, corrigeable avec le stylo. */
const ExerciseName = ({ name, onRename }: { name: string; onRename: (name: string) => void }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft?.trim() && draft.trim() !== name) onRename(draft.trim());
    setDraft(null);
  };
  if (draft !== null) {
    return (
      <input
        autoFocus
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => e.key === 'Enter' && commit()}
        aria-label={`Nom de l’exercice : ${name}`}
        className="min-h-11 w-full rounded-lg px-3 text-base text-foreground outline-none"
      />
    );
  }
  return (
    <span className="inline-flex items-center text-foreground">
      {name}
      <button type="button" onClick={() => setDraft(name)} aria-label={`Renommer ${name}`} className="-my-2 flex h-11 w-8 items-center justify-center text-muted-foreground">
        <Pencil size={13} />
      </button>
    </span>
  );
};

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

/** Une ligne comme « Leg press 3x » : il manque les répétitions (ou les séries) ; on les demande sous l'exercice. */
const missingSpec = (e: DraftSession['exercises'][number]): boolean => !e.method && (!e.sets || (!e.reps && !e.maxReps));

const MissingSpec = ({ exercise, onChange }: { exercise: DraftSession['exercises'][number]; onChange: (sets: number, reps: number, maxReps?: boolean) => void }) => {
  const num = (v: string) => Math.max(0, Math.min(999, parseInt(v.replace(/\D/g, ''), 10) || 0));
  const unit = exercise.timed ? 'secondes' : 'répétitions';
  // Ce qui manquait au départ est figé : les cases restent là pendant la frappe, puis l'encadré se referme doucement.
  const [askSets] = useState(!exercise.sets);
  const [askReps] = useState(!exercise.reps && !exercise.maxReps);
  const [closed, setClosed] = useState(false);
  const complete = !missingSpec(exercise);
  useEffect(() => {
    if (!complete) { setClosed(false); return; }
    // « max » est un toucher : rien d'autre à taper, on referme plus vite.
    const t = setTimeout(() => setClosed(true), exercise.maxReps ? 450 : 800);
    return () => clearTimeout(t);
  }, [complete, exercise.maxReps]);
  return (
    <div className={`onb-missing-wrap${closed ? ' closed' : ''}`} aria-hidden={closed || undefined}>
      <div className="onb-missing-inner">
        <div className="onb-missing" role="group" aria-label={`À compléter : ${exercise.name}`}>
          {askSets && (
            <label>
              <span>Combien de séries ?</span>
              <input inputMode="numeric" value={exercise.sets || ''} tabIndex={closed ? -1 : 0} onChange={e => onChange(num(e.target.value), exercise.reps, exercise.maxReps)} aria-label={`Séries : ${exercise.name}`} />
            </label>
          )}
          <div className="flex items-center gap-1">
          {askReps && (
            <label>
              <span>Combien de {unit} ?</span>
              <input inputMode="numeric" value={exercise.reps || ''} tabIndex={closed ? -1 : 0} onChange={e => onChange(exercise.sets, num(e.target.value))} aria-label={`${exercise.timed ? 'Secondes' : 'Répétitions'} : ${exercise.name}`} />
            </label>
          )}
          {askReps && !exercise.timed && (
            <button
              type="button"
              aria-pressed={!!exercise.maxReps}
              aria-label={`Au maximum : ${exercise.name}`}
              tabIndex={closed ? -1 : 0}
              onClick={() => onChange(exercise.sets, 0, !exercise.maxReps)}
              className={`touch-target px-2 text-xs italic underline-offset-4 ${exercise.maxReps ? 'text-primary font-semibold underline' : 'text-muted-foreground'}`}
            >
              max
            </button>
          )}
          </div>
        </div>
      </div>
    </div>
  );
};

// Lignes que le lecteur n'a pas comprises : on les montre pour décider de les écarter ou de les corriger.
const RejectedLines = ({ session, onChange }: { session: DraftSession; onChange: (s: DraftSession) => void }) => {
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [errorFor, setErrorFor] = useState<string | null>(null);
  return (
    <div className="mt-3 rounded-lg border border-border/70 p-3" role="note">
      <p className="text-xs font-semibold text-foreground">Lignes à corriger ({session.rejected.length})</p>
      <p className="text-[11px] text-muted-foreground mb-2">Corrige la ligne pour l’ajouter, ou écarte-la. Si tu ne fais rien, elle est écartée.</p>
      <ul className="space-y-3">
        {session.rejected.map(line => (
          <li key={line}>
            <label className="sr-only" htmlFor={`rej-${line}`}>Corriger : {line}</label>
            <input
              id={`rej-${line}`}
              value={edits[line] ?? line}
              onChange={e => { setEdits(p => ({ ...p, [line]: e.target.value })); setErrorFor(null); }}
              className="w-full bg-secondary text-foreground rounded-lg px-3 py-2 text-sm outline-none min-h-[44px]"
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
              <button className="touch-target px-3 text-sm text-muted-foreground" onClick={() => onChange(dropRejectedLine(session, line))}>Écarter</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default Onboarding;
