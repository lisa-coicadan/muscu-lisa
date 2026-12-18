import { describe, it, expect, vi } from 'vitest';
import { startErrorLog, toReport } from './errorLog';

// Une cible à part : un ErrorEvent envoyé à la vraie fenêtre serait relevé par vitest comme une erreur du test.
let target = new EventTarget();
const setup = (hasAccount = true) => {
  target = new EventTarget();
  const send = vi.fn(async () => undefined);
  const stop = startErrorLog({ hasAccount: () => hasAccount, send, userAgent: 'UA-test' }, target as unknown as Window);
  return { send, stop };
};
const fire = (message: string, error?: Error) => target.dispatchEvent(new ErrorEvent('error', { message, error }));

describe('toReport', () => {
  it('lit une Error, une chaîne ou un objet avec message', () => {
    expect(toReport(new TypeError('x est indéfini'))?.message).toBe('TypeError: x est indéfini');
    expect(toReport('boom')?.message).toBe('boom');
    expect(toReport({ message: 'objet' })?.message).toBe('objet');
  });
  it('ignore le bruit sans conséquence et les valeurs vides', () => {
    expect(toReport('ResizeObserver loop completed with undelivered notifications.')).toBeNull();
    expect(toReport('Script error.')).toBeNull();
    expect(toReport('Failed to fetch')).toBeNull();
    expect(toReport('')).toBeNull();
    expect(toReport(undefined)).toBeNull();
  });
});

describe('startErrorLog', () => {
  it('envoie une erreur de la page avec le navigateur', () => {
    const { send, stop } = setup();
    fire('x', new RangeError('trop grand'));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ message: 'RangeError: trop grand', userAgent: 'UA-test' }));
    stop();
  });

  it('envoie aussi une promesse rejetée', () => {
    const { send, stop } = setup();
    const ev = new Event('unhandledrejection') as Event & { reason: unknown };
    ev.reason = new Error('rejet');
    target.dispatchEvent(ev);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ message: 'Error: rejet' }));
    stop();
  });

  it('n’envoie rien sans compte', () => {
    const { send, stop } = setup(false);
    fire('x', new Error('sans compte'));
    expect(send).not.toHaveBeenCalled();
    stop();
  });

  it('n’envoie pas deux fois le même message et s’arrête à 10 par visite', () => {
    const { send, stop } = setup();
    fire('x', new Error('même'));
    fire('x', new Error('même'));
    expect(send).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 20; i++) fire('x', new Error(`autre ${i}`));
    expect(send).toHaveBeenCalledTimes(10);
    stop();
  });

  it('un envoi qui échoue ne fait jamais planter l’app', async () => {
    const send = vi.fn(async () => { throw new Error('réseau'); });
    target = new EventTarget();
    const stop = startErrorLog({ hasAccount: () => true, send }, target as unknown as Window);
    expect(() => fire('x', new Error('encore'))).not.toThrow();
    await Promise.resolve();
    stop();
  });

  it('débranché, il n’écoute plus', () => {
    const { send, stop } = setup();
    stop();
    fire('x', new Error('après arrêt'));
    expect(send).not.toHaveBeenCalled();
  });
});
