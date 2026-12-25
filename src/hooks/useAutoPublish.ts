import { useCallback, useEffect, useRef } from 'react';
import type { AppData } from '@/lib/types';
import { cloudAccountsAvailable, getSupabase } from '@/lib/cloudSync/client';
import { hasStoredAccountSession } from '@/lib/cloudSync/sharedService';
import { friendsEnabled } from '@/lib/friendsLaunch';
import { createAutoPublish } from '@/lib/social/autoPublish';
import { readPins } from '@/lib/social/pinChoice';
import { createSocialService } from '@/lib/social/service';

const PENDING_KEY = 'friends-publish-pending';
/** À augmenter quand le profil envoyé aux amis gagne une rubrique : chaque app le renvoie alors une fois, dès l'ouverture. */
const PROFILE_FORMAT = '2';
const FORMAT_KEY = 'friends-profile-format';

/** Séance validée, corrigée ou supprimée : mes amis le voient tout de suite. Sans compte ou en démo : rien.
 *  Rend la fonction à appeler quand je supprime une séance. */
export function useAutoPublish(data: AppData, isDemoMode: boolean) {
  const ctl = useRef<ReturnType<typeof createAutoPublish> | null>(null);
  useEffect(() => {
    const c = createAutoPublish({
      getService: () => {
        if (!friendsEnabled() || !cloudAccountsAvailable() || !hasStoredAccountSession()) return null;
        const s = createSocialService(() => getSupabase());
        return { signedIn: s.signedIn, publish: (d, removed) => s.publish(d, d.profilePins ?? readPins(), removed) };
      },
      readPending: () => { try { return JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as string[] | null; } catch { return null; } },
      writePending: (removed) => { try { if (removed) localStorage.setItem(PENDING_KEY, JSON.stringify(removed)); else localStorage.removeItem(PENDING_KEY); } catch { /* stockage plein */ } },
      outdated: () => { try { return localStorage.getItem(FORMAT_KEY) !== PROFILE_FORMAT; } catch { return false; } },
      markSent: () => { try { localStorage.setItem(FORMAT_KEY, PROFILE_FORMAT); } catch { /* stockage plein */ } },
    });
    ctl.current = c;
    const wake = () => { if (document.visibilityState !== 'hidden') c.retryNow(); };
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
      c.stop();
      ctl.current = null;
    };
  }, []);
  useEffect(() => { ctl.current?.notify(data, isDemoMode); }, [data, isDemoMode]);
  return useCallback((id: string) => ctl.current?.remove(id), []);
}
