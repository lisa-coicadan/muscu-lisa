import { describe, it, expect, beforeEach } from 'vitest';
import {
  ONBOARDING_DRAFT_KEY, ONBOARDING_DRAFT_MAX_AGE_MS, clearOnboardingDraft, loadOnboardingDraft, saveOnboardingDraft, type OnboardingDraft,
} from './onboardingDraft';

const NOW = 1_800_000_000_000;
const draft = (over: Partial<OnboardingDraft> = {}): OnboardingDraft => ({
  v: 1, savedAt: NOW, step: 'verif', notesText: 'Push\nSquat 3x8', drafts: [{ name: 'Push', exercises: [], rejected: [], cardio: [] }],
  programId: 'p1', mode: 'simple', firstName: 'Léa', gender: 'F', weight: '60', weeklyGoal: 4, cardioGoal: 2, forcePick: null, tmIndex: 0, tmTouched: [], ...over,
});

describe('brouillon du premier démarrage', () => {
  beforeEach(() => localStorage.clear());

  it('ce qu’on enregistre est relu à l’identique', () => {
    const d = draft({ step: 'profil', forcePick: ['Squat'], tmTouched: ['531-Squat'] });
    saveOnboardingDraft(d);
    expect(loadOnboardingDraft(NOW + 1000)).toEqual(d);
  });

  it('rien d’enregistré : null', () => {
    expect(loadOnboardingDraft(NOW)).toBeNull();
  });

  it('clearOnboardingDraft supprime la clé', () => {
    saveOnboardingDraft(draft());
    clearOnboardingDraft();
    expect(localStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  });

  it('au-delà de 7 jours, le brouillon est abandonné et supprimé', () => {
    saveOnboardingDraft(draft());
    expect(loadOnboardingDraft(NOW + ONBOARDING_DRAFT_MAX_AGE_MS)).not.toBeNull();
    expect(loadOnboardingDraft(NOW + ONBOARDING_DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(localStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  });

  it('un brouillon daté du futur est refusé', () => {
    saveOnboardingDraft(draft({ savedAt: NOW + 60_000 }));
    expect(loadOnboardingDraft(NOW)).toBeNull();
  });

  it.each([
    ['JSON illisible', '{pas du json'],
    ['mauvaise version', JSON.stringify({ ...draft(), v: 2 })],
    ['étape inconnue', JSON.stringify({ ...draft(), step: 'accueil' })],
    ['mode inconnu', JSON.stringify({ ...draft(), mode: 'expert' })],
    ['séances absentes', JSON.stringify({ ...draft(), drafts: 'x' })],
    ['rien de saisi', JSON.stringify({ ...draft(), notesText: '  ', drafts: [] })],
  ])('refuse un brouillon abîmé (%s) et le supprime', (_nom, raw) => {
    localStorage.setItem(ONBOARDING_DRAFT_KEY, raw);
    expect(loadOnboardingDraft(NOW)).toBeNull();
    expect(localStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  });

  it('des notes tapées mais pas encore lues (aucune séance) se retrouvent', () => {
    saveOnboardingDraft(draft({ step: 'notes', drafts: [] }));
    expect(loadOnboardingDraft(NOW)?.notesText).toBe('Push\nSquat 3x8');
  });

  it('un stockage qui refuse l’écriture ne casse rien', () => {
    const plein = { setItem: () => { throw new Error('quota'); }, getItem: () => null, removeItem: () => {} } as unknown as Storage;
    expect(() => saveOnboardingDraft(draft(), plein)).not.toThrow();
  });
});
