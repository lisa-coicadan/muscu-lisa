import { useEffect, useRef, useState } from 'react';
import type { AppData } from '@/lib/types';
import { createAutoSync, type AutoSyncState } from '@/lib/cloudSync/autoSync';
import { hasSyncedBefore } from '@/lib/cloudSync/syncState';
import { getSharedAccountService, hasStoredAccountSession } from '@/lib/cloudSync/sharedService';

/**
 * Envoi automatique vers le compte en ligne après chaque changement des données.
 * L'enregistrement local (Index) a déjà eu lieu : rien ici ne le ralentit. Sans compte, sans réseau
 * configuré, en mode démo ou sur un téléphone vide : ne fait rien et ne charge rien.
 */
export function useAutoSync(data: AppData, isDemoMode: boolean): AutoSyncState {
  const [state, setState] = useState<AutoSyncState>('off');
  const ctl = useRef<ReturnType<typeof createAutoSync> | null>(null);

  useEffect(() => {
    const c = createAutoSync({
      getService: async () => (hasStoredAccountSession() ? getSharedAccountService() : null),
      wasConnected: hasSyncedBefore,
      hasStoredSession: hasStoredAccountSession,
      onState: setState,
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

  useEffect(() => { ctl.current?.notify(data, { isDemo: isDemoMode }); }, [data, isDemoMode]);

  // Déconnectée : on regarde de temps en temps si la reconnexion a eu lieu (lecture locale, aucun réseau).
  useEffect(() => {
    if (state !== 'signed-out') return;
    const t = setInterval(() => ctl.current?.retryNow(), 3000);
    return () => clearInterval(t);
  }, [state]);

  return state;
}
