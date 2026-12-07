import { clearStoredData } from './storage';

// Efface de ce téléphone tout ce qui appartient à la personne : données, copies de sécurité et mémoire d'envoi.
// Appelé uniquement après une déconnexion vérifiée ou la suppression du compte (plan §13).
export function eraseDeviceData(storage: Storage = localStorage): void {
  clearStoredData();
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((k): k is string => !!k);
  for (const k of keys) {
    if (k === 'fitness-tracker-data-backup' || k === 'fitness-tracker-before-account' || k.startsWith('fitness-tracker-cloud-sync')) storage.removeItem(k);
  }
}

export function eraseDeviceAndRestart(): void {
  eraseDeviceData();
  window.location.reload();
}
