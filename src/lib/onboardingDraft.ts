import type { Gender } from './types';
import type { DraftSession } from './onboardingProgram';
import type { ExperienceMode } from './experienceMode';

// Brouillon du premier démarrage. Rien n'est écrit dans les données de l'app avant « Démarrer », mais iOS peut
// recharger la page pendant que la personne lit son code dans sa messagerie : sans brouillon, elle retrouve
// l'accueil et doit tout refaire. Ce brouillon vit sous sa propre clé, jamais dans AppData, et disparaît à « Démarrer ».

export const ONBOARDING_DRAFT_KEY = 'muscu-onboarding-draft';
/** Au-delà, un brouillon est considéré comme abandonné : on repart de l'accueil. */
export const ONBOARDING_DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Étapes qu'on retrouve telles quelles. L'accueil, la démo, la connexion et le choix sauvegarde/notes ne valent pas la peine. */
export const RESTORABLE_STEPS = ['notes', 'verif', 'compte', 'profil', 'mode', 'force', 'tm', 'pret'] as const;
export type RestorableStep = (typeof RESTORABLE_STEPS)[number];

export interface OnboardingDraft {
  v: 1;
  savedAt: number;
  step: RestorableStep;
  notesText: string;
  drafts: DraftSession[];
  /** Même identifiant de programme qu'à l'envoi au compte : sinon le compte en garderait un autre. */
  programId: string;
  mode: ExperienceMode;
  firstName: string;
  gender?: Gender;
  weight: string;
  weeklyGoal: number;
  cardioGoal: number;
  forcePick: string[] | null;
  tmIndex: number;
  tmTouched: string[];
}

const storage = (): Storage | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};

export function saveOnboardingDraft(draft: OnboardingDraft, store: Storage | null = storage()): void {
  if (!store) return;
  try { store.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify(draft)); } catch { /* stockage plein ou refusé : le parcours continue sans brouillon */ }
}

export function clearOnboardingDraft(store: Storage | null = storage()): void {
  try { store?.removeItem(ONBOARDING_DRAFT_KEY); } catch { /* rien à faire */ }
}

/** Le brouillon, s'il est lisible, récent et complet ; sinon null (et on le supprime s'il est abîmé ou périmé). */
export function loadOnboardingDraft(now = Date.now(), store: Storage | null = storage()): OnboardingDraft | null {
  if (!store) return null;
  let raw: string | null = null;
  try { raw = store.getItem(ONBOARDING_DRAFT_KEY); } catch { return null; }
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<OnboardingDraft>;
    const valid = d && d.v === 1 && typeof d.savedAt === 'number' && now - d.savedAt >= 0 && now - d.savedAt <= ONBOARDING_DRAFT_MAX_AGE_MS
      && RESTORABLE_STEPS.includes(d.step as RestorableStep) && typeof d.notesText === 'string' && Array.isArray(d.drafts)
      && (d.drafts.length > 0 || d.notesText!.trim() !== '') && typeof d.programId === 'string' && (d.mode === 'simple' || d.mode === 'complete');
    if (!valid) { clearOnboardingDraft(store); return null; }
    return {
      v: 1, savedAt: d.savedAt!, step: d.step as RestorableStep, notesText: d.notesText!, drafts: d.drafts!, programId: d.programId!, mode: d.mode!,
      firstName: typeof d.firstName === 'string' ? d.firstName : '',
      gender: d.gender === 'F' || d.gender === 'H' ? d.gender : undefined,
      weight: typeof d.weight === 'string' ? d.weight : '',
      weeklyGoal: typeof d.weeklyGoal === 'number' ? d.weeklyGoal : 4,
      cardioGoal: typeof d.cardioGoal === 'number' ? d.cardioGoal : 2,
      forcePick: Array.isArray(d.forcePick) ? d.forcePick : null,
      tmIndex: typeof d.tmIndex === 'number' ? d.tmIndex : 0,
      tmTouched: Array.isArray(d.tmTouched) ? d.tmTouched : [],
    };
  } catch {
    clearOnboardingDraft(store);
    return null;
  }
}
