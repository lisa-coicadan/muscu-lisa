import { useState, useRef, useMemo, useEffect } from 'react';
import { AppData, WorkoutType, Exercise, ExerciseMethod, ExerciseEquipment, EQUIPMENT_LABELS, Program, WORKOUT_COLORS, BodyWeightLog, DEFAULT_APP_DATA, Gender, DeloadType, DeloadIntensity } from '@/lib/types';
import { linkSuperset, unlinkSuperset, buildExerciseBlocks, flattenBlocks, ExerciseBlock } from '@/lib/superset';
import { setFiveThreeOneWeek } from '@/lib/531';
import { notesNotice, parseSessionNotes, parseMultiSessionNotes, NOTES_SYNTAX_HELP, NOTES_SYNTAX_HELP_FILL } from '@/lib/notesParser';
import { getEmomConfig, getEmomWeight, getDefaultEmomPercentage } from '@/lib/emom';
import { getClusterConfig, getMiniSeriesWeight, CLUSTER_PRESETS } from '@/lib/cluster';
import { estimateOneRepMax, estimateTrainingMax } from '@/lib/trainingMax';
import { withNameDetectedTags, detectEquipmentFromName, detectUnilateralFromName } from '@/lib/exerciseNormalize';
import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { ExperienceMode, disableMethods, restoreMethods } from '@/lib/experienceMode';
import { RPE_LEVELS, getRpeLevel } from '@/lib/rpeLevel';
import { ArrowLeft, Plus, Scale, Download, Upload, Database, AlertTriangle, FileText, TrendingDown, TrendingUp, User, RefreshCw, ChevronDown, Target, Dumbbell, Undo2, Share, Check, X, Pencil, Trash2 } from 'lucide-react';
import SessionList from './SessionList';
import { ProgramCard, OldPrograms, NewProgram } from './ProgramViews';
import { Sheet, SheetContent, SheetTitle } from './ui/sheet';
import { SortableList, DragHandle } from './SortableBlock';
import { cloudAccountsAvailable } from '@/lib/cloudSync/client';
import { hasStoredAccountSession } from '@/lib/cloudSync/sharedService';
import { loadData, saveData, clearStoredData, readBackup, restoreFromBackup, DataBackup } from '@/lib/storage';
import { EXPORT_MESSAGES, exportBackup, parseBackupFile } from '@/lib/backupFile';
import { toast } from '@/hooks/use-toast';
import SwipeBackScreen from './SwipeBackScreen';
import InstallDialog, { isStandalone } from './InstallGuide';
import { canShowInstallHelp } from '@/lib/migration';
import { getActiveDeload, buildManualDeloadPatch, buildDeloadDeactivatePatch, evaluateDeloadCriteria, buildDeloadAcceptPatch, buildDeloadDismissPatch } from '@/lib/deload';
import { formatDaysSince } from '@/lib/bodyweightReminder';
import { parseDecimalInput, sanitizeDecimalInput } from '@/lib/decimalInput';
import { repsUnit } from '@/lib/timedExercise';



// French names for WORKOUT_COLORS, same order, so color-swatch buttons can carry a
// distinguishing aria-label instead of the identical "Choisir une couleur" for all eight.
const WORKOUT_COLOR_NAMES = ['cyan', 'violet', 'magenta', 'ambre', 'indigo', 'turquoise', 'rouge', 'jaune'];

const DELOAD_TYPE_LABELS: Record<DeloadType, string> = { charges: 'Charges', volume: 'Volume', both: 'Charges + volume' };
const DELOAD_INTENSITY_LABELS: Record<DeloadIntensity, string> = { light: 'Léger', medium: 'Moyen' };

interface SettingsPanelProps {
  data: AppData;
  onUpdateData: (partial: Partial<AppData>) => void;
  onClose: () => void;
}

