import { describe, it, expect } from 'vitest';
import { nextPosition, nextSetOf } from './nextSet';

const s = (exerciseId: string, completed: boolean, isWarmup = false) => ({ exerciseId, completed, isWarmup });

describe('prochaine série', () => {
  it('est la première tant que rien n’est fait, puis celle qui suit la dernière faite', () => {
    expect(nextPosition([false, false, false])).toBe(0);
    expect(nextPosition([true, false, false])).toBe(1);
  });

  it('ne reste pas bloquée sur une série sautée', () => {
    expect(nextPosition([false, true, false])).toBe(2);
  });

  it('revient sur la série oubliée quand il n’y a plus rien après', () => {
    expect(nextPosition([true, false, true])).toBe(1);
    expect(nextPosition([true, true])).toBe(-1);
  });

  it('commence par les échauffements et ignore les autres exercices', () => {
    const sets = [s('a', false), s('b', false), s('a', false, true)];
    expect(nextSetOf(sets, 'a')).toBe(2);
    expect(nextSetOf([s('a', true)], 'a')).toBeUndefined();
  });
});
