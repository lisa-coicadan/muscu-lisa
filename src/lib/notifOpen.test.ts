import { describe, expect, it, vi } from 'vitest';
import { clearTarget, onTarget, openTarget, peekTarget, watchNotifications } from './notifOpen';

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
});
