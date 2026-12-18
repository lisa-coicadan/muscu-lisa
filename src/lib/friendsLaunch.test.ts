import { describe, expect, it } from 'vitest';
import { FRIENDS_ON_PROD, friendsEnabled } from './friendsLaunch';

describe('sortie de l’onglet Amis', () => {
  it('ouvert dans la version de tout le monde après accord de Lisa', () => {
    expect(FRIENDS_ON_PROD).toBe(true);
    expect(friendsEnabled('prod')).toBe(true);
    expect(friendsEnabled('dev')).toBe(true);
    expect(friendsEnabled('prod', true)).toBe(true);
  });
});
