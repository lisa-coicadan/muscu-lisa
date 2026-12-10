import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import config from '../../tailwind.config';

const screens = ['CalendarTab', 'StatsTab', 'WorkoutTab', 'SessionSummary', 'SessionDetailView', 'ExerciseHistory'];

describe("changement d'onglet — fondu rapide", () => {
  it.each(screens)("%s apparaît en fondu, sans glissement", name => {
    const source = readFileSync(`src/components/${name}.tsx`, 'utf-8');
    // La page d'une séance passée a sa propre entrée (animate-page-in), voulue par la refonte.
    expect(source).toContain(name === 'SessionDetailView' ? 'animate-page-in' : 'animate-tab-fade');
    expect(source).not.toContain('animate-slide-up');
  });

  it('le fondu dure 0,15 s et ne déplace rien', () => {
    expect(config.theme.extend.animation['tab-fade']).toBe('fade-in 0.15s ease-out');
    expect(config.theme.extend.keyframes['fade-in']).toEqual({ from: { opacity: '0' }, to: { opacity: '1' } });
  });
});
