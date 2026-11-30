import { describe, it, expect } from 'vitest';
import { parseDecimalInput, sanitizeDecimalInput } from './decimalInput';

describe('parseDecimalInput', () => {
  it('accepte la virgule comme le point', () => {
    expect(parseDecimalInput('62,5')).toBe(62.5);
    expect(parseDecimalInput('62.5')).toBe(62.5);
    expect(parseDecimalInput(' 70 ')).toBe(70);
  });

  it('accepte une saisie terminée par le séparateur', () => {
    expect(parseDecimalInput('62,')).toBe(62);
  });

  it("renvoie null plutôt que NaN quand il n'y a pas de nombre", () => {
    expect(parseDecimalInput('')).toBeNull();
    expect(parseDecimalInput(',')).toBeNull();
    expect(parseDecimalInput('abc')).toBeNull();
    expect(parseDecimalInput('6,2,5')).toBeNull();
    expect(parseDecimalInput('-5')).toBeNull();
  });
});

describe('sanitizeDecimalInput', () => {
  it('garde la virgule telle que tapée', () => {
    expect(sanitizeDecimalInput('62,5')).toBe('62,5');
    expect(sanitizeDecimalInput('62,')).toBe('62,');
  });

  it('garde le signe moins seulement quand une charge assistée est possible', () => {
    expect(sanitizeDecimalInput('-12,5', { allowNegative: true })).toBe('-12,5');
    expect(parseDecimalInput('-12,5', { allowNegative: true })).toBe(-12.5);
    expect(parseDecimalInput('-', { allowNegative: true })).toBeNull();
  });

  it('retire les lettres et les séparateurs en trop', () => {
    expect(sanitizeDecimalInput('62kg')).toBe('62');
    expect(sanitizeDecimalInput('6,2,5')).toBe('6,25');
    expect(sanitizeDecimalInput('-12.5.1')).toBe('12.51');
  });
});
