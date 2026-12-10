import { describe, it, expect } from 'vitest';
import {
  backupIsProminent, buildWorkoutTypes, completeOnlyFeatures, chooseAlternative, countExercises, draftsFromNotes, dropRejectedLine, recoverLine, methodFor,
} from './onboardingProgram';

const NOTES = [
  'PUSH',
  '- Développé couché — 5/3/1',
  '- Superset A',
  '  - Élévations latérales — 3 × 12–20',
  '  - Extension triceps poulie — 3 × 10–15',
  '- Dips — 2 × 8–12; dernière série en dropset',
  'Les exercices sont à faire dans cet ordre',
  'PULL',
  '- Tractions ou tirage vertical — 3 × 6–12',
  '- Leg curl — EMOM 6 min : 8 répétitions au début de chaque minute',
  'Course 30min',
].join('\n');

describe('backupIsProminent', () => {
  it('is true before 3 January 2027 and false from that day on', () => {
    expect(backupIsProminent(new Date('2026-12-31T12:00:00'))).toBe(true);
    expect(backupIsProminent(new Date('2027-01-03T00:00:00'))).toBe(false);
    expect(backupIsProminent(new Date('2027-02-01T12:00:00'))).toBe(false);
  });
});

describe('draftsFromNotes', () => {
  const drafts = draftsFromNotes(NOTES);

  it('finds the sessions, their exercises, the rejected and the cardio lines', () => {
    expect(drafts.map(d => d.name)).toEqual(['Push', 'Pull']);
    expect(countExercises(drafts)).toBe(6);
    expect(drafts[0].rejected).toEqual(['Les exercices sont à faire dans cet ordre']);
    expect(drafts[1].cardio).toEqual(['Course 30min']);
  });

  it('returns nothing for text without any exercise', () => {
    expect(draftsFromNotes('juste une phrase')).toEqual([]);
    expect(draftsFromNotes('')).toEqual([]);
  });
});

describe('alternatives and recovered lines', () => {
  const drafts = draftsFromNotes(NOTES);

  it('chooses one option of "A ou B" and keeps the options', () => {
    const ex = drafts[1].exercises[0];
    expect(ex.alternatives).toEqual(['Tractions', 'tirage vertical']);
    const chosen = chooseAlternative(ex, 1);
    expect(chosen).toMatchObject({ name: 'Tirage vertical', chosen: 1 });
    expect(chosen.alternatives).toEqual(['Tractions', 'tirage vertical']);
  });

  it('adds a rejected line once it is retyped so the reader understands it', () => {
    const line = drafts[0].rejected[0];
    const r = recoverLine(drafts[0], line, 'Gainage 3x10');
    expect(r?.exercises).toHaveLength(drafts[0].exercises.length + 1);
    expect(r?.rejected).toEqual([]);
  });

  it('refuses a retyped line that is still not understood', () => {
    expect(recoverLine(drafts[0], drafts[0].rejected[0], 'encore une phrase')).toBeNull();
  });

  it('drops a rejected line', () => {
    expect(dropRejectedLine(drafts[0], drafts[0].rejected[0]).rejected).toEqual([]);
  });
});

describe('buildWorkoutTypes', () => {
  const drafts = draftsFromNotes(NOTES);

  it('Complet: attaches the recognized methods, drop set and keeps the superset pair', () => {
    const [push, pull] = buildWorkoutTypes(drafts, 'complete', 'p1');
    expect(push.name).toBe('Push');
    expect(push.programId).toBe('p1');
    expect(push.exercises[0].method).toMatchObject({ type: '531', trainingMax: 0 });
    expect(push.exercises[1].supersetGroupId).toBeTruthy();
    expect(push.exercises[1].supersetGroupId).toBe(push.exercises[2].supersetGroupId);
    expect(push.exercises[3].dropSet).toEqual({});
    expect(pull.exercises[1].method).toMatchObject({ type: 'emom', durationMinutes: 6, repsPerMinute: 8 });
  });

  it('un EMOM écrit sans nombre de répétitions par minute raisonnable repart de 10 minutes à 3 répétitions', () => {
    const [d] = draftsFromNotes('Jambes\nSquat 3x10 emom');
    expect(methodFor(d.exercises[0])).toMatchObject({ type: 'emom', durationMinutes: 10, repsPerMinute: 3 });
  });

  it('Simple: ignores every method keyword and gives a usual 3 × 5 to a bare 5/3/1 line', () => {
    const [push, pull] = buildWorkoutTypes(drafts, 'simple', 'p1');
    expect(push.exercises[0]).toMatchObject({ sets: 3, reps: 5 });
    expect(push.exercises[0].method).toBeUndefined();
    expect(push.exercises[3].dropSet).toBeUndefined();
    expect(pull.exercises[1].method).toBeUndefined();
    // superset links stay: they are not a "method"
    expect(push.exercises[1].supersetGroupId).toBe(push.exercises[2].supersetGroupId);
  });

  it('gives every exercise its own id and every session a colour', () => {
    const types = buildWorkoutTypes(drafts, 'complete', 'p1');
    const ids = types.flatMap(t => t.exercises.map(e => e.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(types.every(t => !!t.color && !!t.id)).toBe(true);
  });
});

describe('exercices au temps', () => {
  it('un gainage « 3x45s » part en timed, reps = secondes', () => {
    const [t] = buildWorkoutTypes(draftsFromNotes('PUSH\nGainage 3x45s\nDips 3x8'), 'simple', 'p1');
    expect(t.exercises[0]).toMatchObject({ sets: 3, reps: 45, timed: true });
    expect(t.exercises[1].timed).toBeUndefined();
  });
});

describe('completeOnlyFeatures', () => {
  it('liste ce qui demande le mode Complet, sans doublon', () => {
    expect(completeOnlyFeatures(draftsFromNotes(NOTES))).toEqual(['5/3/1', 'dropset', 'EMOM']);
  });
  it('vide quand Simple suffit', () => {
    expect(completeOnlyFeatures(draftsFromNotes('PUSH\nDips 3x8\nPULL\nTractions 3x6'))).toEqual([]);
  });
});

describe('« max » écrit dans les notes', () => {
  it('reste un maximum de répétitions même en mode Simple, sans conseiller le mode Complet', () => {
    const d = draftsFromNotes('Push\nTractions 3 x max');
    expect(completeOnlyFeatures(d)).toEqual([]);
    expect(buildWorkoutTypes(d, 'simple', 'p')[0].exercises[0]).toMatchObject({ sets: 3, reps: 0, amrap: true });
  });
});
