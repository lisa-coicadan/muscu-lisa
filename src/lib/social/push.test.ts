import { afterEach, expect, it, vi } from 'vitest';
import { enablePush } from './push';

afterEach(() => { vi.unstubAllGlobals(); });

it('déjà autorisé : se réabonne sans reposer la question à l’iPhone', async () => {
  const requestPermission = vi.fn(async () => 'denied');
  const sub = { toJSON: () => ({ endpoint: 'e', keys: { p256dh: 'p', auth: 'a' } }) };
  const subscribe = vi.fn(async () => sub);
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('navigator', { serviceWorker: { ready: Promise.resolve({ pushManager: { getSubscription: async () => null, subscribe } }) } });
  const rpc = vi.fn(async () => ({ error: null }));
  expect(await enablePush({ rpc } as unknown as Parameters<typeof enablePush>[0])).toBe('on');
  expect(requestPermission).not.toHaveBeenCalled();
  expect(subscribe).toHaveBeenCalledTimes(1);
  expect(rpc).toHaveBeenCalledWith('save_subscription', { p_endpoint: 'e', p_p256dh: 'p', p_auth: 'a' });
});
