import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve('src/index.css'), 'utf-8');
const components = readdirSync(resolve('src/components'))
  .filter(f => f.endsWith('.tsx') && !f.includes('.test.'))
  .map(f => ({ name: f, source: readFileSync(resolve('src/components', f), 'utf-8') }));

// La mise en page ne se mesure pas en test (pas de zone de sécurité dans jsdom) : on
// verrouille la règle et son emploi sur chaque écran. Le rendu réel se vérifie sur iPhone.
describe("haut d'écran — dégagé de la bande floutée d'iOS", () => {
  it('suit la zone de sécurité de chaque téléphone, sans descendre sous 3rem', () => {
    expect(css).toMatch(/\.pt-screen\s*\{\s*padding-top: max\(3rem, calc\(env\(safe-area-inset-top, 0px\) \+ 2rem\)\);/);
    expect(css).toMatch(/\.pt-banner\s*\{/);
  });

  it('ne laisse aucun écran sur l’ancienne marge fixe', () => {
    expect(components.filter(c => /\bpt-12\b/.test(c.source)).map(c => c.name)).toEqual([]);
  });

  it('l’applique à tous les écrans de l’app', () => {
    const screens = ['CalendarTab', 'ExerciseHistory', 'SessionDetailView', 'SessionSummary', 'SettingsPanel', 'SetupWizard', 'StatsTab', 'WorkoutTab'];
    screens.forEach(s => {
      expect(components.find(c => c.name === `${s}.tsx`)!.source, s).toContain('pt-screen');
    });
  });
});
