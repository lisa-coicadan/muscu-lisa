import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

describe('nom de l\'app sur l\'image de séance partagée', () => {
  it('est écrit « MUSCU LISA », en deux mots', () => {
    const source = fs.readFileSync('src/components/SessionDetailView.tsx', 'utf-8');
    expect(source).toContain("fillText('MUSCU LISA'");
    expect(source).not.toContain('MUSCULISA');
  });
});
