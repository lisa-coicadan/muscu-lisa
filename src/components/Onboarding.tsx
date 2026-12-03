import { useMemo, useRef, useState, useLayoutEffect } from 'react';
import { Check, ChevronLeft, ChevronRight, FileText, Upload } from 'lucide-react';
import type { AppData } from '@/lib/types';
import { loadData, migrateData } from '@/lib/storage';
import { parseBackupFile } from '@/lib/backupFile';
import type { ExperienceMode } from '@/lib/experienceMode';
import {
  backupIsProminent, buildWorkoutTypes, chooseAlternative, countExercises, draftsFromNotes, dropRejectedLine,
  recoverLine, type DraftSession,
} from '@/lib/onboardingProgram';
import { cloudAccountsAvailable } from '@/lib/cloudSync/client';
import { toast } from '@/hooks/use-toast';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import AccountFlow from '@/components/AccountFlow';
import SetupWizard from '@/components/SetupWizard';
import BrandMark from '@/components/BrandMark';

// Premier lancement. Ordre voulu par Lisa : HISTORIQUE D'ABORD (sauvegarde ou notes, puis vérification),
// COMPTE ENSUITE (l'envoi part juste après le code), puis le choix du mode, puis « Démarrer ».
// Rien n'est écrit dans le téléphone avant « Démarrer » (onComplete) ; abandonner avant le compte ne crée rien en ligne.

type Step = 'accueil' | 'demo' | 'login' | 'sauvegarde' | 'notes' | 'verif' | 'compte' | 'mode' | 'pret';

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

const primaryBtn = 'w-full btn-neon font-semibold py-4 rounded-2xl touch-target text-lg flex items-center justify-center gap-2 transition-transform active:scale-95 disabled:opacity-40';
const secondaryBtn = 'w-full glass-card font-semibold py-4 rounded-2xl touch-target text-lg text-foreground transition-transform active:scale-95';
const smallLink = 'touch-target px-2 text-xs text-muted-foreground underline underline-offset-4 active:text-foreground';

const exportSteps = [
  <>Ouvre l’ancienne app, puis <b>Réglages</b>.</>,
  <>Dans <b>Export / import</b>, touche <b>Exporter</b>.</>,
  <>Un fichier <code>.json</code> se crée : enregistre-le dans <b>Fichiers</b>.</>,
  <>Reviens ici, touche <b>Reprendre ma sauvegarde</b> et choisis ce fichier.</>,
];

const notesRules = [
  <><b>1re ligne</b> : le nom de la séance (<code>Push</code>, <code>Séance 1 : Push</code>).</>,
  <><b>Un exercice par ligne</b> : <code>Développé couché 3x8</code>, <code>3×8</code>, <code>4 séries de 8</code>.</>,
  <><b>Fourchette</b> <code>8-12</code> : on prend le milieu (10).</>,
  <><b>Charge</b> : <code>60kg</code>, <code>@ 60kg</code>.</>,
  <><b>Superset</b> : <code>A + B</code> ou <code>Superset A1 / A2</code>.</>,
  <><b>Méthodes</b> : dropset, cluster, EMOM, 5/3/1, « par jambe » : reconnus en mode Complet.</>,
  <><b>« A ou B »</b> : on te demande lequel garder.</>,
  <>Repos et commentaires : ignorés.</>,
  <>Le programme ne contient que la <b>musculation</b> : le cardio se note au fil de tes séances.</>,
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
  <div role="progressbar" aria-valuenow={index} aria-valuemin={1} aria-valuemax={total} aria-label={`Étape ${index} sur ${total}`} className="flex items-center justify-center gap-2 mb-5">
    {Array.from({ length: total }).map((_, i) => (
      <span key={i} className={`h-1.5 rounded-full transition-all ${i + 1 <= index ? 'w-6 bg-success' : 'w-1.5 bg-secondary'}`} />
    ))}
  </div>
);

