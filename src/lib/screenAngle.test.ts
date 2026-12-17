import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { screenAngle } from './screenAngle';

describe('screenAngle', () => {
  it('ramène le côté couché à 90 ou 270', () => {
    expect(screenAngle({ orientation: 90 })).toBe(90);
    expect(screenAngle({ orientation: -90 })).toBe(270);
    expect(screenAngle({ screen: { orientation: { angle: 270 } } })).toBe(270);
  });

  it('tourne le corps de la page dans les deux sens, et fait défiler #root', () => {
    const css = readFileSync('src/index.css', 'utf8');
    expect(css).toContain('rotate(-90deg)');
    expect(css).toContain("html[data-angle='270'] body");
    expect(css).toMatch(/#root \{\n\s+height: 100%;\n\s+overflow-y: auto;/);
  });
});
