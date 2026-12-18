import { describe, it, expect } from 'vitest';
import { PROFILE_ICONS, PROFILE_GROUPS, getProfileIcon, profileInitial, withProfileIcon, ORDERED_PROFILE_ICONS, withProfileColor, isProfileColor, PROFILE_COLORS, TONE_HSL } from './profileIcons';

describe('banque d\'icônes de profil', () => {
  it('contient 61 icônes aux ids uniques', () => {
    expect(PROFILE_ICONS).toHaveLength(61);
    expect(new Set(PROFILE_ICONS.map(i => i.id)).size).toBe(61);
  });
  it('range chaque icône dans une famille existante', () => {
    const groups = PROFILE_GROUPS.map(g => g.id);
    expect(PROFILE_ICONS.every(i => groups.includes(i.group))).toBe(true);
  });
  it('retrouve une icône par son id, et rien pour un id inconnu ou vide', () => {
    expect(getProfileIcon('flame')?.label).toBe('Flamme');
    expect(getProfileIcon('nimporte')).toBeUndefined();
    expect(getProfileIcon(null)).toBeUndefined();
  });
  it('calcule l\'initiale', () => {
    expect(profileInitial(' lisa')).toBe('L');
    expect(profileInitial('')).toBe('?');
    expect(profileInitial(undefined)).toBe('?');
  });

  it('enregistre l\'icône dans les données sans toucher au reste', () => {
    const data: { weeklyGoal: number; sessions: number[]; profileIcon?: string } = { weeklyGoal: 3, sessions: [1, 2] };
    const out = withProfileIcon(data, 'bear');
    expect(out).toEqual({ weeklyGoal: 3, sessions: [1, 2], profileIcon: 'bear' });
    expect(data).toEqual({ weeklyGoal: 3, sessions: [1, 2] });
  });
  it('efface le choix pour null ou pour une icône inconnue', () => {
    expect(withProfileIcon({ profileIcon: 'bear' }, null)).toEqual({});
    expect(withProfileIcon({ profileIcon: 'bear' }, 'inconnue')).toEqual({});
  });

  it('propose 8 couleurs pour l\'initiale, toutes avec une teinte', () => {
    expect(PROFILE_COLORS).toHaveLength(8);
    expect(PROFILE_COLORS.every(c => TONE_HSL[c.id])).toBe(true);
    expect(isProfileColor('red')).toBe(true);
    expect(isProfileColor('fuchsia')).toBe(false);
  });
  it('enregistre la couleur, ou l\'efface si elle est inconnue', () => {
    expect(withProfileColor({ a: 1 } as { a: number; profileColor?: string }, 'magenta')).toEqual({ a: 1, profileColor: 'magenta' });
    expect(withProfileColor({ profileColor: 'red' }, 'fuchsia')).toEqual({});
    expect(withProfileColor({ profileColor: 'red' }, null)).toEqual({});
  });
  it('garde l\'ordre par famille : une famille n\'est jamais coupée en deux', () => {
    expect(ORDERED_PROFILE_ICONS).toHaveLength(PROFILE_ICONS.length);
    const seen: string[] = [];
    for (const i of ORDERED_PROFILE_ICONS) {
      if (seen[seen.length - 1] !== i.group) {
        expect(seen).not.toContain(i.group);
        seen.push(i.group);
      }
    }
  });
});
