import { describe, it, expect } from 'vitest';
import { roundWeightSmart } from './weightRounding';

describe('roundWeightSmart', () => {
  it('rounds heavy loads (40-100kg) to the nearest 2.5kg', () => {
    expect(roundWeightSmart(81)).toBe(80);
    expect(roundWeightSmart(82.8)).toBe(82.5);
  });

  it('rounds very heavy loads (>=100kg) to the nearest 5kg', () => {
    expect(roundWeightSmart(101)).toBe(100);
    expect(roundWeightSmart(133)).toBe(135);
  });

  it('rounds mid loads (15-40kg) to the nearest 1kg', () => {
    expect(roundWeightSmart(17)).toBe(17);
    expect(roundWeightSmart(20.75)).toBe(21);
  });

  it('rounds light loads (<15kg) to the nearest 0.5kg', () => {
    expect(roundWeightSmart(9)).toBe(9);
    expect(roundWeightSmart(8.3)).toBe(8.5);
  });

  it('returns 0 for a zero or negative value', () => {
    expect(roundWeightSmart(0)).toBe(0);
    expect(roundWeightSmart(-5)).toBe(0);
  });

  describe('tier boundaries', () => {
    // The thresholds themselves (`value < 15 ? 0.5 : value < 40 ? 1 : value < 100 ? 2.5 : 5`)
    // are strict "<", so a value exactly AT 15/40/100 belongs to the tier ABOVE, not below.
    // At a whole-number boundary the two neighboring tiers happen to agree (15, 40 and 100
    // are already exact multiples of both steps either side), so testing the boundary value
    // itself doesn't distinguish which tier was actually used — a diagnostic value just off
    // the boundary (where the two tiers disagree) is needed to prove the "<" side.

    it('15kg boundary: just below uses the light 0.5kg tier, just above uses the mid 1kg tier', () => {
      // 14.3: light tier -> 14.3/0.5=28.6 -> round 29 -> 14.5. Mid tier would give 14 instead.
      expect(roundWeightSmart(14.3)).toBe(14.5);
      // 15.3: mid tier -> round(15.3) -> 15. Light tier would give 15.5 instead.
      expect(roundWeightSmart(15.3)).toBe(15);
      // Exactly at 15 (already a whole number, both tiers agree) still resolves to 15.
      expect(roundWeightSmart(15)).toBe(15);
    });

    it('40kg boundary: just below uses the mid 1kg tier, just above uses the heavy 2.5kg tier', () => {
      // 39.3: mid tier -> round(39.3) -> 39. Heavy tier would give 40 instead.
      expect(roundWeightSmart(39.3)).toBe(39);
      // 40.6: heavy tier -> 40.6/2.5=16.24 -> round 16 -> 40. Mid tier would give 41 instead.
      expect(roundWeightSmart(40.6)).toBe(40);
      expect(roundWeightSmart(40)).toBe(40);
    });

    it('100kg boundary: just below uses the heavy 2.5kg tier, just above uses the very-heavy 5kg tier', () => {
      // 96.3: heavy tier -> 96.3/2.5=38.52 -> round 39 -> 97.5. Very-heavy tier would give 95 instead.
      expect(roundWeightSmart(96.3)).toBe(97.5);
      // 101.3: very-heavy tier -> 101.3/5=20.26 -> round 20 -> 100. Heavy tier would give 102.5 instead.
      expect(roundWeightSmart(101.3)).toBe(100);
      expect(roundWeightSmart(100)).toBe(100);
    });
  });

  it('rounds a value exactly halfway between two 1kg steps up (round-half-up)', () => {
    // 20.5 sits exactly between 20 and 21 in the mid (1kg) tier -> Math.round rounds .5 up.
    expect(roundWeightSmart(20.5)).toBe(21);
  });
});
