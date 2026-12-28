// Abonnement de cet appareil aux notifications. La clé ci-dessous est la clé PUBLIQUE ; la privée est un secret Supabase.
import { currentChannel } from '@/lib/appChannel';
import { withTimeout } from './withTimeout';
import type { SupabaseClient } from '@supabase/supabase-js';

const VAPID_PUBLIC = currentChannel() === 'dev'
  ? 'BGK5K6Mspm3X2paqRsgtrbNm-1gSZjkntEHz_agkrOjZKYeBXNpnGb9G_gOW8IXznnHCvIOqycebTp4rK1J9XBs'
  : 'BCbHcIKbJg0tgFz7tdDKVAsajYeMnZrmkfWyvO82sBCgNYFSJyq2mL4ssTGwwVDa6ZDnyg3xbzZiGtEuHBoiFqY';
export type PushState = 'on' | 'off' | 'denied' | 'unsupported';

const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export async function pushState(): Promise<PushState> {
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  return Notification.permission === 'granted' && (await reg?.pushManager.getSubscription()) ? 'on' : 'off';
}

/** Cet appareil ne reçoit plus rien (déconnexion). Jamais bloquant : 3 secondes au plus. */
export async function disablePush(): Promise<void> {
  if (!supported()) return;
  try {
    await withTimeout((async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await (await reg?.pushManager.getSubscription())?.unsubscribe();
    })(), 3000);
  } catch { /* le téléphone est vidé quand même */ }
}

/** À appeler depuis un appui : l'iPhone n'ouvre sa question qu'à ce moment-là. */
type Client = Pick<SupabaseClient, 'rpc'>;
export async function enablePush(client: Client | (() => Promise<Client>)): Promise<PushState> {
  if (!supported()) return 'unsupported';
  // Déjà autorisé : ne rien redemander, hors d'un appui l'iPhone peut répondre non.
  if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') return pushState();
  const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(VAPID_PUBLIC.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  const { endpoint, keys } = sub.toJSON();
  // Le compte n'est chargé qu'après la question : sinon l'iPhone ne la montre pas.
  const { error } = await (typeof client === 'function' ? await client() : client).rpc('save_subscription', { p_endpoint: endpoint, p_p256dh: keys!.p256dh, p_auth: keys!.auth });
  if (error) throw error;
  return 'on';
}
