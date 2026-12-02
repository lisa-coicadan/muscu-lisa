import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// Le graphique n'a pas de taille dans les tests : on vérifie ses réglages dans la source.
describe('fiche exercice — RPE en points colorés', () => {
  const source = readFileSync('src/components/exercise/ExerciseProgressChart.tsx', 'utf-8');

  it('n’a plus de courbe ni d’axe RPE : le RPE colore les points de la courbe du 1RM', () => {
    expect(source).not.toContain('yAxisId');
    expect(source).not.toContain('RPE_FLOOR');
    expect(source).toContain('RPE_TONE_COLOR[rpeTone(p.rpe)]');
  });

  it('plafonne les notes à 6 au plus bas', () => {
    expect(source).toContain('clampRpe(rpeByDate[h.date])');
  });

  it('n’affiche l’interrupteur RPE que si un RPE a été noté', () => {
    expect(source).toMatch(/\{hasRpe && \(\s*<button/);
  });
});
