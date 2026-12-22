import { clearStoredData } from './storage';
import { SYNC_STATE_KEY } from './cloudSync/syncState';
import { disablePush } from './social/push';

const PERSONAL_KEYS = [
  'fitness-tracker-data-backup', 'fitness-tracker-before-account',
  // Amis : fil et messages gardés pour l'affichage, épingles, choix et refus des notifications, envois en attente.
  'friends-cache', 'friends-pins', 'friends-seen', 'friends-publish-pending', 'notif-prefs', 'notif-optout',
];

/** Oublie à quel compte appartenaient les séances de ce téléphone. */
export function forgetSyncStates(storage: Storage = localStorage): void {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((k): k is string => !!k);
  for (const k of keys) if (k.startsWith(SYNC_STATE_KEY)) storage.removeItem(k);
}

// Efface de ce téléphone tout ce qui appartient à la personne : données, copies de sécurité et mémoire d'envoi.
// Appelé uniquement après une déconnexion vérifiée ou la suppression du compte (plan §13).
export function eraseDeviceData(storage: Storage = localStorage): void {
  clearStoredData();
  forgetSyncStates(storage);
  PERSONAL_KEYS.forEach((k) => storage.removeItem(k));
}

export async function eraseDeviceAndRestart(): Promise<void> {
  eraseDeviceData();
  await disablePush(); // sinon ce téléphone reçoit encore les notifications du compte quitté
  window.location.reload();
}
