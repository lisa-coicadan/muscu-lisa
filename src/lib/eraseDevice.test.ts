import { describe, it, expect, beforeEach } from 'vitest';
import { eraseDeviceData } from './eraseDevice';

describe('effacement du téléphone', () => {
  beforeEach(() => localStorage.clear());
  it('efface données, copies et mémoire d’envoi ; garde le reste', () => {
    for (const k of ['fitness-tracker-data', 'fitness-tracker-data-backup', 'fitness-tracker-before-account', 'fitness-tracker-cloud-sync-u1', 'friends-cache', 'friends-pins', 'friends-seen', 'friends-publish-pending', 'notif-prefs', 'notif-optout', 'fitness-tracker-timer-corner', 'autre']) localStorage.setItem(k, '{}');
    eraseDeviceData();
    expect(Object.keys(localStorage).sort()).toEqual(['autre', 'fitness-tracker-timer-corner']);
  });
});
