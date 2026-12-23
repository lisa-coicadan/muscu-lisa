import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const workout = readFileSync('src/components/WorkoutTab.tsx', 'utf-8');
const css = readFileSync('src/index.css', 'utf-8');

// Le <button> (balise ouvrante + contenu) qui contient ce repère.
const buttonsContaining = (marker: RegExp) =>
  (workout.match(/<button\b(?:(?!<\/button>)[\s\S])*<\/button>/g) ?? []).filter(b => marker.test(b));

describe('boutons secondaires de la séance — contour cyan unique', () => {
  it.each([
    ['+ Drop set', /<TrendingDown size=\{10\} \/> \+ Drop set/, 2],
    ['Ajouter une série', /<Plus size=\{12\} \/> Ajouter une série/, 2],
    ['Ajouter un exercice', /<Plus size=\{16\}[^>]*\/> Ajouter un exercice/, 1],
  ])('%s utilise le style secondaire', (_label, marker, count) => {
    const buttons = buttonsContaining(marker);
    expect(buttons).toHaveLength(count);
    buttons.forEach(b => {
      expect(b).toContain('btn-secondary-outline');
      expect(b).not.toMatch(/text-(warning|primary)\b/);
    });
  });

  // Demande de Lisa du 22/12/2026 : comme sur la maquette, une pastille basse à icône cyan.
  it.each([['Échauffement', /\/> Échauffement/], ['Délier', /\/> Délier/]])('%s est une pastille à icône cyan', (_label, marker) => {
    const chips = (workout.match(/<CardChip\b(?:(?!<\/CardChip>)[\s\S])*<\/CardChip>/g) ?? []).filter(c => marker.test(c));
    expect(chips).toHaveLength(1);
    expect(chips[0]).toContain('text-accent-blue');
    expect(chips[0]).not.toMatch(/text-(warning|primary)\b/);
  });

  it("définit un état activé visible pour les boutons à bascule", () => {
    expect(css).toMatch(/\.btn-secondary-outline\[aria-pressed='true'\]\s*\{\s*background-color/);
  });
});
