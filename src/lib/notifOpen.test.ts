import { describe, expect, it, vi } from 'vitest';
import { clearTarget, onTarget, openTarget, peekTarget, readDropped, watchNotifications } from './notifOpen';

describe('notification touchée', () => {
  it('lit la cible dans l’adresse, puis nettoie l’adresse', () => {
    window.history.replaceState(null, '', '/?open=session%3Aa%2Fb');
    watchNotifications();
    expect(peekTarget()).toBe('session:a/b');
    expect(window.location.search).toBe('');
    const late = vi.fn();
    onTarget(late);
    expect(late).toHaveBeenCalled();
    clearTarget();
    openTarget(null);
    expect(peekTarget()).toBeNull();
  });

  it('lit une seule fois la destination déposée par la notification', async () => {
    let stored: Response | undefined = new Response('requests');
    vi.stubGlobal('caches', { open: async () => ({ match: async () => stored, delete: async () => { stored = undefined; return true; } }) });
    clearTarget();
    await readDropped();
    expect(peekTarget()).toBe('requests');
    clearTarget();
    await readDropped();
    expect(peekTarget()).toBeNull();
    vi.unstubAllGlobals();
  });
});
