import { describe, it, expect } from 'vitest';
import { formatAppVersion } from './appVersion';

describe('formatAppVersion', () => {
  it('dev : 2.6', () => expect(formatAppVersion('2.6.0', 'dev', 1)).toBe('2.6'));
  it('prod : 2.1.6 (1re mise en prod, 6e version d\'essai)', () => expect(formatAppVersion('2.6.0', 'prod', 1)).toBe('2.1.6'));
  it('prod au départ : 2.0.0', () => expect(formatAppVersion('2.0.0', 'prod', 0)).toBe('2.0.0'));
  it('prod sans compteur : retombe sur 2.6', () => expect(formatAppVersion('2.6.0', 'prod', undefined)).toBe('2.6'));
  it('valeur absente : vide', () => expect(formatAppVersion(null, 'prod', 1)).toBe(''));
});
