import { useEffect, useState } from 'react';
import { cloudAccountsAvailable } from '@/lib/cloudSync/client';
import { getSharedAccountService } from '@/lib/cloudSync/sharedService';
import type { CloudAccountService } from '@/lib/cloudSync/account';

// Pseudo du compte connecté (pour l'initiale de l'avatar). Absent si pas de compte ou pas de réseau.
export const useAccountPseudo = (service?: CloudAccountService): string | undefined => {
  const [pseudo, setPseudo] = useState<string | undefined>();
  useEffect(() => {
    const svc = service ?? (cloudAccountsAvailable() ? getSharedAccountService() : null);
    if (!svc) return;
    let alive = true;
    svc.getProfile().then(p => { if (alive && p.ok && p.value) setPseudo(p.value.pseudo); }).catch(() => {});
    return () => { alive = false; };
  }, [service]);
  return pseudo;
};
