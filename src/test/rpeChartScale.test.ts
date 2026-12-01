import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// Le graphique n'a pas de taille dans les tests : on vérifie ses réglages dans la source.
describe('historique — courbe RPE de 6 à 10', () => {
  const source = readFileSync('src/components/ExerciseHistory.tsx', 'utf-8');

  it('gradue l’axe de 6 à 10, « ≤6 » en bas', () => {
    expect(source).toContain('domain={[RPE_FLOOR, 10]}');
    expect(source).toContain('tickFormatter={formatRpe}');
    expect(source).not.toContain('domain={[0, 10]}');
  });

  it('plafonne les notes tracées à 6 au plus bas', () => {
    expect(source).toContain('difficulty: clampRpe(difficulty)');
  });
});
