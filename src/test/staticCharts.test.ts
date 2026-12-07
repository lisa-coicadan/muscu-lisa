import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('graphiques — affichage direct', () => {
  // Les graphiques des onglets Statistiques sont dessinés maison (components/stats).
  // Animations autorisées (choix de Lisa), mais coupées si le téléphone en demande moins.
  it('les animations des Statistiques sont coupées si le téléphone demande moins d\'animations', () => {
    const source = readFileSync('src/components/stats/StatsUi.tsx', 'utf-8');
    source.split('\n')
      .filter(line => /animate-|transition-(all|\[height|\[width)/.test(line))
      .forEach(line => expect(line).toMatch(/motion-reduce:(transition|animate)-none/));

    // Dans index.css, chaque « animation » stats-* vit dans le bloc « aucune préférence ».
    const css = readFileSync('src/index.css', 'utf-8');
    const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, '');
    expect(css).toMatch(/\.stats-enter \{ animation:/);
    expect(outside).not.toMatch(/\.stats-[a-z]+[^{}]*\{[^}]*animation:/);
  });

  it.each([['StatsTabClassic', 6], ['exercise/ExerciseProgressChart', 1]])('%s : chaque courbe et barre est sans animation', (name, count) => {
    const source = readFileSync(`src/components/${name}.tsx`, 'utf-8');
    // Balises JSX réelles (suivies d'un attribut), pas les « <Line> » cités en commentaire.
    const series = source.match(/<(Line|Bar)(?=\s+[A-Za-z])[^\n]*(\n\s+[^\n]*)?/g) ?? [];
    expect(series).toHaveLength(count);
    series.forEach(tag => expect(tag).toContain('isAnimationActive={false}'));
  });
});
