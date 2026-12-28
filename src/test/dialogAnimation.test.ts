import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import config from '../../tailwind.config';

const css = readFileSync('src/index.css', 'utf-8');
const overlays = readdirSync('src/components')
  .filter(f => f.endsWith('.tsx') && !f.includes('.test.'))
  .flatMap(f => readFileSync(`src/components/${f}`, 'utf-8').match(/fixed inset-0 bg-black\/\d+[^"]*/g) ?? []);

describe('fenêtres de confirmation — fondu et léger zoom', () => {
  it("définit l'animation animate-fade-in, jusque-là utilisée sans exister", () => {
    expect(config.theme.extend.animation['fade-in']).toBe('fade-in 0.15s ease-out');
    expect(config.theme.extend.keyframes['fade-in']).toBeDefined();
  });

  it('fait zoomer le contenu de la fenêtre', () => {
    expect(css).toMatch(/\.animate-fade-in > \* \{\s*animation: dialog-zoom 0\.4s cubic-bezier\(0\.32, 0\.72, 0, 1\);/);
    expect(css).toMatch(/@keyframes dialog-zoom \{\s*from \{ transform: scale\(0\.9\); opacity: 0; \}/);
  });

  it('toutes les fenêtres utilisent cette animation', () => {
    expect(overlays.length).toBeGreaterThanOrEqual(21);
    overlays.forEach(classes => expect(classes).toContain('animate-fade-in'));
  });
});
