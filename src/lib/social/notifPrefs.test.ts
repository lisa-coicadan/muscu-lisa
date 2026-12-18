import { beforeEach, describe, expect, it } from 'vitest';
import { readNotifPrefs, writeNotifPref } from './notifPrefs';

describe('choix des notifications', () => {
  beforeEach(() => localStorage.clear());

  it('tout est activé au départ', () => {
    expect(readNotifPrefs()).toEqual({ requests: true, likes: true, comments: true, motivation: true });
  });

  it('un choix se garde, les autres restent activés', () => {
    writeNotifPref('likes', false);
    expect(readNotifPrefs()).toEqual({ requests: true, likes: false, comments: true, motivation: true });
    writeNotifPref('likes', true);
    expect(readNotifPrefs().likes).toBe(true);
  });

  it('des choix illisibles ne coupent rien', () => {
    localStorage.setItem('notif-prefs', '{pas du json');
    expect(readNotifPrefs().comments).toBe(true);
  });
});