const Frame = ({ onBack, backLabel, dots, children }: { onBack?: () => void; backLabel?: string; dots?: { index: number; total: number }; children: React.ReactNode }) => (
  <div className="min-h-screen bg-background px-4 pt-screen pb-8 animate-slide-up max-w-lg mx-auto flex flex-col">
    <div className="h-9 mb-1">
      {onBack && (
        <button onClick={onBack} aria-label={backLabel ?? 'Retour'} className="text-muted-foreground touch-target p-1"><ChevronLeft size={20} /></button>
      )}
    </div>
    {dots && <Dots {...dots} />}
    {children}
  </div>
);

const Onboarding = ({ onComplete, onDemoRequest, now, cloudAvailable }: Props) => {
  const cloud = cloudAvailable ?? cloudAccountsAvailable();
  const prominent = backupIsProminent(now);
  const [step, setStep] = useState<Step>('accueil');
  const [notesText, setNotesText] = useState('');
  const [drafts, setDrafts] = useState<DraftSession[]>([]);
  const [imported, setImported] = useState<AppData | null>(null);
  const [mode, setMode] = useState<ExperienceMode>('simple');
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
    ...(imported ? [] : (['mode'] as Step[])),
    'pret',
  ];
  const dots = (s: Step) => ({ index: Math.max(1, flow.indexOf(s) + 1), total: flow.length });

  // Ce que l'app recevra à « Démarrer ».
  const partial = (m: ExperienceMode): Partial<AppData> => {
    if (imported) return imported;
    const program = { id: programId.current, name: 'Mon programme' };
    return {
      workoutTypes: buildWorkoutTypes(drafts, m, programId.current),
      weeklyGoal: WEEKLY_GOAL,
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
  const hiddenFile = (
    <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Fichier de sauvegarde" onChange={handleImportFile} />
  );

  const afterVerif = () => setStep(cloud ? 'compte' : imported ? 'pret' : 'mode');
  const afterAccount = () => setStep(imported ? 'pret' : 'mode');

  // ============================================================ Démo
  if (step === 'demo') {
    return <SetupWizard onComplete={onComplete} onDemoRequest={onDemoRequest} initialStep="demoIntro" onExit={() => setStep('accueil')} />;
  }

  // ============================================================ Accueil
  if (step === 'accueil') {
    return (
      <div className="relative min-h-screen bg-app flex flex-col items-center justify-center px-6 overflow-hidden animate-slide-up">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-[18%] left-[30%] w-64 h-64 bg-primary/20 rounded-full blur-3xl" />
          <div className="absolute top-[26%] right-[20%] w-56 h-56 bg-accent-purple/18 rounded-full blur-3xl" />
        </div>
        <div className="relative text-center mb-10">
          <div className="relative w-24 h-24 mx-auto mb-6">
            <div className="absolute inset-0 bg-primary/25 rounded-full blur-2xl animate-pulse-glow" />
            <BrandMark size={96} className="relative" />
          </div>
          <div className="mb-4 leading-none">
            <span className="block text-sm font-medium tracking-[0.3em] text-muted-foreground uppercase">muscu</span>
            <span className="block text-5xl font-bold tracking-tight text-foreground text-glow-primary mt-1">lisa</span>
          </div>
          <p className="text-lg text-foreground/90 max-w-[16rem] mx-auto leading-snug">{PUNCHLINE}</p>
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
        <AccountFlow data={draftData} allowSignup={false} />
      </Frame>
    );
  }

  // ============================================================ Sauvegarde
  if (step === 'sauvegarde') {
    return (
      <Frame onBack={() => setStep('accueil')} backLabel="Retour à l'accueil" dots={dots('sauvegarde')}>
        <h2 className="text-2xl font-bold text-foreground text-center">Tu as une sauvegarde ?</h2>
        <p className="text-muted-foreground text-sm text-center mt-1 mb-6">Reprends tout là où tu t’étais arrêté.</p>
        <div className="glass-card p-4 mb-3 border-primary/40 text-center">
          <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-primary bg-primary/10 rounded-full px-2.5 py-1 mb-2">Si tu avais l’ancienne app</span>
          <button onClick={() => fileRef.current?.click()} className="block w-full text-foreground font-semibold text-lg touch-target">
            <Upload size={16} className="inline mr-2 -mt-0.5" />Reprendre ma sauvegarde
          </button>
          <p className="text-sm text-muted-foreground">Choisis ton fichier .json.</p>
          <button onClick={() => setExportOpen(true)} className={`${smallLink} mt-2`}>Comment exporter ?</button>
        </div>
        <button onClick={() => setStep('notes')} className="w-full glass-card p-4 text-center transition-transform active:scale-[0.99]">
          <span className="block text-foreground font-semibold text-lg">Non, je commence</span>
          <span className="block text-sm text-muted-foreground">Je colle mes notes.</span>
        </button>
        {hiddenFile}
        <SimpleSheet open={exportOpen} onOpenChange={setExportOpen} title="Comment exporter ma sauvegarde ?">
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
          placeholder={'Push\nDéveloppé couché : 3x8\nDéveloppé militaire 4x12 à 10kg\n\nPull\nTractions 4x6\nRowing 3x10'}
          rows={9}
          aria-label="Tes notes"
          className="w-full bg-secondary text-foreground rounded-xl px-3 py-3 text-sm outline-none resize-none min-h-[200px] mb-3 font-mono"
        />
        {liveCount > 0 ? (
          <p className="text-center text-sm text-success mb-4" role="status">
            {detected} séance{detected > 1 ? 's' : ''} · {liveCount} exercice{liveCount > 1 ? 's' : ''} détecté{liveCount > 1 ? 's' : ''}
          </p>
        ) : (
          <p className="text-center text-xs text-muted-foreground mb-4" role="status">
            {notesText.trim() === '' ? 'Colle ou écris tes notes pour continuer.' : 'Aucun exercice reconnu pour l’instant : vérifie le format (voir l’aide).'}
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
        {hiddenFile}
        <SimpleSheet open={rulesOpen} onOpenChange={setRulesOpen} title="Comment écrire mes notes ?">
          <ul className="list-disc pl-5 space-y-2">{notesRules.map((t, i) => <li key={i}>{t}</li>)}</ul>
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
    return (
      <Frame onBack={() => setStep('notes')} backLabel="Retour à mes notes" dots={dots('verif')}>
        <h2 className="text-2xl font-bold text-foreground text-center">Voilà ce qu’on a compris</h2>
        <p className="text-muted-foreground text-sm text-center mt-1 mb-5">Vérifie, tu pourras tout modifier ensuite.</p>
        <div className="space-y-4 mb-5">
          {drafts.map((d, i) => (
            <section key={i} className="glass-card p-4" aria-label={d.name}>
              <h3 className="text-foreground font-bold mb-2">{d.name}</h3>
              <ul className="space-y-3">
                {d.exercises.map((e, k) => (
                  <li key={k} className="text-sm">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-foreground">{e.name}</span>
                      <span className="text-muted-foreground shrink-0">
                        {e.sets || '?'} × {e.reps || '?'}{e.weight ? ` · ${e.weight} kg` : ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {e.method && <span className="text-[10px] rounded-full px-2 py-0.5 bg-primary/10 text-primary">{e.method === '531' ? '5/3/1' : e.method === 'cluster' ? 'Cluster' : 'EMOM'}</span>}
                      {e.dropset && <span className="text-[10px] rounded-full px-2 py-0.5 bg-accent-purple/10 text-accent-purple">Dropset</span>}
                      {e.supersetRole && <span className="text-[10px] rounded-full px-2 py-0.5 bg-accent-blue/10 text-accent-blue">Superset</span>}
                      {e.unilateral && <span className="text-[10px] rounded-full px-2 py-0.5 bg-secondary text-muted-foreground">Un côté à la fois</span>}
                    </div>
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
                ))}
              </ul>
              {d.rejected.length > 0 && <RejectedLines session={d} onChange={next => updateDraft(i, next)} />}
            </section>
          ))}
        </div>
        {cardio.length > 0 && (
          <div className="rounded-xl border border-border bg-secondary/40 p-3 mb-5 text-sm" role="note">
            <p className="text-foreground font-semibold mb-1">Cardio non ajouté</p>
            <p className="text-muted-foreground">Le programme ne contient que des séances de musculation. Ton cardio se note au fil de tes séances.</p>
            <ul className="mt-2 text-xs text-muted-foreground list-disc pl-5">{cardio.map((l, i) => <li key={i}>{l}</li>)}</ul>
          </div>
        )}
        <button className={primaryBtn} disabled={total === 0} onClick={afterVerif}>Continuer <ChevronRight size={20} /></button>
      </Frame>
    );
  }

  // ============================================================ Compte
  if (step === 'compte') {
    return (
      <Frame onBack={() => setStep('verif')} backLabel="Retour à la vérification" dots={dots('compte')}>
        <AccountFlow data={draftData} allowSignup deferUpload={false} />
        <button className={`${smallLink} self-center mt-2`} onClick={afterAccount}>Continuer</button>
      </Frame>
    );
  }

  // ============================================================ Mode
  if (step === 'mode') {
    const options: { value: ExperienceMode; title: string; items: string[] }[] = [
      { value: 'simple', title: 'Simple', items: ['Noter mes séries', 'Suivre mon historique', 'Voir mes stats'] },
      {
        value: 'complete',
        title: 'Complet',
        items: ['Méthodes d’intensification (5/3/1, Cluster, EMOM)', 'Training Max et tests de 1RM', 'Suivi du RPE', 'Proposition de décharge (deload)', 'Records de force'],
      },
    ];
    return (
      <Frame onBack={() => setStep(cloud ? 'compte' : 'verif')} backLabel="Retour" dots={dots('mode')}>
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
                  <p className="text-foreground font-semibold">{o.title}</p>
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
        <p className="text-center text-[11px] text-muted-foreground mb-5">Tu pourras changer à tout moment dans Réglages.</p>
        <button className={primaryBtn} onClick={() => setStep('pret')}>Continuer <ChevronRight size={20} /></button>
      </Frame>
    );
  }

  // ============================================================ Prêt
  const types = imported ? imported.workoutTypes ?? [] : buildWorkoutTypes(drafts, mode, programId.current);
  return (
    <Frame onBack={() => setStep(imported ? (cloud ? 'compte' : 'verif') : 'mode')} backLabel="Retour" dots={dots('pret')}>
      <div className="w-16 h-16 mx-auto mb-4"><BrandMark size={64} /></div>
      <h2 className="text-2xl font-bold text-foreground text-center mb-5">C’est prêt.</h2>
      <div className="glass-card p-4 mb-6 space-y-2 text-foreground">
        {types.slice(0, 6).map(t => (
          <div key={t.id} className="flex justify-between"><b>{t.name}</b><span className="text-muted-foreground">{t.exercises.length} exercice{t.exercises.length > 1 ? 's' : ''}</span></div>
        ))}
        {!imported && <div className="flex justify-between"><b>Mode</b><span className="text-muted-foreground">{mode === 'simple' ? 'Simple' : 'Complet'}</span></div>}
      </div>
      <button className={primaryBtn} onClick={() => onComplete(partial(mode))}>Démarrer</button>
    </Frame>
  );
};

// Lignes que le lecteur n'a pas comprises : on les montre pour décider de les écarter ou de les corriger.
const RejectedLines = ({ session, onChange }: { session: DraftSession; onChange: (s: DraftSession) => void }) => {
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [errorFor, setErrorFor] = useState<string | null>(null);
  return (
    <div className="mt-3 rounded-lg border border-border/70 p-3" role="note">
      <p className="text-xs font-semibold text-foreground">Lignes non comprises ({session.rejected.length})</p>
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
                className="touch-target px-3 text-sm text-primary"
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
