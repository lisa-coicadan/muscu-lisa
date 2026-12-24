import { todayIso } from './today';
import { AppData, DEFAULT_APP_DATA, Exercise } from './types';
import { keepMuscleChoices } from './muscleChoices';

const STORAGE_KEY = 'fitness-tracker-data';
const BACKUP_KEY = 'fitness-tracker-data-backup';

export interface DataBackup {
  savedAt: string;
  data: AppData;
}

// Migrates the legacy global 5/3/1 config (AppData.fiveThreeOne + squatSessionId) into a
// real per-exercise `method` on the matching workout type, preserving the user's actual
// TM/cycle/week progress. Idempotent — safe to run on every load.
function migrateLegacyFiveThreeOne(data: AppData): AppData {
  if (!data.squatSessionId || !data.fiveThreeOne) return data;

  const { fiveThreeOne, squatSessionId, ...rest } = data;
  const cleaned = rest as AppData;

  const typeIndex = cleaned.workoutTypes.findIndex(t => t.id === squatSessionId);
  if (typeIndex === -1) return cleaned;

  const alreadyMigrated = cleaned.workoutTypes[typeIndex].exercises.some(e => e.method?.type === '531');
  if (alreadyMigrated) return cleaned;

  const migratedExercise: Exercise = {
    id: '531-squat',
    name: '5/3/1 Squat',
    sets: 3,
    reps: 1,
    method: {
      type: '531',
      trainingMax: fiveThreeOne.trainingMax,
      currentCycle: fiveThreeOne.currentCycle,
      currentWeek: fiveThreeOne.currentWeek,
      increment: 2.5,
    },
  };

  const workoutTypes = cleaned.workoutTypes.map((t, i) =>
    i === typeIndex ? { ...t, exercises: [migratedExercise, ...t.exercises] } : t
  );

  return { ...cleaned, workoutTypes };
}

// If the loaded data doesn't have any program yet, create a default "Mon programme"
// that owns every existing workoutType, and mark it as active. Idempotent — a second
// pass with programs already present is a no-op beyond the orphan sweep below. Never
// touches sessions (history).
function migrateToPrograms(data: AppData): AppData {
  const hasPrograms = Array.isArray(data.programs) && data.programs.length > 0;
  if (hasPrograms) {
    // Ensure activeProgramId is valid; fallback to first program.
    const stillValid = data.activeProgramId && data.programs!.some(p => p.id === data.activeProgramId);
    const activeProgramId = stillValid ? data.activeProgramId! : data.programs![0].id;
    // Sweep any workoutType still missing a programId (bug, edge case, legacy data) onto
    // the active program — otherwise it would silently show up under every program instead
    // of belonging to exactly one (see WorkoutTab's `!t.programId` fallback in its filter).
    const workoutTypes = data.workoutTypes.map(t => t.programId ? t : { ...t, programId: activeProgramId });
    return { ...data, activeProgramId, workoutTypes };
  }
  if (!data.setupComplete && (!data.workoutTypes || data.workoutTypes.length === 0)) {
    // No prior program, no prior workouts — SetupWizard will create both.
    return { ...data, programs: [], activeProgramId: null };
  }
  const defaultProgram = { id: `p${Date.now()}`, name: 'Mon programme' };
  const workoutTypes = (data.workoutTypes || []).map(t => t.programId ? t : { ...t, programId: defaultProgram.id });
  return { ...data, programs: [defaultProgram], activeProgramId: defaultProgram.id, workoutTypes };
}

// Backfills a permanent snapshot of the program name onto each session, taken from the
// workout type it was logged under (workoutTypeId -> workoutType.programId -> program name).
// Best-effort for sessions logged before this field existed; every session logged from
// now on gets an accurate snapshot at creation time (see WorkoutTab.finishWorkout).
// Idempotent — never overwrites a session that already has a programName.
function migrateSessionProgramNames(data: AppData): AppData {
  if (!data.sessions.some(s => !s.programName)) return data;
  const programNameById = new Map((data.programs || []).map(p => [p.id, p.name]));
  const typeById = new Map(data.workoutTypes.map(t => [t.id, t]));
  const sessions = data.sessions.map(s => {
    if (s.programName) return s;
    const programId = typeById.get(s.workoutTypeId)?.programId;
    const programName = programId ? programNameById.get(programId) : undefined;
    return programId && programName ? { ...s, programId, programName } : s;
  });
  return { ...data, sessions };
}

// RPE moved from a 1-5 scale to 1-10 — doubles every already-logged value once so
// history keeps its relative meaning ("5/5 max effort" becomes "10/10 max effort").
// Guarded by rpeScaleV2 since a doubled value looks identical in shape to one already
// on /10 — without the flag, every load would double it again.
function migrateRpeScale(data: AppData): AppData {
  if (data.rpeScaleV2) return data;
  const sessions = data.sessions.map(s => s.difficulty ? { ...s, difficulty: s.difficulty * 2 } : s);
  const cardioSessions = (data.cardioSessions || []).map(s => s.difficulty ? { ...s, difficulty: s.difficulty * 2 } : s);
  return { ...data, sessions, cardioSessions, rpeScaleV2: true };
}

