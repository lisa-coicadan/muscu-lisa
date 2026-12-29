import type { AppData } from '../types';
import type { SyncResult } from './engine';
import { fingerprint } from './fingerprint';
import { computePlan, hasContent, settingsData } from './plan';
import { emptySyncState } from './syncState';

// Étape C du plan §13 : se déconnecter efface le téléphone. On ne l'autorise que si TOUT ce qui s'y trouve est
// relu identique dans le compte. Au moindre doute : rien n'est effacé, et on dit pourquoi.

export interface LeaveDeps {
  local: AppData;
  sync: (data: AppData) => Promise<SyncResult>;
  readLive: () => Promise<AppData | null>;
}

export type LeaveCheck = { ok: true } | { ok: false; message: string };

const NOT_SENT = 'Tout n’est pas encore dans ton compte : rien n’a été effacé. Vérifie ta connexion puis réessaie.';
const no = (message: string): LeaveCheck => ({ ok: false, message });
// Comparaison telle que le compte la stocke (JSON) : les champs « indéfinis » n'existent pas.
const print = (v: unknown) => fingerprint(JSON.parse(JSON.stringify(v ?? null)));

export async function checkAllSent({ local, sync, readLive }: LeaveDeps): Promise<LeaveCheck> {
  if (local.draftSession) return no('Une séance est en cours : termine-la ou annule-la d’abord. Rien n’a été effacé.');
  if (!hasContent(local) && !(local.bodyWeightLogs?.length)) return { ok: true };
  const plan = computePlan(local, emptySyncState(), new Date().toISOString());
  if (plan.duplicates.sessions.length + plan.duplicates.cardio.length + plan.invalid.sessions + plan.invalid.cardio > 0) {
    return no('Certaines séances ne peuvent pas être copiées dans ton compte : rien n’a été effacé. Préviens l’équipe de l’app.');
  }
  try {
    const r = await sync(local);
    if (r.status !== 'ok') return no(NOT_SENT);
    const cloud = await readLive();
    if (!cloud) return no(NOT_SENT);
    const all = (mine: { id: string }[] = [], theirs: { id: string }[] = []) => {
      const there = new Map(theirs.filter(Boolean).map((x) => [x.id, print(x)]));
      return mine.every((x) => there.get(x.id) === print(x));
    };
    const same = all(local.sessions, cloud.sessions) && all(local.cardioSessions, cloud.cardioSessions)
      && [print(settingsData(local)), r.settingsOnline].includes(print(settingsData(cloud)));
    // `settingsOnline` : mes réglages réunis avec ceux d'un autre appareil, exactement tels qu'envoyés.
    return same ? { ok: true } : no(NOT_SENT);
  } catch { return no(NOT_SENT); }
}
