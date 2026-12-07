import { useEffect, useRef, useState } from 'react';
import type { AppData } from '@/lib/types';
import type { CloudAccountService } from '@/lib/cloudSync/account';
import { getSharedAccountService, hasStoredAccountSession } from '@/lib/cloudSync/sharedService';

const defaultService = () => (hasStoredAccountSession() ? getSharedAccountService() : null);

/**
 * Une fois par ouverture : si un compte est connecté, il met le téléphone à jour. Abandonne si les données
 * changent pendant la lecture (une séance commencée, par exemple). Rend true quand une mise à jour a eu lieu.
 */
export function useStartupPull(
  data: AppData,
  isDemoMode: boolean,
  apply: (next: AppData) => void,
  getService: () => Pick<CloudAccountService, 'pullAtStartup'> | null = defaultService,
): boolean {
  const [updated, setUpdated] = useState(false);
  const latest = useRef({ data, isDemoMode });
  latest.current = { data, isDemoMode };
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const initial = latest.current.data;
    // Pas pendant le premier démarrage (qui gère lui-même la reprise), ni en démo, ni avec une séance en cours.
    if (!initial.setupComplete || latest.current.isDemoMode || initial.draftSession) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const service = getService();
    if (!service) return;
    void service.pullAtStartup(initial).then((r) => {
      if (r.kind !== 'update') return;
      if (latest.current.isDemoMode || latest.current.data !== initial) return;
      if (!r.commit()) return;
      apply(r.data);
      setUpdated(true);
    });
    // Une seule fois par ouverture, volontairement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return updated;
}
