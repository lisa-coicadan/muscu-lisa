import { describe, it, expect } from 'vitest';
import { countRecentPain, describeFeeling, isExplainedSession, isWeakSession, keepReasons, reasonChoices } from './feeling';

describe('forme d’une séance — raisons', () => {
  it('propose quatre raisons pour une séance faible, trois pour une bonne', () => {
    expect(reasonChoices(1).map(r => r.label)).toEqual(['Récupération', 'Douleur', 'Moral', 'Contretemps']);
    expect(reasonChoices(5).map(r => r.label)).toEqual(['Récupération', 'Moral', 'Conditions']);
    expect(reasonChoices(5).find(r => r.key === 'moral')!.examples).toBe('motivation');
  });

  it('abandonne les raisons qui n’ont plus de sens quand le niveau change', () => {
    expect(keepReasons(['recuperation', 'douleur'], 4)).toEqual(['recuperation']);
    expect(keepReasons(['conditions', 'moral'], 2)).toEqual(['moral']);
  });

  it('décrit la forme, une ancienne note, ou rien', () => {
    expect(describeFeeling({ feeling: 2, feelingReasons: ['douleur', 'recuperation'] })).toBe('En dessous · Récupération, Douleur');
    expect(describeFeeling({ feeling: 3 })).toBe('Normal');
    expect(describeFeeling({ difficulty: 7 })).toBe('Difficulté 7/10');
    expect(describeFeeling({})).toBeNull();
  });
});

describe('ce que l’app en tire', () => {
  it('compte comme faible « À plat » ou « En dessous », sauf pour un simple contretemps', () => {
    expect(isWeakSession({ feeling: 1 })).toBe(true);
    expect(isWeakSession({ feeling: 2, feelingReasons: ['contretemps', 'moral'] })).toBe(true);
    expect(isWeakSession({ feeling: 2, feelingReasons: ['contretemps'] })).toBe(false);
    expect(isWeakSession({ feeling: 3, feelingReasons: ['recuperation'] })).toBe(false);
    expect(isWeakSession({})).toBe(false);
  });

  it('explique un échec par une raison notée, jusqu’à « Normal »', () => {
    expect(isExplainedSession({ feeling: 3, feelingReasons: ['contretemps'] })).toBe(true);
    expect(isExplainedSession({ feeling: 1 })).toBe(false);
    expect(isExplainedSession({ feeling: 4, feelingReasons: ['conditions'] })).toBe(false);
  });

  it('compte les douleurs des 14 derniers jours seulement', () => {
    const pain = (date: string) => ({ date, feeling: 2 as const, feelingReasons: ['douleur' as const] });
    expect(countRecentPain([pain('2026-12-01'), pain('2026-11-18'), pain('2026-11-17'), pain('2026-12-02')], '2026-12-01')).toBe(2);
  });
});
