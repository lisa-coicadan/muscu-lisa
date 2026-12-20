import { cloudAccountsAvailable, cloudConfig, getSupabase } from './client';
import { createCloudAccountService, type CloudAccountService } from './account';
import { browserStorage } from './syncState';
import { readAppVersion } from '../appVersion';
import { currentChannel } from '../appChannel';

// Un seul service de compte pour toute l'appli (page du compte + envoi automatique) : ils partagent ainsi
// la file « un envoi à la fois ».
export const AUTH_STORAGE_KEY = 'fitness-tracker-cloud-auth';

// Version notée sur le compte, dans la forme que Lisa lit : « 2.P.N » en production, « 2.N » sur dev (src/lib/appVersion.ts).
const appVersion = () => (typeof document === 'undefined' ? undefined : readAppVersion(currentChannel()) || undefined);

let shared: CloudAccountService | null = null;

export function getSharedAccountService(): CloudAccountService | null {
  if (!cloudAccountsAvailable()) return null;
  if (!shared) {
    const cfg = cloudConfig();
    shared = createCloudAccountService({ getClient: () => getSupabase(cfg), url: cfg.url!, publishableKey: cfg.publishableKey!, appVersion: appVersion() });
  }
  return shared;
}

/** Une session de compte est-elle mémorisée sur ce téléphone ? (évite de charger la bibliothèque pour ceux qui n'ont pas de compte) */
export function hasStoredAccountSession(storage: Pick<Storage, 'getItem'> | undefined = browserStorage()): boolean {
  try { return !!storage?.getItem(AUTH_STORAGE_KEY); } catch { return false; }
}
