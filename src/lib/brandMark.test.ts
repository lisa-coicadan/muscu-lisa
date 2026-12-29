import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { BRAND_NAME } from './brandMark';

describe('nom de l\'app sur l\'image de séance partagée', () => {
  it('est écrit « MUSCU LISA », en deux mots', () => {
    expect(BRAND_NAME).toBe('MUSCU LISA');
    // Écrit à un seul endroit : les deux dessins s'en servent.
    const source = fs.readFileSync('src/lib/shareCard.ts', 'utf-8');
    expect(source).toContain('fillText(BRAND_NAME');
    expect(source).not.toContain('MUSCULISA');
    const story = fs.readFileSync('src/lib/storyDraw.ts', 'utf-8');
    expect(story).toContain('text(ctx, BRAND_NAME');
    expect(story).not.toContain('MUSCULISA');
  });
});
