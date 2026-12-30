import { useEffect, useRef } from 'react';
import type { AppData } from '@/lib/types';
import { currentChannel } from '@/lib/appChannel';
import { cloudAccountsAvailable, getSupabase } from '@/lib/cloudSync/client';
import { hasStoredAccountSession } from '@/lib/cloudSync/sharedService';
import { addGarminRuns, type GarminRun } from '@/lib/garmin';
import { todayIso } from '@/lib/today';

const EVERY_MS = 10 * 60000;

async function readRuns(): Promise<GarminRun[]> {
  // Essai : version dev seulement. Le serveur ne répond qu'au compte de Lisa.
  if (currentChannel() !== 'dev' || !cloudAccountsAvailable() || !hasStoredAccountSession()) return [];
  const { data, error } = await (await getSupabase()).functions.invoke('garmin');
  return error || !Array.isArray(data?.runs) ? [] : data.runs;
}

/** À l'ouverture de l'app et à chaque retour dessus (toutes les 10 minutes au plus) : les nouvelles courses de la montre. */
export function useGarminRuns(ready: boolean, update: (change: (prev: AppData) => AppData) => void, read: () => Promise<GarminRun[]> = readRuns) {
  const last = useRef(-Infinity);
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const check = () => {
      if (document.visibilityState === 'hidden' || Date.now() - last.current < EVERY_MS) return;
      last.current = Date.now();
      // Sans réseau ou refusé par Garmin : rien ne change, on réessaie plus tard.
      read().then((runs) => { if (alive && runs.length) update((prev) => addGarminRuns(prev, runs, todayIso())); }).catch(() => {});
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => { alive = false; document.removeEventListener('visibilitychange', check); };
  }, [ready, update, read]);
}
