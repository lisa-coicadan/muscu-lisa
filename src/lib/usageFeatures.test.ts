import { describe, it, expect } from 'vitest';
import { sessionFeatures, usageLabel } from './usageFeatures';
import type { SessionLog, WorkoutType } from './types';

const set = (over: Record<string, unknown> = {}) => ({ exerciseId: 'e1', exerciseName: 'Squat', setNumber: 1, reps: 5, weight: 100, completed: true, ...over });
const session = (over: Partial<SessionLog> = {}): SessionLog => ({ id: 's', date: '2026-12-20', workoutTypeId: 't', workoutTypeName: 'A', sets: [], ...over } as SessionLog);

describe('fonctions lues dans une séance enregistrée', () => {
  it('repère échauffement, dégressive, superset, test de 1RM, RPE, série ratée', () => {
    const s = session({ sets: [set({ isWarmup: true }), set({ dropSetStage: 1 }), set({ supersetGroupId: 'g' }), set({ isTestMax: true }), set({ rpe: 8 }), set({ completed: false, failed: true })] as never });
    expect(sessionFeatures(s).sort()).toEqual(['dropset', 'failed_set', 'rpe', 'superset', 'test_1rm', 'warmup']);
  });

  it('ignore les séries ni faites ni ratées', () => {
    expect(sessionFeatures(session({ sets: [set({ completed: false, isWarmup: true, rpe: 9 })] as never }))).toEqual([]);
  });

  it('méthode de l’exercice fait (5/3/1, Cluster, EMOM), une seule fois chacune', () => {
    const types = [{ id: 't', name: 'A', exercises: [
      { id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531' } },
      { id: 'e2', name: 'Tractions', sets: 3, reps: 5, method: { type: 'emom' } },
      { id: 'e3', name: 'Dips', sets: 3, reps: 5, method: { type: 'cluster' } },
    ] }] as unknown as WorkoutType[];
    const s = session({ sets: [set(), set({ setNumber: 2 }), set({ exerciseId: 'e2', exerciseName: 'Tractions' })] as never });
    expect(sessionFeatures(s, types).sort()).toEqual(['method_531', 'method_emom']);
  });

  it('forme du jour, note, texte pour les amis, deload ; jamais le contenu', () => {
    const s = session({ feeling: 'great', notes: 'genou', friendCaption: 'top', isDeload: true } as never);
    const out = sessionFeatures(s);
    expect(out.sort()).toEqual(['caption', 'deload', 'feeling', 'notes']);
    expect(out.join(' ')).not.toContain('genou');
  });

  it('libellés lisibles pour l’Espace admin', () => {
    expect(usageLabel('feature_use', 'rest_timer')).toBe('Chrono de repos');
    expect(usageLabel('screen_view', 'history')).toBe('Écran : Historique d’un exercice');
    expect(usageLabel('share_image', null)).toBe('Partage d’image');
    expect(usageLabel('share_image', 'semaine')).toBe('Partage d’image (Semaine)');
    expect(usageLabel('copy_image', 'muscles')).toBe('Copie d’image (Muscles)');
    expect(usageLabel('mode_change', 'simple')).toBe('Changement de mode (Simple)');
    expect(usageLabel('feature_use', 'inconnu')).toBe('inconnu');
  });
});
