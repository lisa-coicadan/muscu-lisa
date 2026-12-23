import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf-8');

// Le bandeau de la séance (retour, titre, durée, réglages) reste en haut quand on défile. Il ne
// colle que si la page n'est pas elle-même une zone de défilement (overflow-x: hidden).
describe('bandeau de la séance', () => {
  it('est collé en haut, et la page ne l’en empêche pas', () => {
    const css = read('src/index.css');
    expect(css).toMatch(/\.session-head \{\s*position: sticky;\s*top: 0;/);
    expect(css).toMatch(/\.app-shell:has\(\.session-head\) \{\s*overflow-x: clip;/);
    expect(read('src/pages/Index.tsx')).toContain('app-shell min-h-screen');
    expect(read('src/components/WorkoutTab.tsx')).toContain('className="session-head ');
  });
});