const SettingsPanel = ({ data, onUpdateData, onClose }: SettingsPanelProps) => {
  const [workoutTypes, setWorkoutTypes] = useState<WorkoutType[]>([...data.workoutTypes]);
  const [programs, setPrograms] = useState<Program[]>(data.programs && data.programs.length > 0 ? [...data.programs] : []);
  const [activeProgramId, setActiveProgramId] = useState<string | null>(data.activeProgramId ?? (programs[0]?.id ?? null));
  const [bodyWeight, setBodyWeight] = useState('');
  // Shown as the field's placeholder (not pre-filled as its value — typing nothing and
  // saving must stay a no-op, not silently re-log today's date with an old number) and in
  // the "Dernier : X kg" caption below it.
  const lastBodyWeightLog = useMemo(() => {
    const logs = data.bodyWeightLogs || [];
    return logs.length > 0 ? [...logs].sort((a, b) => b.date.localeCompare(a.date))[0] : undefined;
  }, [data.bodyWeightLogs]);
  const [gender, setGender] = useState<Gender | undefined>(data.gender);
  // Simple / Complet (src/lib/experienceMode.ts) — appliqué à l'enregistrement, comme le reste.
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>(data.experienceMode ?? 'complete');
  const simple = experienceMode === 'simple';
  const [rpeLevel, setRpeLevel] = useState(data.rpeLevel);
  const shownRpe = getRpeLevel({ rpeLevel, experienceMode });
  const [tab, setTab] = useState<'program' | 'advanced'>('program');
  const [view, setView] = useState<'old' | 'new' | 'review' | null>(null);
  const [section, setSection] = useState<string | null>(null);
  // Méthodes mises de côté par le passage en Simple : Simple efface tout de suite les méthodes des
  // exercices affichés, un retour immédiat en Complet les remet (src/lib/experienceMode.ts).
  const [methodsBackup, setMethodsBackup] = useState<Record<string, ExerciseMethod>>(data.methodsBackup ?? {});
  const chooseMode = (mode: ExperienceMode) => {
    if (mode === experienceMode) return;
    // Le choix s'applique tout de suite dans toute l'app (écran Séance compris), sans attendre
    // « Enregistrer » : on transforme à la fois ce qui est déjà enregistré et ce qui est en cours
    // de modification ici.
    if (mode === 'simple') {
      const off = disableMethods(workoutTypes, methodsBackup);
      const saved = disableMethods(data.workoutTypes, data.methodsBackup);
      setWorkoutTypes(off.workoutTypes);
      setMethodsBackup(off.backup);
      onUpdateData({ experienceMode: mode, workoutTypes: saved.workoutTypes, methodsBackup: saved.backup });
    } else {
      setWorkoutTypes(restoreMethods(workoutTypes, methodsBackup));
      setMethodsBackup({});
      onUpdateData({ experienceMode: mode, workoutTypes: restoreMethods(data.workoutTypes, data.methodsBackup), methodsBackup: undefined });
    }
    setExperienceMode(mode);
  };
  const [weeklyGoal, setWeeklyGoal] = useState(data.weeklyGoal);
  const [cardioWeeklyGoal, setCardioWeeklyGoal] = useState(data.cardioWeeklyGoal ?? 2);
  // Movements tracked in Stats > Records Force — presence in the array IS the checked
  // state, for both the 6 fixed movements and any custom "Autre" entry (see the section
  // below "Objectifs"). Unchecking a custom entry removes it outright, there's no separate
  // "known but unchecked" list to maintain.
  const [forceExercises, setForceExercises] = useState<string[]>(data.forceExercises ?? []);
  const [forceExercisesModalOpen, setForceExercisesModalOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesText, setNotesText] = useState('');
  const [notesTargetId, setNotesTargetId] = useState<string | null>(null);
  const [colorPickerFor, setColorPickerFor] = useState<string | null>(null);
  // Scrolls a just-added workout type into view (see addWorkoutType) — cleared right after
  // so editing/reordering later never re-triggers a scroll.
  const [newlyAddedTypeId, setNewlyAddedTypeId] = useState<string | null>(null);
  // Séances repliées par défaut (la page était trop longue). Une séance créée pendant que
  // Réglages est ouvert — bouton d'ajout ou notes — est ouverte d'office. Pur état d'écran :
  // replier ne perd aucune modification, tout vit dans `workoutTypes`.
  const initialTypeIds = useRef(new Set(data.workoutTypes.map(t => t.id)));
  const [openTypes, setOpenTypes] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!newlyAddedTypeId) return;
    document.querySelector(`[data-session="${newlyAddedTypeId}"]`)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    setNewlyAddedTypeId(null);
  }, [newlyAddedTypeId]);
  const [supersetPickerFor, setSupersetPickerFor] = useState<string | null>(null);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  // useRef's initial value is only ever read on the very first render — freezes exactly
  // what save() would have produced if nothing changed, so isDirty below is a plain diff
  // against it instead of needing every one of the many mutators (updateExercise,
  // linkExerciseSuperset, toggleHide, ...) to separately flag a "dirty" flag by hand.
  const initialSnapshot = useRef(JSON.stringify({ workoutTypes, programs, activeProgramId, gender, weeklyGoal, cardioWeeklyGoal, forceExercises, experienceMode, rpeLevel })).current;
  const isDirty = useMemo(() => {
    const current = JSON.stringify({ workoutTypes, programs, activeProgramId, gender, weeklyGoal, cardioWeeklyGoal, forceExercises, experienceMode, rpeLevel });
    return current !== initialSnapshot || bodyWeight.trim() !== '';
  }, [workoutTypes, programs, activeProgramId, gender, weeklyGoal, cardioWeeklyGoal, forceExercises, experienceMode, rpeLevel, bodyWeight, initialSnapshot]);
  // window.prompt() is silently disabled by iOS Safari in standalone (home-screen) PWAs —
  // it never shows anything and returns null, so "Nouveau"/"Renommer" would do nothing on
  // her phone. This in-app modal replaces it for both flows.
  const [namePrompt, setNamePrompt] = useState<{ title: string; placeholder?: string; onSubmit: (name: string) => void } | null>(null);
  const [namePromptValue, setNamePromptValue] = useState('');
  // window.confirm() has the same iOS standalone-PWA reliability issue as window.prompt()
  // above — this in-app modal replaces every window.confirm() in this file.
  const [confirmDialog, setConfirmDialog] = useState<{ title: string; message: string; confirmLabel: string; danger?: boolean; onConfirm: () => void } | null>(null);
  const [expandedMethodFor, setExpandedMethodFor] = useState<string | null>(null);
  // "Options avancées" per exercise (Drop set / Max de reps / Force) — collapsed by
  // default, since most exercises never touch them and showing all three inline on every
  // card made this list of exercises feel dense/overwhelming to scan.
  const [expandedAdvancedFor, setExpandedAdvancedFor] = useState<string | null>(null);
  // Remembers the Training Max an exercise had right before "Retirer" (Réglages-session
  // only, never persisted) — so accidentally removing a method then picking one again
  // doesn't silently reset it to the 60 default. Lost on reload, same tradeoff as
  // WorkoutTab's session-only tagOverrides/methodOverrides.
  const [lastKnownTM, setLastKnownTM] = useState<Record<string, number>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Manual deload activation (Réglages) — separate from the auto-recommended flow in
  // WorkoutTab (shouldShowDeloadRecommendation), lets her start a recovery week on her own
  // schedule instead of waiting for the criteria to trigger. Applied immediately via
  // onUpdateData, same as handleReset/handleForceUpdate below, not gated behind "Enregistrer".
  const [manualDeloadOpen, setManualDeloadOpen] = useState(false);
  const [manualDeloadSource, setManualDeloadSource] = useState<'recommendation' | 'manual'>('manual');
  const [manualDeloadType, setManualDeloadType] = useState<DeloadType>('both');
  const [manualDeloadIntensity, setManualDeloadIntensity] = useState<DeloadIntensity>('medium');
  const [manualDeloadDays, setManualDeloadDays] = useState(7);
  const activeDeload = getActiveDeload(data);
  // Bypasses shouldShowDeloadRecommendation's dismissedUntil/5-3-1-alignment gates on
  // purpose — those only govern *when to interrupt her* with the WorkoutTab banner, not
  // whether a recommendation exists. Réglages is where she can always find it again even
  // after "Ignorer" snoozed the banner for 7 days.
  const recCriteria = evaluateDeloadCriteria(data);
  // Deload/Sauvegarde sont repliées par défaut pour ne pas surcharger la page — sauf le
  // deload, qui doit rester visible d'emblée s'il y a une action à prendre (deload actif
  // ou recommandé), jamais caché derrière un clic supplémentaire.
  const [deloadOpen, setDeloadOpen] = useState(() => !!activeDeload || recCriteria.anyTrue);
  const [backupOpen, setBackupOpen] = useState(false);
  // Compte connecté : l'export/import est dans « Mon compte » et « Réinitialiser » n'existe plus (le compte fait foi,
  // se déconnecter efface le téléphone). Sans compte (version de tout le monde, ou déconnectée) : tout reste ici.
  const [onAccount] = useState(() => cloudAccountsAvailable() && hasStoredAccountSession());
  // « Comment installer l'app » : sur iPhone, tant que l'app n'est pas sur l'écran d'accueil.
  const [installOpen, setInstallOpen] = useState(false);
  const showInstallHelp = canShowInstallHelp({ search: window.location.search, dev: import.meta.env.DEV, userAgent: navigator.userAgent, standalone: isStandalone() });
  const [autoBackup, setAutoBackup] = useState<DataBackup | null>(() => readBackup());
  // Relit la copie de secours à chaque ouverture de la section plutôt qu'en continu — elle
  // ne change qu'au rythme des sauvegardes de fond (voir saveData), pas besoin de plus.
  useEffect(() => {
    if (backupOpen) setAutoBackup(readBackup());
  }, [backupOpen]);

  // Program management ----------------------------------------------------------
  // Switching the active program via its pill used to only move `activeProgramId` —
  // it never touched `hidden`, so a program made inactive earlier (via createProgram's
  // auto-hide, or a previous switch) stayed hidden forever and the newly-picked program's
  // own sessions, if they'd been hidden by an earlier switch away from it, stayed hidden
  // too. Every session tied to a program (types with no programId are untouched — they're
  // always shown regardless of active program, same convention as WorkoutTab's filter)
  // is resynced in one pass: visible if it belongs to the program being switched to,
  // hidden otherwise.
  const switchActiveProgram = (programId: string) => {
    const now = new Date().toISOString().split('T')[0];
    setPrograms(prev => prev.map(p => {
      if (p.id === programId) return { ...p, startedAt: now, endedAt: undefined };
      return p.id === activeProgramId ? { ...p, endedAt: now } : p;
    }));
    setActiveProgramId(programId);
    setWorkoutTypes(prev => prev.map(t =>
      t.programId ? { ...t, hidden: t.programId !== programId } : t
    ));
  };

  // Rename/delete now live as a pencil/trash icon on each row of the program list, not
  // just on whichever program happens to be active — so both take an explicit programId
  // instead of always acting on activeProgramId.
  const renameProgram = (programId: string) => {
    const current = programs.find(p => p.id === programId);
    if (!current) return;
    setNamePromptValue(current.name);
    setNamePrompt({
      title: 'Renommer le programme',
      onSubmit: name => {
        setPrograms(prev => prev.map(p => p.id === programId ? { ...p, name } : p));
      },
    });
  };

  const deleteProgram = (programId: string) => {
    if (programs.length <= 1) {
      toast({ title: 'Impossible', description: 'Garde au moins un programme.', variant: 'destructive' });
      return;
    }
    const current = programs.find(p => p.id === programId);
    const owned = workoutTypes.filter(t => t.programId === programId && !t.hidden).length;
    setConfirmDialog({
      title: 'Supprimer ce programme ?',
      message: `Supprimer "${current?.name}" ? Ses ${owned} séance(s) seront masquées (non supprimées, tu retrouveras leur historique dans Calendrier/Stats).`,
      confirmLabel: 'Supprimer',
      danger: true,
      onConfirm: () => {
        const remaining = programs.filter(p => p.id !== programId);
        setPrograms(remaining);
        // Hide owned workoutTypes rather than deleting them — history/stats keep referencing
        // them by id unaffected, they just stop being offered anywhere as selectable.
        if (activeProgramId === programId) {
          // Falls back to the next program AND makes its own sessions visible in the same
          // pass — same resync switchActiveProgram does, otherwise she'd land on a fallback
          // program whose sessions are still hidden from whenever it was last inactive.
          const fallback = remaining[0];
          setActiveProgramId(fallback?.id ?? null);
          setWorkoutTypes(prev => prev.map(t =>
            t.programId ? { ...t, hidden: fallback ? t.programId !== fallback.id : true } : t
          ));
        } else {
          setWorkoutTypes(prev => prev.map(t => t.programId === programId ? { ...t, hidden: true } : t));
        }
      },
    });
  };


  const handleParseNotes = () => {
    if (notesTargetId) {
      // Filling in an existing empty session shell (e.g. one auto-duplicated when
      // creating a new program) — always a single session, updated in place instead of
      // creating a second session with the same name. parseSessionNotes always treats
      // line 1 as the title, so prepend the target's own name as a throwaway title line
      // so every line she typed is parsed as an exercise instead of being swallowed.
      const targetName = workoutTypes.find(t => t.id === notesTargetId)?.name;
      const result = parseSessionNotes(targetName ? `${targetName}\n${notesText}` : notesText);
      if (result.exercises.length === 0) {
        toast({
          title: 'Aucun exercice reconnu',
          description: 'Vérifie le format (voir l\'aide juste au-dessus) et réessaie.',
          variant: 'destructive',
        });
        return;
      }
      const parsedExercises: Exercise[] = result.exercises.map((e, i) => withNameDetectedTags({
        id: `e${Date.now()}-${i}`,
        name: e.name,
        sets: e.sets,
        reps: e.reps,
        supersetGroupId: e.supersetGroupId,
        supersetRole: e.supersetRole,
        timed: e.timed,
        amrap: e.maxReps || undefined,
      }));
      setWorkoutTypes(prev => prev.map(t => t.id === notesTargetId ? { ...t, exercises: parsedExercises } : t));
      setNotesTargetId(null);
      setNotesText('');
      setNotesOpen(false);
      if (result.unrecognizedLines.length > 0) {
        toast({
          title: `Séance complétée (${result.exercises.length} exercice${result.exercises.length > 1 ? 's' : ''})`,
          description: `${result.unrecognizedLines.length} ligne(s) non reconnue(s), à ajouter à la main : ${result.unrecognizedLines.join(' / ')} ${notesNotice([result])}`,
        });
      } else {
        toast({
          title: 'Séance complétée',
          description: `${result.exercises.length} exercice${result.exercises.length > 1 ? 's' : ''} ajouté${result.exercises.length > 1 ? 's' : ''} depuis tes notes. ${notesNotice([result])}`,
        });
      }
      return;
    }

    // Creating new session(s) — a single paste can contain several sessions back-to-back,
    // each starting with a "Séance : Nom" line; an ordinary single-session paste still
    // comes back as a 1-element array.
    const results = parseMultiSessionNotes(notesText);
    const totalExercises = results.reduce((sum, r) => sum + r.exercises.length, 0);
    if (totalExercises === 0) {
      toast({
        title: 'Aucun exercice reconnu',
        description: 'Vérifie le format (voir l\'aide juste au-dessus) et réessaie.',
        variant: 'destructive',
      });
      return;
    }
    const baseIndex = workoutTypes.length;
    const newTypes: WorkoutType[] = results
      .filter(r => r.exercises.length > 0)
      .map((r, i) => ({
        id: `wt${Date.now()}_${i}`,
        name: r.sessionName || 'Nouvelle séance',
        color: WORKOUT_COLORS[(baseIndex + i) % WORKOUT_COLORS.length],
        exercises: r.exercises.map((e, ei) => withNameDetectedTags({
          id: `e${Date.now()}-${i}-${ei}`,
          name: e.name,
          sets: e.sets,
          reps: e.reps,
          supersetGroupId: e.supersetGroupId,
          supersetRole: e.supersetRole,
          timed: e.timed,
          amrap: e.maxReps || undefined,
        })),
        programId: activeProgramId ?? undefined,
      }));
    setWorkoutTypes([...newTypes, ...workoutTypes]);
    setNotesText('');
    setNotesOpen(false);
    const unrecognizedLines = results.flatMap(r => r.unrecognizedLines);
    if (unrecognizedLines.length > 0) {
      toast({
        title: newTypes.length > 1 ? `${newTypes.length} séances créées` : 'Séance créée',
        description: `${unrecognizedLines.length} ligne(s) non reconnue(s), à ajouter à la main : ${unrecognizedLines.join(' / ')} ${notesNotice(results)}`,
      });
    } else {
      toast({
        title: newTypes.length > 1 ? `${newTypes.length} séances créées` : 'Séance créée',
        description: newTypes.length === 1
          ? `${newTypes[0].exercises.length} exercice${newTypes[0].exercises.length > 1 ? 's' : ''} ajouté${newTypes[0].exercises.length > 1 ? 's' : ''} depuis tes notes. ${notesNotice(results)}`
          : notesNotice(results) || undefined,
      });
    }
  };

  const handleExport = async () => {
    try {
      toast(EXPORT_MESSAGES[await exportBackup(loadData())]);
    } catch (e) {
      toast({ title: 'Erreur export', description: String(e), variant: 'destructive' });
    }
  };

  const handleImportClick = () => fileInputRef.current?.click();

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imported = await parseBackupFile(file);
      setConfirmDialog({
        title: 'Restaurer cette sauvegarde ?',
        message: `${imported.sessions.length} séances\n${imported.workoutTypes.length} types de séance\n\nCela remplacera les données actuelles de cet appareil.`,
        confirmLabel: 'Restaurer',
        danger: true,
        onConfirm: () => {
          // Efface d'abord l'existant : la restauration est une intention explicite déjà
          // confirmée (compteurs affichés ci-dessus), saveData() ne doit pas la refuser au
          // prétexte qu'elle remplace des données par un fichier plus petit.
          clearStoredData();
          saveData(imported);
          toast({ title: 'Sauvegarde restaurée', description: 'Rechargement…' });
          setTimeout(() => window.location.reload(), 400);
        },
      });
    } catch (err) {
      toast({
        title: 'Import impossible',
        description: err instanceof Error ? err.message : 'Fichier JSON invalide.',
        variant: 'destructive',
      });
    }
  };

  const handleReset = () => {
    setConfirmDialog({
      title: "Réinitialiser complètement l'app ?",
      message:
        `Ceci supprime définitivement TOUTES les données de cet appareil ` +
        `(${data.sessions?.length || 0} séances, programmes, réglages) et relance l'écran d'initialisation.\n\n` +
        `As-tu bien exporté une sauvegarde JSON récente ? Cette action est irréversible.`,
      confirmLabel: 'Réinitialiser',
      danger: true,
      onConfirm: () => {
        // Même raison que pour la restauration d'un export : intention explicite déjà
        // confirmée, saveData() ne doit pas la refuser au prétexte qu'elle vide les données.
        clearStoredData();
        onUpdateData(DEFAULT_APP_DATA);
      },
    });
  };

  const handleRestoreAutoBackup = () => {
    if (!autoBackup) return;
    setConfirmDialog({
      title: 'Restaurer la copie de secours ?',
      message:
        `Copie du ${new Date(autoBackup.savedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} ` +
        `(${autoBackup.data.sessions?.length || 0} séances, ${autoBackup.data.workoutTypes?.length || 0} types de séance).\n\n` +
        `Cela remplacera les données actuelles de cet appareil.`,
      confirmLabel: 'Restaurer',
      danger: true,
      onConfirm: () => {
        restoreFromBackup();
        toast({ title: 'Copie de secours restaurée', description: 'Rechargement…' });
        setTimeout(() => window.location.reload(), 400);
      },
    });
  };

  // Filet de secours si l'auto-update (PWAUpdatePrompt.tsx) ne se déclenche jamais sur un
  // appareil donné (vécu en réel sur iOS/Safari) : force le nettoyage du service worker et
  // de son cache technique puis recharge, SANS toucher au localStorage (les séances restent
  // intactes) — contrairement à "Réinitialiser l'app" ci-dessous qui efface tout exprès.
  const handleForceUpdate = () => {
    setConfirmDialog({
      title: 'Forcer la mise à jour ?',
      message:
        `À utiliser seulement si l'app semble bloquée sur une ancienne version. ` +
        `Recharge la page depuis zéro (efface la séance en cours si tu es en plein ` +
        `entraînement) mais ne touche à aucune séance enregistrée.`,
      confirmLabel: 'Forcer la mise à jour',
      onConfirm: async () => {
        try {
          if ('serviceWorker' in navigator) {
            const registrations = await navigator.serviceWorker.getRegistrations();
            await Promise.all(registrations.map(r => r.unregister()));
          }
          if ('caches' in window) {
            const cacheNames = await caches.keys();
            await Promise.all(cacheNames.map(name => caches.delete(name)));
          }
        } finally {
          window.location.reload();
        }
      },
    });
  };


  const save = () => {
    // Simple : plus aucune méthode (mises de côté) ; Complet : on les remet.
    const modeTypes = simple
      ? disableMethods(workoutTypes, methodsBackup)
      : { workoutTypes: restoreMethods(workoutTypes, methodsBackup), backup: undefined };
    const partial: Partial<AppData> = {
      workoutTypes: modeTypes.workoutTypes, weeklyGoal, cardioWeeklyGoal, programs, activeProgramId,
      gender, forceExercises, experienceMode, methodsBackup: modeTypes.backup, rpeLevel,
    };

    // Add body weight log if entered
    const enteredBodyWeight = parseDecimalInput(bodyWeight);
    if (enteredBodyWeight !== null && enteredBodyWeight > 0) {
      const newLog: BodyWeightLog = {
        date: new Date().toISOString().split('T')[0],
        weight: enteredBodyWeight,
      };
      partial.bodyWeightLogs = [...(data.bodyWeightLogs || []), newLog];
    }

    onUpdateData(partial);
    onClose();
  };

  // Shared by the back-arrow button and the swipe gesture below — the back arrow used to
  // call onClose() directly, silently discarding anything not already pushed through the
  // "Enregistrer les réglages" button at the bottom.
  const attemptClose = () => {
    if (isDirty) { setShowUnsavedConfirm(true); return; }
    onClose();
  };

  // The swipe-to-close gesture (see <SwipeBackScreen> below) reveals the Séance screen:
  // this panel is rendered as a `fixed` overlay ON TOP of it (see WorkoutTab), which stays
  // mounted underneath. `canClose` vetoes the close when there are unsaved changes;
  // `onBlocked` then raises the same confirm dialog the back-arrow button uses.

  // Appended at the end (not prepended) so the "Ajouter un type de séance" button — itself
  // at the bottom of the list — lands right next to the card it just created; newlyAddedTypeId
  // then drives the scroll-into-view below since a card added at the bottom of a long,
  // already-scrolled list is otherwise invisible without her scrolling down herself.
  const addWorkoutType = () => {
    const colorIdx = workoutTypes.length % WORKOUT_COLORS.length;
    const newId = `wt${Date.now()}`;
    setWorkoutTypes([...workoutTypes, {
      id: newId,
      name: '',
      color: WORKOUT_COLORS[colorIdx],
      exercises: [],
      programId: activeProgramId ?? undefined,
    }]);
    setNewlyAddedTypeId(newId);
  };

  const renderEmptySession = (type: WorkoutType) => (notesOpen && notesTargetId === type.id ? (
    <div className="mb-2">
      <pre className="text-[10px] text-muted-foreground whitespace-pre-wrap bg-secondary rounded-lg p-2.5 mb-2">{NOTES_SYNTAX_HELP_FILL}</pre>
      <textarea autoFocus value={notesText} onChange={e => setNotesText(e.target.value)} rows={6}
        placeholder={'Développé couché : 3x8\nDéveloppé militaire 4x12 à 10kg'}
        className="w-full bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none font-mono mb-2" />
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => { setNotesOpen(false); setNotesText(''); setNotesTargetId(null); }} className="bg-secondary rounded-xl py-2.5 text-sm font-medium">Annuler</button>
        <button onClick={handleParseNotes} className="bg-primary text-primary-foreground rounded-xl py-2.5 text-sm font-medium">Remplir la séance</button>
      </div>
    </div>
  ) : (
    <button onClick={() => { setNotesTargetId(type.id); setNotesOpen(true); }} className="w-full flex items-center justify-center gap-1.5 bg-primary/10 text-primary rounded-lg py-2 text-xs font-medium mb-2">
      <FileText size={12} /> Remplir depuis mes notes
    </button>
  ));

  const activateProgram = (program: Program, types: WorkoutType[]) => {
    setPrograms(prev => [...prev.map(p => (p.id === activeProgramId ? { ...p, endedAt: program.startedAt } : p)), program]);
    setWorkoutTypes(prev => [...types, ...prev.map(t => (t.programId === activeProgramId ? { ...t, hidden: true } : t))]);
    setActiveProgramId(program.id);
    setView(null);
    toast({ title: 'Nouveau programme prêt', description: 'Touche « Enregistrer les réglages » pour le garder.' });
  };

  return (
    <>
    <SwipeBackScreen
      className="fixed inset-0 z-40 bg-background overflow-y-auto px-4 pt-screen pb-24 animate-slide-up"
      onClose={onClose}
      canClose={() => !isDirty}
      onBlocked={() => setShowUnsavedConfirm(true)}
    >
      <div className="flex items-center gap-3 mb-6">
        <button onClick={attemptClose} className="text-muted-foreground touch-target p-1" aria-label="Fermer les réglages">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-xl font-bold text-foreground">Réglages</h1>
      </div>

      <div className="flex gap-1 bg-secondary rounded-2xl p-1 mb-6" role="tablist" aria-label="Sections des réglages">
        {([['program', 'Mon programme'], ['advanced', 'Paramètres avancés']] as const).map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`flex-1 touch-target rounded-xl text-sm font-bold transition-colors ${
              tab === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div hidden={tab !== 'advanced'}>
      {([
        ['Moi', [
          ['profile', 'Profil', [gender === 'F' ? 'Femme' : gender === 'H' ? 'Homme' : '', lastBodyWeightLog ? `${lastBodyWeightLog.weight} kg` : ''].filter(Boolean).join(' · ')],
          ['goals', 'Objectifs', `${weeklyGoal} muscu · ${cardioWeeklyGoal} cardio`],
          ['mode', 'Mode d’utilisation', simple ? 'Simple' : 'Complet'],
          ['rpe', 'Effort (RPE)', RPE_LEVELS.find(l => l.value === shownRpe)!.label],
        ]],
        ...(simple ? [] : [['Entraînement', [
          ['force', 'Exercices en Force', String(forceExercises.length)],
          ['deload', 'Semaine de deload', activeDeload ? 'Actif' : recCriteria.anyTrue ? 'Conseillée' : 'Pas besoin'],
        ]]]),
        ['Application', [
          ['backup', 'Sauvegarde et mise à jour', ''],
          ...(showInstallHelp ? [['install', 'Comment installer l’app', '']] : []),
        ]],
      ] as [string, [string, string, string][]][]).map(([title, rows]) => (
        <div key={title} className="mb-5">
          <h3 className="text-sm font-bold text-foreground mb-2">{title}</h3>
          <div className="glass-card divide-y divide-border">
            {rows.map(([key, label, value]) => (
              <button
                key={key}
                onClick={() => {
                  if (key === 'force') return setForceExercisesModalOpen(true);
                  if (key === 'install') return setInstallOpen(true);
                  if (key === 'deload') setDeloadOpen(true);
                  if (key === 'backup') setBackupOpen(true);
                  setSection(key);
                }}
                className="w-full min-h-[52px] px-4 py-2 flex items-center gap-3 text-left text-sm"
              >
                <span className="flex-1">{label}</span>
                <span className="text-xs text-muted-foreground text-right">{value}</span>
                <span className="text-muted-foreground">›</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      </div>

      <div hidden={tab !== 'program'}>

      {programs.length > 0 && (
        <ProgramCard
          program={programs.find(p => p.id === activeProgramId) ?? programs[0]}
          data={data}
          onNew={() => setView('new')}
          onReview={() => setView('review')}
        />
      )}

      <h3 className="text-sm font-bold text-foreground mt-5 mb-2">Mes séances</h3>
      <SessionList
        types={workoutTypes}
        onChange={setWorkoutTypes}
        simple={simple}
        programs={programs}
        activeProgramId={activeProgramId}
        openIds={workoutTypes.filter(t => !initialTypeIds.current.has(t.id)).map(t => t.id)}
        renderEmpty={renderEmptySession}
      />
      <div className="grid grid-cols-2 gap-2 my-3">
        <button onClick={addWorkoutType} className="touch-target rounded-xl bg-secondary text-sm font-bold">+ Séance</button>
        <button onClick={() => { setNotesTargetId(null); setNotesOpen(o => !o); }} className="touch-target rounded-xl bg-secondary text-sm font-bold">Depuis des notes</button>
      </div>
      {programs.length > 0 && (
        <button onClick={() => setView('old')} className="w-full glass-card px-4 min-h-[52px] mb-4 flex items-center justify-between text-sm">
          <span>Anciens programmes</span>
          <span className="text-muted-foreground">{programs.length - 1} ›</span>
        </button>
      )}

      <div>
        {notesOpen && !notesTargetId && (
          <div className="mt-3">
            <pre className="text-[10px] text-muted-foreground whitespace-pre-wrap bg-secondary rounded-lg p-2.5 mb-2">
              {NOTES_SYNTAX_HELP}
            </pre>
            <textarea
              value={notesText}
              onChange={e => setNotesText(e.target.value)}
              placeholder={'Push\nDéveloppé couché : 3x8\nDéveloppé militaire 4x12 à 10kg'}
              rows={6}
              className="w-full bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none font-mono mb-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => { setNotesOpen(false); setNotesText(''); }}
                className="bg-secondary text-secondary-foreground rounded-xl py-2.5 text-sm font-medium active:scale-95 transition-transform"
              >
                Annuler
              </button>
              <button
                onClick={handleParseNotes}
                className="bg-primary text-primary-foreground rounded-xl py-2.5 text-sm font-medium active:scale-95 transition-transform"
              >
                Créer la séance
              </button>
            </div>
          </div>
        )}
      </div>

      </div>

      <Sheet open={section !== null} onOpenChange={o => !o && setSection(null)}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-3xl pt-10" aria-describedby={undefined}>
          <SheetTitle className="sr-only">Réglage</SheetTitle>
          {section === 'mode' && (<>
      {/* Mode d'utilisation : Simple masque RPE, ressenti, méthodes, test 1RM, deload et records
          de force. Rien n'est supprimé : repasser en Complet les fait réapparaître. */}
      <div className="glass-card p-4 mb-6">
        <h3 className="text-sm font-bold text-foreground mb-1">Mode d'utilisation</h3>
        <p className="text-xs text-muted-foreground mb-3">
          {simple
            ? 'Simple : séries, chrono, historique et stats. Les options avancées sont masquées (tes données sont conservées).'
            : 'Complet : toutes les options (RPE, ressenti, méthodes, test 1RM, deload, records de force).'}
        </p>
        <div className="flex gap-2" role="radiogroup" aria-label="Mode d'utilisation">
          {([['simple', 'Simple'], ['complete', 'Complet']] as const).map(([value, label]) => (
            <button
              key={value}
              role="radio"
              aria-checked={experienceMode === value}
              onClick={() => chooseMode(value)}
              className={`flex-1 touch-target rounded-lg text-sm font-medium transition-all ${
                experienceMode === value ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

          </>)}
          {section === 'profile' && (<>
      {/* Sexe : utilisé uniquement pour la comparaison "Record de France" / niveau-percentile
          dans l'historique d'exercice (src/lib/strengthStandards.ts). Purement local,
          jamais envoyé nulle part. */}
      <div className="glass-card p-4 mb-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <User size={16} className="text-primary" />
            <h3 className="text-sm font-bold text-foreground">Profil</h3>
          </div>
          <div className="flex items-center gap-1.5">
            {(['F', 'H'] as const).map(g => (
              <button
                key={g}
                onClick={() => setGender(gender === g ? undefined : g)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  gender === g ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'
                }`}
                aria-pressed={gender === g}
              >
                {g === 'F' ? 'Femme' : 'Homme'}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 mb-2">
          <Scale size={14} className="text-primary" />
          <span className="text-xs font-medium text-foreground">Bodyweight</span>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="text"
            inputMode="decimal"
            value={bodyWeight}
            onChange={e => setBodyWeight(sanitizeDecimalInput(e.target.value))}
            className="flex-1 bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none font-mono text-center"
            placeholder={lastBodyWeightLog ? String(lastBodyWeightLog.weight) : 'ex. 75'}
            aria-label="Bodyweight (kg)"
          />
          <span className="text-sm text-muted-foreground w-8">kg</span>
        </div>
        {lastBodyWeightLog && (
          <p className="text-[10px] text-muted-foreground mt-2">
            Dernier : {lastBodyWeightLog.weight} kg — {formatDaysSince(lastBodyWeightLog.date)}
          </p>
        )}
      </div>

          </>)}
          {section === 'goals' && (<>
      {/* Objectifs — muscu + cardio empilés dans une seule carte plutôt que deux cartes
          quasi identiques l'une sous l'autre. */}
      <div className="glass-card p-4 mb-6">
        <div className="flex items-center gap-2 mb-3">
          <Target size={16} className="text-primary" />
          <h3 className="text-sm font-bold text-foreground">Objectifs</h3>
        </div>
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-foreground">Séances hebdo</span>
            <span className="text-sm font-bold text-primary">{weeklyGoal} séances</span>
          </div>
          <input
            type="range"
            aria-label="Objectif hebdomadaire de séances"
            min={1}
            max={7}
            value={weeklyGoal}
            onChange={e => setWeeklyGoal(parseInt(e.target.value))}
            className="w-full accent-primary h-2"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-foreground">Cardio hebdo</span>
            <span className="text-sm font-bold text-accent-blue">{cardioWeeklyGoal} activité{cardioWeeklyGoal > 1 ? 's' : ''}</span>
          </div>
          <input
            type="range"
            aria-label="Objectif hebdomadaire d'activités cardio"
            min={0}
            max={7}
            value={cardioWeeklyGoal}
            onChange={e => setCardioWeeklyGoal(parseInt(e.target.value))}
            className="w-full accent-accent-blue h-2"
          />
        </div>
      </div>

          </>)}
          {section === 'rpe' && (<>
      <div className="glass-card p-4 mb-6">
        <h3 className="text-sm font-bold text-foreground mb-1">Noter l’effort (RPE)</h3>
        <p className="text-xs text-muted-foreground mb-3">Préréglé selon ton mode {simple ? 'Simple' : 'Complet'}.</p>
        <div className="space-y-2" role="radiogroup" aria-label="Noter l’effort (RPE)">
          {RPE_LEVELS.map((level, i) => (
            <button
              key={level.value}
              role="radio"
              aria-checked={shownRpe === level.value}
              onClick={() => setRpeLevel(level.value)}
              className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 min-h-[52px] text-left border transition-colors ${
                shownRpe === level.value ? 'bg-accent-blue/15 border-accent-blue' : 'bg-secondary border-transparent'
              }`}
            >
              <span className="flex items-end gap-0.5 h-5 shrink-0" aria-hidden="true">
                {[8, 12, 16, 20].map((height, bar) => (
                  <span key={height} style={{ height }} className={`w-1 rounded-sm ${i > 0 && bar <= i ? 'bg-accent-blue' : 'bg-muted-foreground/30'}`} />
                ))}
              </span>
              <span>
                <span className="block text-sm font-medium text-foreground">{level.label}</span>
                <span className="block text-xs text-muted-foreground">{level.detail}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
          </>)}
          {section === 'deload' && (<>

      {/* Deload manuel — voir src/lib/deload.ts pour la logique (indépendant de la
          recommandation automatique de WorkoutTab). Repliable, mais ouvert par défaut dès
          qu'il y a une action à prendre (deload actif ou recommandé) — jamais caché
          derrière un clic quand ça compte ; le badge "Actif" reste visible même repliée. */}
      {!simple && (
        <div className="glass-card mb-6 overflow-hidden">
          <button
            onClick={() => setDeloadOpen(o => !o)}
            className="w-full flex items-center justify-between p-4"
            aria-expanded={deloadOpen}
          >
            <div className="flex items-center gap-2">
              <TrendingDown size={16} className="text-warning" />
              <h3 className="text-sm font-bold text-foreground">Semaine de deload</h3>
              {activeDeload && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-warning/15 text-warning">Actif</span>
              )}
            </div>
            <ChevronDown size={16} className={`text-muted-foreground transition-transform ${deloadOpen ? 'rotate-180' : ''}`} />
          </button>
          {deloadOpen && (
            <div className="px-4 pb-4">
              {activeDeload ? (
                <>
                  <p className="text-[11px] text-muted-foreground mb-3">
                    Deload actif ({DELOAD_TYPE_LABELS[activeDeload.type]} · {DELOAD_INTENSITY_LABELS[activeDeload.intensity]})
                    {activeDeload.expiresAt && ` jusqu'au ${new Date(activeDeload.expiresAt + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`}.
                  </p>
                  <button
                    onClick={() => onUpdateData({ deload: buildDeloadDeactivatePatch(data) })}
                    className="w-full flex items-center justify-center gap-1.5 bg-secondary text-foreground rounded-xl py-2.5 text-sm font-medium active:scale-95 transition-transform"
                  >
                    Désactiver le deload
                  </button>
                </>
              ) : (
                <>
                  {recCriteria.anyTrue ? (
                    <div className="bg-warning/10 border border-warning/30 rounded-xl p-3 mb-3">
                      <p className="text-sm font-semibold text-warning mb-2">
                        💪 Semaine de récupération recommandée
                      </p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-1.5">Pourquoi ?</p>
                      <ul className="space-y-1 mb-3">
                        {recCriteria.reasons.map((reason, i) => (
                          <li key={i} className="text-xs text-foreground/90 flex items-start gap-1.5">
                            <Check size={12} className="text-warning shrink-0 mt-0.5" /> {reason}
                          </li>
                        ))}
                      </ul>
                      <div className="flex gap-2">
                        <button
                          onClick={() => onUpdateData({ deload: buildDeloadDismissPatch(data) })}
                          className="flex-1 bg-secondary text-secondary-foreground font-medium py-2 rounded-lg text-xs touch-target"
                          title="On te reproposera un deload la semaine prochaine"
                        >
                          Plus tard
                        </button>
                        <button
                          onClick={() => {
                            setManualDeloadSource('recommendation');
                            setManualDeloadType('both');
                            setManualDeloadIntensity('medium');
                            setManualDeloadOpen(true);
                          }}
                          className="flex-1 btn-neon font-medium py-2 rounded-lg text-xs touch-target"
                        >
                          Accepter
                        </button>
                      </div>
                    </div>
                  ) : (
                    // Inverse of the warning above — same criteria, reassuring framing, so
                    // Réglages isn't silent about deload status when everything's actually fine.
                    <div className="bg-success/10 border border-success/25 rounded-xl p-3 mb-3">
                      <p className="text-sm font-semibold text-success mb-2">
                        ✅ Pas besoin de deload pour l'instant
                      </p>
                      <ul className="space-y-1">
                        {recCriteria.timeWeeks > 0 && (
                          <li className="text-xs text-foreground/90 flex items-start gap-1.5">
                            <Check size={12} className="text-success shrink-0 mt-0.5" />
                            {recCriteria.timeWeeks} semaine{recCriteria.timeWeeks > 1 ? 's' : ''}
                            {data.deload?.lastDeloadCompletedAt ? ' depuis ton dernier deload' : ' d\'entraînement'}
                          </li>
                        )}
                        {recCriteria.ratedCount > 0 && (
                          <li className="text-xs text-foreground/90 flex items-start gap-1.5">
                            <Check size={12} className="text-success shrink-0 mt-0.5" />
                            Forme : {recCriteria.weakCount === 0 ? 'aucune séance faible'
                              : `${recCriteria.weakCount} séance${recCriteria.weakCount > 1 ? 's faibles' : ' faible'}`} sur les 5 dernières
                          </li>
                        )}
                        {recCriteria.progressionPctChange !== null && recCriteria.progressionPctChange > 0 && (
                          <li className="text-xs text-foreground/90 flex items-start gap-1.5">
                            <TrendingUp size={12} className="text-success shrink-0 mt-0.5" />
                            Progression en hausse : +{recCriteria.progressionPctChange.toFixed(1).replace('.', ',')}% de tonnage sur 2 semaines
                          </li>
                        )}
                      </ul>
                    </div>
                  )}
                  <p className="text-[11px] text-muted-foreground mb-3">
                    {recCriteria.anyTrue
                      ? 'Ou choisis une durée précise, sans attendre que ce soit fait automatiquement pour chaque séance.'
                      : 'Active une semaine de récupération manuellement, sans attendre la recommandation automatique. Toutes les séances faites pendant la période choisie seront en deload.'}
                  </p>
                  <button
                    onClick={() => { setManualDeloadSource('manual'); setManualDeloadType('both'); setManualDeloadIntensity('medium'); setManualDeloadDays(7); setManualDeloadOpen(true); }}
                    className="w-full flex items-center justify-center gap-1.5 bg-warning/15 text-warning rounded-xl py-2.5 text-sm font-medium active:scale-95 transition-transform"
                  >
                    <TrendingDown size={14} /> Activer un deload
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

          </>)}
          {section === 'backup' && (<>
      {/* Backup / Restore — repliée par défaut, ses trois actions n'étant consultées
          qu'occasionnellement (contrairement au deload, rien ici ne réclame d'attention
          immédiate au chargement). */}
      <div className="glass-card mb-6 overflow-hidden">
        <button
          onClick={() => setBackupOpen(o => !o)}
          className="w-full flex items-center justify-between p-4"
          aria-expanded={backupOpen}
        >
          <div className="flex items-center gap-2">
            <Database size={16} className="text-primary" />
            <h3 className="text-sm font-bold text-foreground">Sauvegarde et mise à jour</h3>
          </div>
          <ChevronDown size={16} className={`text-muted-foreground transition-transform ${backupOpen ? 'rotate-180' : ''}`} />
        </button>
        {backupOpen && (
          <div className="px-4 pb-4">
            {!onAccount && (<>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground/70 font-semibold mb-1.5">Export / import</p>
            <p className="text-[11px] text-muted-foreground mb-3">
              Vos données sont stockées uniquement sur cet appareil. Exportez un fichier pour ne rien perdre.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleExport}
                className="flex items-center justify-center gap-1.5 bg-secondary text-foreground rounded-xl py-2.5 text-sm font-medium active:scale-95 transition-transform"
              >
                <Download size={14} /> Exporter
              </button>
              <button
                onClick={handleImportClick}
                className="flex items-center justify-center gap-1.5 bg-secondary text-foreground rounded-xl py-2.5 text-sm font-medium active:scale-95 transition-transform"
              >
                <Upload size={14} /> Importer
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
            <p className="text-[10px] text-muted-foreground mt-2">
              {(data.sessions?.length || 0)} séances enregistrées sur cet appareil.
            </p>

            <div className="h-px bg-border my-3" />
            </>)}

            {/* Avec un compte, le compte fait foi : la copie de secours reste enregistrée mais n’est plus proposée. */}
            {!onAccount && (<>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground/70 font-semibold mb-1.5">Copie de secours automatique</p>
            <p className="text-[11px] text-muted-foreground mb-3">
              {autoBackup
                ? `Copie du ${new Date(autoBackup.savedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} · ${autoBackup.data.sessions?.length || 0} séances. Gardée automatiquement en plus de tes exports, pour annuler un pépin sans fichier à portée de main.`
                : "Pas encore de copie — elle apparaît dès le prochain enregistrement."}
            </p>
            <button
              onClick={handleRestoreAutoBackup}
              disabled={!autoBackup}
              className="w-full flex items-center justify-center gap-1.5 bg-secondary text-foreground rounded-xl py-2.5 text-sm font-medium active:scale-95 transition-transform disabled:opacity-40 disabled:pointer-events-none"
            >
              <Undo2 size={14} /> Restaurer la copie de secours
            </button>

            <div className="h-px bg-border my-3" />
            </>)}

            <p className="text-[10px] uppercase tracking-wider text-muted-foreground/70 font-semibold mb-1.5">Mise à jour</p>
            <button
              onClick={handleForceUpdate}
              className="w-full flex items-center justify-center gap-1.5 bg-secondary text-foreground rounded-xl py-2.5 text-sm font-medium active:scale-95 transition-transform"
            >
              <RefreshCw size={14} /> Forcer la mise à jour
            </button>
            <p className="text-[10px] text-muted-foreground mt-2">
              Si l'app semble bloquée sur une ancienne version. Ne touche pas aux séances enregistrées.
            </p>

            {!onAccount && (<>
            <div className="h-px bg-border my-3" />

            <p className="text-[10px] uppercase tracking-wider text-destructive/70 font-semibold mb-1.5">Réinitialiser</p>
            <button
              onClick={handleReset}
              className="w-full flex items-center justify-center gap-1.5 bg-destructive/10 text-destructive rounded-xl py-2.5 text-sm font-medium active:scale-95 transition-transform"
            >
              <AlertTriangle size={14} /> Réinitialiser l'app
            </button>
            <p className="text-[10px] text-muted-foreground mt-2">
              Supprime toutes les données locales et relance l'initialisation. Pense à exporter une sauvegarde avant.
            </p>
            </>)}
          </div>
        )}
      </div>


          </>)}
        </SheetContent>
      </Sheet>
      {showInstallHelp && <InstallDialog open={installOpen} onOpenChange={setInstallOpen} />}

      {isDirty && (
        <div className="sticky bottom-0 pt-2 pb-2 bg-background">
          <button onClick={save} className="w-full btn-neon font-semibold py-4 rounded-2xl touch-target text-lg">
            Enregistrer les réglages
          </button>
        </div>
      )}

    </SwipeBackScreen>

    {view === 'old' && (
      <OldPrograms data={data} programs={programs} types={workoutTypes} activeProgramId={activeProgramId}
        onResume={switchActiveProgram} onRename={renameProgram} onDelete={deleteProgram} onBack={() => setView(null)} />
    )}
    {(view === 'new' || view === 'review') && (
      <NewProgram data={data} program={programs.find(p => p.id === activeProgramId) ?? programs[0]} types={workoutTypes} simple={simple}
        startAtReview={view === 'review'} onActivate={activateProgram} onBack={() => setView(null)} />
    )}

    {/* Exercices en Force popup — presence in forceExercises IS the checked state (see the
        state declaration above); "Autre" opens namePrompt on top of this modal (both fixed,
        namePrompt renders later in the DOM so it stacks above at the same z-index), each
        entry it adds becomes its own checkbox here, no limit on how many. */}
    {forceExercisesModalOpen && (
      <div
        className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in"
        onClick={() => setForceExercisesModalOpen(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="force-exercises-title"
          className="glass-card p-6 max-w-sm w-full max-h-[80vh] overflow-y-auto"
          onClick={e => e.stopPropagation()}
        >
          <h3 id="force-exercises-title" className="text-lg font-bold text-foreground mb-1">Exercices en Force</h3>
          <p className="text-[11px] text-muted-foreground mb-4">
            Coche les exercices à suivre en Force : ils apparaîtront dans Stats avec leur 1RM estimé, et tu pourras y noter tes vrais 1RM testés.
          </p>
          <div className="space-y-2 mb-4">
            {FORCE_ELIGIBLE_MOVEMENTS.map(movement => (
              <label key={movement} className="flex items-center gap-2.5 touch-target">
                <input
                  type="checkbox"
                  checked={forceExercises.includes(movement)}
                  onChange={e => setForceExercises(prev => e.target.checked ? [...prev, movement] : prev.filter(m => m !== movement))}
                  className="w-4 h-4 accent-warning shrink-0"
                />
                <span className="text-sm text-foreground">{movement}</span>
              </label>
            ))}
            {forceExercises.filter(m => !FORCE_ELIGIBLE_MOVEMENTS.some(fm => fm === m)).map(custom => (
              <label key={custom} className="flex items-center gap-2.5 touch-target">
                <input
                  type="checkbox"
                  checked
                  onChange={() => setForceExercises(prev => prev.filter(m => m !== custom))}
                  className="w-4 h-4 accent-warning shrink-0"
                />
                <span className="text-sm text-foreground">{custom}</span>
              </label>
            ))}
          </div>
          <button
            onClick={() => {
              setNamePromptValue('');
              setNamePrompt({
                title: 'Nom de l’exercice à suivre en Force',
                placeholder: 'ex. Presse à cuisses',
                onSubmit: name => setForceExercises(prev => prev.includes(name) ? prev : [...prev, name]),
              });
            }}
            className="flex items-center gap-1.5 text-xs font-medium text-warning underline touch-target px-1 py-1 mb-4"
          >
            <Plus size={12} /> Autre
          </button>
          <button
            onClick={() => setForceExercisesModalOpen(false)}
            className="w-full btn-neon font-medium py-2.5 rounded-xl text-sm touch-target"
          >
            Fermer
          </button>
        </div>
      </div>
    )}

    {/* Rendered outside the animated wrapper above — same reason RestTimer moved out in
        WorkoutTab: an animated `transform` ancestor makes iOS Safari treat `fixed`
        descendants as if they were `absolute` to that ancestor instead of the viewport. */}
    {namePrompt && (
      <div
        className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in"
        onClick={() => setNamePrompt(null)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="name-prompt-title"
          className="glass-card p-6 max-w-sm w-full"
          onClick={e => e.stopPropagation()}
        >
          <h3 id="name-prompt-title" className="text-lg font-bold text-foreground mb-3">{namePrompt.title}</h3>
          <input
            autoFocus
            value={namePromptValue}
            onChange={e => setNamePromptValue(e.target.value)}
            className="w-full bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none mb-4"
            placeholder={namePrompt.placeholder ?? 'Nom du programme'}
          />
          <div className="flex gap-3">
            <button
              onClick={() => setNamePrompt(null)}
              className="flex-1 bg-secondary text-secondary-foreground font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Annuler
            </button>
            <button
              onClick={() => {
                const trimmed = namePromptValue.trim();
                if (!trimmed) return;
                namePrompt.onSubmit(trimmed);
                setNamePrompt(null);
              }}
              className="flex-1 btn-neon font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Valider
            </button>
          </div>
        </div>
      </div>
    )}

    {confirmDialog && (
      <div
        className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in"
        onClick={() => setConfirmDialog(null)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          className="glass-card p-6 max-w-sm w-full"
          onClick={e => e.stopPropagation()}
        >
          <h3 id="confirm-dialog-title" className="text-lg font-bold text-foreground mb-2">{confirmDialog.title}</h3>
          <p className="text-sm text-muted-foreground mb-6 whitespace-pre-line">{confirmDialog.message}</p>
          <div className="flex gap-3">
            <button
              onClick={() => setConfirmDialog(null)}
              className="flex-1 bg-secondary text-secondary-foreground font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Annuler
            </button>
            <button
              onClick={() => { confirmDialog.onConfirm(); setConfirmDialog(null); }}
              className={`flex-1 font-medium py-2.5 rounded-xl text-sm touch-target ${confirmDialog.danger ? 'bg-destructive text-destructive-foreground' : 'btn-neon'}`}
            >
              {confirmDialog.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    )}

    {showUnsavedConfirm && (
      <div
        className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in"
        onClick={() => setShowUnsavedConfirm(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-changes-title"
          className="glass-card p-6 max-w-sm w-full relative"
          onClick={e => e.stopPropagation()}
        >
          <button
            onClick={() => setShowUnsavedConfirm(false)}
            className="absolute top-3 right-3 text-muted-foreground touch-target p-1"
            aria-label="Annuler et rester dans les réglages"
          >
            <X size={18} />
          </button>
          <h3 id="unsaved-changes-title" className="text-lg font-bold text-foreground mb-2 pr-8">
            Quitter sans enregistrer ?
          </h3>
          <p className="text-sm text-muted-foreground mb-6">
            Des changements n'ont pas été enregistrés.
          </p>
          <div className="flex flex-col gap-2">
            <button
              onClick={() => { setShowUnsavedConfirm(false); save(); }}
              className="btn-neon font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Enregistrer et quitter
            </button>
            <button
              onClick={() => { setShowUnsavedConfirm(false); onClose(); }}
              className="bg-secondary text-secondary-foreground font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Ne pas enregistrer
            </button>
          </div>
        </div>
      </div>
    )}

    {manualDeloadOpen && (
      <div
        className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in"
        onClick={() => setManualDeloadOpen(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-deload-title"
          className="glass-card p-6 max-w-sm w-full"
          onClick={e => e.stopPropagation()}
        >
          <h3 id="manual-deload-title" className="text-lg font-bold text-foreground mb-4">
            {manualDeloadSource === 'recommendation' ? 'Semaine de récupération' : 'Activer un deload'}
          </h3>

          {manualDeloadSource === 'manual' && (
            <>
              <p className="text-xs text-muted-foreground mb-2">Nombre de jours</p>
              <div className="flex items-center gap-3 mb-4">
                <button
                  onClick={() => setManualDeloadDays(d => Math.max(1, d - 1))}
                  className="w-11 h-11 shrink-0 bg-secondary text-foreground rounded-xl text-lg font-bold touch-target active:scale-95 transition-transform"
                  aria-label="Diminuer le nombre de jours"
                >
                  −
                </button>
                <span className="flex-1 text-center text-2xl font-bold text-foreground">{manualDeloadDays}</span>
                <button
                  onClick={() => setManualDeloadDays(d => Math.min(30, d + 1))}
                  className="w-11 h-11 shrink-0 bg-secondary text-foreground rounded-xl text-lg font-bold touch-target active:scale-95 transition-transform"
                  aria-label="Augmenter le nombre de jours"
                >
                  +
                </button>
              </div>
            </>
          )}

          <p className="text-xs text-muted-foreground mb-2">Type de deload</p>
          <div className="space-y-2 mb-4">
            {([
              { value: 'charges', label: 'Diminuer les charges' },
              { value: 'volume', label: 'Diminuer le volume' },
              { value: 'both', label: 'Les deux (recommandé)' },
            ] as { value: DeloadType; label: string }[]).map(opt => (
              <button
                key={opt.value}
                onClick={() => setManualDeloadType(opt.value)}
                className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-left transition-colors touch-target ${
                  manualDeloadType === opt.value ? 'bg-warning/15 text-warning border border-warning/40' : 'bg-secondary text-foreground border border-transparent'
                }`}
                aria-pressed={manualDeloadType === opt.value}
              >
                <span className={`w-4 h-4 rounded-full border-2 shrink-0 ${manualDeloadType === opt.value ? 'border-warning bg-warning' : 'border-muted-foreground'}`} />
                {opt.label}
              </button>
            ))}
          </div>

          <p className="text-xs text-muted-foreground mb-2">Intensité</p>
          <div className="space-y-2 mb-6">
            {([
              { value: 'light', label: 'Léger' },
              { value: 'medium', label: 'Moyen (recommandé)' },
            ] as { value: DeloadIntensity; label: string }[]).map(opt => (
              <button
                key={opt.value}
                onClick={() => setManualDeloadIntensity(opt.value)}
                className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-left transition-colors touch-target ${
                  manualDeloadIntensity === opt.value ? 'bg-warning/15 text-warning border border-warning/40' : 'bg-secondary text-foreground border border-transparent'
                }`}
                aria-pressed={manualDeloadIntensity === opt.value}
              >
                <span className={`w-4 h-4 rounded-full border-2 shrink-0 ${manualDeloadIntensity === opt.value ? 'border-warning bg-warning' : 'border-muted-foreground'}`} />
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => setManualDeloadOpen(false)}
              className="flex-1 bg-secondary text-secondary-foreground font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Annuler
            </button>
            <button
              onClick={() => {
                onUpdateData(
                  manualDeloadSource === 'recommendation'
                    ? buildDeloadAcceptPatch(data, manualDeloadType, manualDeloadIntensity)
                    : buildManualDeloadPatch(data, manualDeloadType, manualDeloadIntensity, manualDeloadDays)
                );
                setManualDeloadOpen(false);
              }}
              className="flex-1 btn-neon font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Confirmer
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};

export default SettingsPanel;
