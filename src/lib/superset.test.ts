import { describe, it, expect } from 'vitest';
import { Exercise } from './types';
import {
  buildExerciseBlocks,
  getSupersetPartner,
  linkSuperset,
  unlinkSuperset,
  flattenBlocks,
  countExerciseBlocks,
  pairSupersets,
  supersetRows,
} from './superset';

const exercise = (overrides: Partial<Exercise> & { id: string }): Exercise => ({
  name: overrides.id,
  sets: 3,
  reps: 10,
  ...overrides,
});

describe('linkSuperset / unlinkSuperset', () => {
  it('links two exercises with a shared group id and A/B roles, syncing set count from A', () => {
    const exercises = [
      exercise({ id: 'a', sets: 4 }),
      exercise({ id: 'b', sets: 2 }),
      exercise({ id: 'c' }),
    ];
    const linked = linkSuperset(exercises, 'a', 'b');
    const a = linked.find(e => e.id === 'a')!;
    const b = linked.find(e => e.id === 'b')!;
    const c = linked.find(e => e.id === 'c')!;

    expect(a.supersetRole).toBe('A');
    expect(b.supersetRole).toBe('B');
    expect(a.supersetGroupId).toBe(b.supersetGroupId);
    expect(b.sets).toBe(4); // synced from A
    expect(c.supersetGroupId).toBeUndefined();
  });

  it('removes the superset link fields from both partners', () => {
    const linked = linkSuperset([exercise({ id: 'a' }), exercise({ id: 'b' })], 'a', 'b');
    const groupId = linked[0].supersetGroupId!;
    const unlinked = unlinkSuperset(linked, groupId);
    unlinked.forEach(e => {
      expect(e.supersetGroupId).toBeUndefined();
      expect(e.supersetRole).toBeUndefined();
    });
  });
});

describe('linkSuperset — setsCount fallback', () => {
  it('falls back to 4 sets when exercise A is not found in the list', () => {
    const exercises = [exercise({ id: 'b', sets: 2 })];
    const linked = linkSuperset(exercises, 'missing-a', 'b');
    const b = linked.find(e => e.id === 'b')!;
    expect(b.sets).toBe(4);
    expect(b.supersetRole).toBe('B');
  });

  it('falls back to 4 sets when exercise A has no sets defined', () => {
    const exercises: Exercise[] = [
      { id: 'a', name: 'a', sets: undefined as unknown as number, reps: 10 },
      exercise({ id: 'b', sets: 2 }),
    ];
    const linked = linkSuperset(exercises, 'a', 'b');
    const a = linked.find(e => e.id === 'a')!;
    const b = linked.find(e => e.id === 'b')!;
    expect(a.sets).toBe(4);
    expect(b.sets).toBe(4);
  });
});

describe('getSupersetPartner', () => {
  it('returns the linked partner regardless of which id is queried', () => {
    const linked = linkSuperset([exercise({ id: 'a' }), exercise({ id: 'b' })], 'a', 'b');
    expect(getSupersetPartner(linked, 'a')?.id).toBe('b');
    expect(getSupersetPartner(linked, 'b')?.id).toBe('a');
  });

  it('returns null for an exercise with no superset link', () => {
    const exercises = [exercise({ id: 'a' })];
    expect(getSupersetPartner(exercises, 'a')).toBeNull();
  });
});

describe('buildExerciseBlocks / flattenBlocks', () => {
  it('groups a linked pair into a single superset block ordered A then B', () => {
    const linked = linkSuperset(
      [exercise({ id: 'a', name: 'Dips' }), exercise({ id: 'b', name: 'Tractions' })],
      'a',
      'b'
    );
    const blocks = buildExerciseBlocks(linked);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].isSuperset).toBe(true);
    expect(blocks[0].exerciseIds).toEqual(['a', 'b']);
  });

  it('keeps unlinked exercises as their own single blocks, preserving order', () => {
    const exercises = [exercise({ id: 'x' }), exercise({ id: 'y' })];
    const blocks = buildExerciseBlocks(exercises);
    expect(blocks).toEqual([
      { key: 'x', exerciseIds: ['x'], isSuperset: false },
      { key: 'y', exerciseIds: ['y'], isSuperset: false },
    ]);
  });

  it('flattenBlocks round-trips back to the original exercise list order', () => {
    const linked = linkSuperset(
      [exercise({ id: 'a' }), exercise({ id: 'b' }), exercise({ id: 'c' })],
      'a',
      'b'
    );
    const blocks = buildExerciseBlocks(linked);
    expect(flattenBlocks(blocks, linked).map(e => e.id)).toEqual(['a', 'b', 'c']);
  });

  it('re-orders a linked pair back to A-then-B even when B appears first in the list (e.g. after a drag reorder)', () => {
    const linked = linkSuperset(
      [exercise({ id: 'a', name: 'Dips' }), exercise({ id: 'b', name: 'Tractions' })],
      'a',
      'b'
    );
    // Simulate the array order changing (SortableBlock drag) without touching the roles.
    const reordered = [linked[1], linked[0]];
    const blocks = buildExerciseBlocks(reordered);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].isSuperset).toBe(true);
    expect(blocks[0].exerciseIds).toEqual(['a', 'b']);
  });

  it('collapses an orphaned superset (partner deleted from the list) into a solo block without crashing', () => {
    const orphan = exercise({ id: 'a', supersetGroupId: 'ss-orphan', supersetRole: 'A' as const });
    const blocks = buildExerciseBlocks([orphan, exercise({ id: 'c' })]);
    expect(blocks).toEqual([
      { key: 'ss-orphan', exerciseIds: ['a'], isSuperset: false },
      { key: 'c', exerciseIds: ['c'], isSuperset: false },
    ]);
  });
});

describe('un superset se présente comme un seul exercice', () => {
  it('compte pour 1 exercice', () => {
    const linked = linkSuperset(['a', 'b', 'c'].map(id => exercise({ id })), 'a', 'b');
    expect(countExerciseBlocks(linked)).toBe(2);
    expect(countExerciseBlocks(unlinkSuperset(linked, linked[0].supersetGroupId!))).toBe(3);
  });

  it('regroupe les deux exercices voisins, jamais un exercice resté seul', () => {
    const names = (entries: [string, { supersetGroupId?: string }[]][]) => pairSupersets(entries).map(b => b.map(e => e[0]));
    expect(names([['Squat', [{}]], ['A', [{ supersetGroupId: 'g' }]], ['B', [{ supersetGroupId: 'g' }]], ['Dips', [{}]]])).toEqual([['Squat'], ['A', 'B'], ['Dips']]);
    expect(names([['A', [{ supersetGroupId: 'g' }]], ['C', [{ supersetGroupId: 'h' }]]])).toEqual([['A'], ['C']]);
  });

  it('une ligne par tour ; les drop sets restent sous leur tour ; un tour manquant laisse un vide', () => {
    const a = [{ n: 'a1' }, { n: 'a1d', dropSetStage: 1 }, { n: 'a2' }];
    const b = [{ n: 'b1' }];
    expect(supersetRows<{ n: string; dropSetStage?: number }>(a, b).map(r => [r.label, r.a?.n, r.b?.n])).toEqual([
      ['Série 1', 'a1', 'b1'], ['Drop 1', 'a1d', undefined], ['Série 2', 'a2', undefined],
    ]);
  });
});
