import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('graphiques — affichage direct', () => {
  // Les graphiques des onglets Statistiques sont dessinés maison (components/stats).
  it('les graphiques maison des Statistiques n\'ont ni animation ni transition de taille', () => {
    const source = readFileSync('src/components/stats/StatsUi.tsx', 'utf-8');
    expect(source).not.toMatch(/animate-|transition-(all|\[height|\[width)/);
  });

  it.each([['StatsTab', 3], ['StatsTabClassic', 6], ['exercise/ExerciseProgressChart', 1]])('%s : chaque courbe et barre est sans animation', (name, count) => {
    const source = readFileSync(`src/components/${name}.tsx`, 'utf-8');
    // Balises JSX réelles (suivies d'un attribut), pas les « <Line> » cités en commentaire.
    const series = source.match(/<(Line|Bar)(?=\s+[A-Za-z])[^\n]*(\n\s+[^\n]*)?/g) ?? [];
    expect(series).toHaveLength(count);
    series.forEach(tag => expect(tag).toContain('isAnimationActive={false}'));
  });
});
