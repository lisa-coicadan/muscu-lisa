import type { SupabaseClient } from '@supabase/supabase-js';
import { currentChannel, type AppChannel } from '../appChannel';

// Adresse et clé PUBLIQUE du projet : variables Vercel (Preview = muscu-dev, Production = muscu-prod).
// La clé « secret » n'a rien à faire ici et n'y entre jamais.
export interface CloudConfig { url?: string; publishableKey?: string }

export const cloudConfig = (): CloudConfig => ({
  url: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined,
});

// Interrupteur de lancement : les comptes ne sont proposés que dans « Muscu DEV » tant que Lisa n'a pas
// donné son accord pour la version de tout le monde (et que les tables de muscu-prod n'existent pas).
// Un seul changement ici, avec son accord explicite, les ouvre en production.
export const CLOUD_ACCOUNTS_ON_PROD = false;

export function cloudAccountsAvailable(channel: AppChannel = currentChannel(), cfg: CloudConfig = cloudConfig()): boolean {
  if (!cfg.url || !cfg.publishableKey) return false;
  return channel === 'dev' || CLOUD_ACCOUNTS_ON_PROD;
}

let clientPromise: Promise<SupabaseClient> | null = null;

/**
 * Le client Supabase n'est chargé qu'à l'ouverture de l'onglet Amis (chargement différé) : l'app
 * reste légère pour tout le monde. La session (jetons) est gardée par la bibliothèque dans le stockage
 * du navigateur, sous sa propre clé — jamais dans les données de l'app — et renouvelée toute seule.
 * Pas de lien magique : `detectSessionInUrl` est coupé (le code à 6 chiffres se tape dans l'app).
 */
export function getSupabase(cfg: CloudConfig = cloudConfig()): Promise<SupabaseClient> {
  if (!cfg.url || !cfg.publishableKey) return Promise.reject(new Error('Les comptes ne sont pas configurés sur cette version.'));
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(cfg.url!, cfg.publishableKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'fitness-tracker-cloud-auth' },
    }),
  );
  return clientPromise;
}