// Some entries were already doubled by hand before migrateRpeScale ran, ending up at
// 20 once it doubled them again. No legitimate /10 value can ever exceed 10, so any
// value above it is unambiguous evidence of this — halving it is safe on any device and
// a no-op everywhere else, without needing a date-based rule that could misfire on
// someone else's genuinely-already-/10 entries from the same period. Self-idempotent:
// once corrected, the value is <=10 and the condition no longer matches.
function fixRpeOverflow(data: AppData): AppData {
  const sessions = data.sessions.map(s => s.difficulty && s.difficulty > 10 ? { ...s, difficulty: Math.round(s.difficulty / 2) } : s);
  const cardioSessions = (data.cardioSessions || []).map(s => s.difficulty && s.difficulty > 10 ? { ...s, difficulty: Math.round(s.difficulty / 2) } : s);
  return { ...data, sessions, cardioSessions };
}

// A planned session is a same-day visibility marker only — once its date has passed, it's
// removed unconditionally (whether or not the session actually happened; if it did, the
// real SessionLog already covers it). Idempotent — a day with no expired entries is a no-op.
function pruneExpiredPlannedSessions(data: AppData): AppData {
  if (!data.plannedSessions?.length) return data;
  const today = todayIso();
  const plannedSessions = data.plannedSessions.filter(p => p.date >= today);
  if (plannedSessions.length === data.plannedSessions.length) return data;
  return { ...data, plannedSessions };
}

// One-time nudge to pick "exercices en Force" (Réglages, feeds the Stats "Records Force"
// section) — undefined means "never resolved yet". Not in DEFAULT_APP_DATA on purpose: a
// brand-new install (no prior localStorage at all, see the `!raw` branch below) has nothing
// to migrate and starts acknowledged; a pre-existing user's data goes through this function
// and gets `false` exactly once, which is what makes the nudge show on their next open.
// Idempotent — a value already resolved (true or false) is a no-op.
function migrateForceExerciseAcknowledgement(data: AppData): AppData {
  if (data.forceExerciseSelectionAcknowledged !== undefined) return data;
  return { ...data, forceExerciseSelectionAcknowledged: false };
}

// Complète puis convertit des données enregistrées, quelle que soit leur ancienneté. Partagé
// entre la lecture du stockage (loadData) et l'import depuis le premier écran (SetupWizard),
// qui les met à l'écran sans passer par un rechargement. Chaque étape est idempotente.
export function migrateData(stored: Partial<AppData>): AppData {
  const parsed: AppData = { ...DEFAULT_APP_DATA, ...stored };
  return pruneExpiredPlannedSessions(fixRpeOverflow(migrateRpeScale(migrateSessionProgramNames(migrateToPrograms(migrateForceExerciseAcknowledgement(migrateLegacyFiveThreeOne(parsed)))))));
}

// Point de départ sans rien à convertir (nouvelle installation, ou stockage illisible) : les
// conversions ponctuelles sont marquées comme faites. Sans rpeScaleV2, des RPE saisis sur 10
// avant la première réouverture seraient doublés au chargement suivant. Ce marqueur reste
// hors de DEFAULT_APP_DATA, sinon une ancienne sauvegarde ne serait plus convertie.
export function freshData(): AppData {
  return { ...DEFAULT_APP_DATA, forceExerciseSelectionAcknowledged: true, rpeScaleV2: true };
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshData();
    return migrateData(JSON.parse(raw));
  } catch {
    return freshData();
  }
}

// Guards against the one truly catastrophic failure mode: something upstream (a bad read,
// a botched merge) producing an AppData that's silently empty, which would then overwrite
// the real data on disk via the very next render's save. A deliberate full wipe (Réglages
// "Réinitialiser l'app", ou restauration d'une sauvegarde) passes by clearStoredData() first,
// so there's no "previous" left here to compare against and this never blocks them.
function looksLikeAccidentalWipe(previous: AppData, next: AppData): boolean {
  const hadRealData = (previous.sessions?.length || 0) > 0 || (previous.workoutTypes?.length || 0) > 0;
  const nowEmpty = (next.sessions?.length || 0) === 0 && (next.workoutTypes?.length || 0) === 0;
  return hadRealData && nowEmpty;
}

export function saveData(data: AppData): void {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const previous = JSON.parse(raw) as AppData;
      if (looksLikeAccidentalWipe(previous, data)) {
        console.error(
          '[storage] saveData refusée : les nouvelles données sont vides (séances et types de séance) ' +
          "alors que l'appareil en avait déjà — probable bug, écriture ignorée pour protéger l'historique existant."
        );
        return;
      }
      const backup: DataBackup = { savedAt: new Date().toISOString(), data: previous };
      localStorage.setItem(BACKUP_KEY, JSON.stringify(backup));
    } catch {
      // Ancienne valeur illisible (JSON corrompu) — rien de fiable à comparer ni à sauvegarder,
      // on laisse passer l'écriture des nouvelles données.
    }
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// Efface les données actuelles sans passer par la sauvegarde automatique ci-dessus —
// nécessaire avant une remise à zéro ou une restauration volontaires, pour que saveData()
// n'ait pas de "previous" non-vide à comparer et ne bloque pas une vraie intention de
// l'utilisatrice. Ne touche pas à BACKUP_KEY : la dernière sauvegarde automatique reste
// disponible pour annuler une remise à zéro faite par erreur.
export function clearStoredData(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function readBackup(): DataBackup | null {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DataBackup;
  } catch {
    return null;
  }
}

export function restoreFromBackup(): AppData | null {
  const backup = readBackup();
  if (!backup) return null;
  const restored = keepMuscleChoices(backup.data, loadData());
  localStorage.setItem(STORAGE_KEY, JSON.stringify(restored));
  return restored;
}

export function updateData(updater: (data: AppData) => AppData): AppData {
  const data = loadData();
  const updated = updater(data);
  saveData(updated);
  return updated;
}
