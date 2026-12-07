import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

// Des amis de tous genres utilisent l'app : aucune phrase affichée ne doit supposer le genre de la personne.
const root = path.resolve(__dirname, '..');
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [path.join(dir, e.name)] : []);

describe('textes neutres', () => {
  it('pas de formule genrée adressée à la personne', () => {
    for (const f of files(root)) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/On t’a retrouvée|Content de te revoir|Tu n’es pas connectée|Es-tu sûre?e? de/);
    }
  });
});
