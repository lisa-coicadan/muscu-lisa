import { describe, expect, it } from 'vitest';
import { FRIENDS_ON_PROD, friendsEnabled } from './friendsLaunch';

describe('sortie de l’onglet Amis', () => {
  it('fermé dans la version de tout le monde tant que Lisa n’a pas dit oui', () => {
    expect(FRIENDS_ON_PROD).toBe(false);
    expect(friendsEnabled('prod')).toBe(false);
    expect(friendsEnabled('dev')).toBe(true);
    expect(friendsEnabled('prod', true)).toBe(true);
  });
});
