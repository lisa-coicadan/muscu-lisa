import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const workout = readFileSync('src/components/WorkoutTab.tsx', 'utf-8');
const css = readFileSync('src/index.css', 'utf-8');

// Le <button> (balise ouvrante + contenu) qui contient ce repère.
const buttonsContaining = (marker: RegExp) =>
  (workout.match(/<button\b(?:(?!<\/button>)[\s\S])*<\/button>/g) ?? []).filter(b => marker.test(b));

describe('boutons secondaires de la séance — contour cyan unique', () => {
  it.each([
    ['Échauffement', /<Plus size=\{10\} \/> Échauffement/, 1],
    ['Délier', /<Unlink2 size=\{14\} \/> Délier/, 1],
    ['+ Drop set', /<TrendingDown size=\{10\} \/> \+ Drop set/, 2],
    ['Ajouter une série', /<Plus size=\{12\} \/> Ajouter une série/, 2],
    ['Ajouter un exercice', /<Plus size=\{16\} \/> Ajouter un exercice/, 1],
  ])('%s utilise le style secondaire', (_label, marker, count) => {
    const buttons = buttonsContaining(marker);
    expect(buttons).toHaveLength(count);
    buttons.forEach(b => {
      expect(b).toContain('btn-secondary-outline');
      expect(b).not.toMatch(/text-(warning|primary)\b/);
    });
  });

  it("définit un état activé visible pour les boutons à bascule", () => {
    expect(css).toMatch(/\.btn-secondary-outline\[aria-pressed='true'\]\s*\{\s*background-color/);
  });
});
