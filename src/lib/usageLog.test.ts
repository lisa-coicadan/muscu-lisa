import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createUsageLog, startUsageLog, RESUME_AFTER_MS } from './usageLog';
import * as sharedService from './cloudSync/sharedService';

describe('journal d’usage', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('regroupe les événements et les envoie après 5 secondes', () => {
    const send = vi.fn(async () => {});
    const log = createUsageLog({ hasAccount: () => true, send });
    log.track('app_open');
    log.track('tab_view', 'stats');
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith([{ name: 'app_open' }, { name: 'tab_view', detail: 'stats' }]);
  });

  it('envoie tout de suite quand on le demande (appli en arrière-plan)', () => {
    const send = vi.fn(async () => {});
    const log = createUsageLog({ hasAccount: () => true, send });
    log.track('session_saved');
    log.flush();
    expect(send).toHaveBeenCalledWith([{ name: 'session_saved' }]);
    vi.advanceTimersByTime(10000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('n’envoie rien sans compte', () => {
    const send = vi.fn(async () => {});
    const log = createUsageLog({ hasAccount: () => false, send });
    log.track('app_open');
    log.flush();
    vi.advanceTimersByTime(10000);
    expect(send).not.toHaveBeenCalled();
  });

  it('n’envoie rien en mode démo et vide ce qui attendait', () => {
    const send = vi.fn(async () => {});
    const log = createUsageLog({ hasAccount: () => true, send });
    log.track('app_open');
    log.setEnabled(false);
    log.track('tab_view', 'stats');
    log.flush();
    vi.advanceTimersByTime(10000);
    expect(send).not.toHaveBeenCalled();
  });

  it('un échec d’envoi ne gêne jamais l’appli', async () => {
    const send = vi.fn(async () => { throw new Error('réseau'); });
    const log = createUsageLog({ hasAccount: () => true, send });
    log.track('app_open');
    expect(() => log.flush()).not.toThrow();
    await Promise.resolve();
  });

  it('envoie sans attendre à 20 événements', () => {
    const send = vi.fn(async () => {});
    const log = createUsageLog({ hasAccount: () => true, send });
    for (let i = 0; i < 20; i++) log.track('tab_view', 'seance');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('un retour dans l’app après au moins une minute compte comme une ouverture (app_resume)', async () => {
    const trackEvents = vi.fn(async () => {});
    vi.spyOn(sharedService, 'hasStoredAccountSession').mockReturnValue(true);
    vi.spyOn(sharedService, 'getSharedAccountService').mockReturnValue({ trackEvents } as never);
    let state: DocumentVisibilityState = 'visible';
    const target = new EventTarget() as Document;
    Object.defineProperty(target, 'visibilityState', { get: () => state });
    let t = 0;
    const stop = startUsageLog(target, () => t);
    const flip = (v: DocumentVisibilityState) => { state = v; target.dispatchEvent(new Event('visibilitychange')); };
    flip('hidden'); t += 5_000; flip('visible');           // 5 s ailleurs : rien
    flip('hidden'); t += RESUME_AFTER_MS; flip('visible'); // 1 min ailleurs : une ouverture
    flip('hidden');                                         // l'envoi part au passage en arrière-plan
    stop();
    const sent = (trackEvents.mock.calls as unknown as [{ name: string }[]][]).flatMap((c) => c[0]);
    expect(sent.filter((e) => e.name === 'app_resume')).toHaveLength(1);
    vi.restoreAllMocks();
  });
});
