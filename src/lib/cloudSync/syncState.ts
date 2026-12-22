import type { SyncState, SyncStateStore } from './types';

// Clé SÉPARÉE de celle des données de l'app (plan §5.1.3) : l'état de l'envoi ne touche jamais aux données.
export const SYNC_STATE_KEY = 'fitness-tracker-cloud-sync';

export function emptySyncState(): SyncState {
  return { version: 1, sessions: {}, cardio: {} };
}

const isRecordOfStrings = (v: unknown): v is Record<string, string> =>
  !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v as object).every((x) => typeof x === 'string');

/** Lecture tolérante : tout ce qui n'est pas reconnu repart d'un état vide (l'envoi est idempotent, donc sans danger). */
export function parseSyncState(raw: string | null): SyncState {
  if (!raw) return emptySyncState();
  try {
    const p = JSON.parse(raw);
    if (!p || p.version !== 1 || !isRecordOfStrings(p.sessions) || !isRecordOfStrings(p.cardio)) return emptySyncState();
    return {
      version: 1,
      sessions: p.sessions,
      cardio: p.cardio,
      settings: typeof p.settings === 'string' ? p.settings : undefined,
      ...(p.settingsBase && typeof p.settingsBase === 'object' && !Array.isArray(p.settingsBase) ? { settingsBase: p.settingsBase } : {}),
      ...(typeof p.settingsOnline === 'string' ? { settingsOnline: p.settingsOnline } : {}),
      lastSuccessAt: typeof p.lastSuccessAt === 'string' ? p.lastSuccessAt : undefined,
    };
  } catch {
    return emptySyncState();
  }
}

/** Un état par compte : si une autre personne se connecte sur le même téléphone, elle repart d'un état vide. */
export const syncStateKeyFor = (userId: string) => `${SYNC_STATE_KEY}-${userId}`;

/** Le stockage du navigateur, s'il existe (absent hors navigateur). Seul fichier du dossier qui y touche. */
export const browserStorage = (): Pick<Storage, 'getItem' | 'setItem'> | undefined => (typeof localStorage !== 'undefined' ? localStorage : undefined);

export function createLocalStorageStateStore(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = browserStorage(), key: string = SYNC_STATE_KEY): SyncStateStore {
  return {
    load: () => {
      try { return storage ? parseSyncState(storage.getItem(key)) : emptySyncState(); } catch { return emptySyncState(); }
    },
    save: (state) => {
      // Un échec d'écriture (quota…) ne doit jamais gêner l'app : au pire on renverra des lignes déjà envoyées.
      try { storage?.setItem(key, JSON.stringify(state)); } catch { /* ignoré */ }
    },
  };
}

/** Pour les tests et l'écran de compte : un store en mémoire. */
export function createMemoryStateStore(initial: SyncState = emptySyncState()): SyncStateStore & { current: SyncState } {
  const store = { current: initial, load: () => store.current, save: (s: SyncState) => { store.current = s; } };
  return store;
}

/** Copie des données du téléphone mise de côté juste avant que le compte les remplace (une seule, la dernière). */
export const BEFORE_ACCOUNT_KEY = 'fitness-tracker-before-account';
export function keepCopyBeforeAccount(data: unknown, storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = browserStorage(), nowIso = new Date().toISOString()): boolean {
  try { if (!storage) return false; storage.setItem(BEFORE_ACCOUNT_KEY, JSON.stringify({ savedAt: nowIso, data })); return true; } catch { return false; }
}

/**
 * Les données de ce téléphone viennent-elles du compte de quelqu'un d'autre ? Vrai si un autre compte y a déjà
 * envoyé ses séances, et celui-ci jamais. La mémoire d'envoi disparaît à la déconnexion et à la réinitialisation.
 */
export function belongsToAnotherAccount(userId: string, storage: Partial<Pick<Storage, 'getItem' | 'key' | 'length'>> | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined): boolean {
  try {
    if (!storage?.key || !storage.getItem) return false;
    const synced = (key: string) => !!parseSyncState(storage.getItem!(key)).lastSuccessAt;
    if (synced(syncStateKeyFor(userId))) return false;
    for (let i = 0; i < (storage.length ?? 0); i++) {
      const k = storage.key(i);
      if (k?.startsWith(`${SYNC_STATE_KEY}-`) && synced(k)) return true;
    }
  } catch { /* stockage indisponible */ }
  return false;
}

/** Ce téléphone a-t-il déjà envoyé vers un compte (et pas été effacé depuis) ? Sert à dire « reconnecte-toi ». */
export function hasSyncedBefore(storage: Storage | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined): boolean {
  try {
    for (let i = 0; i < (storage?.length ?? 0); i++) {
      const k = storage!.key(i);
      if (k?.startsWith(`${SYNC_STATE_KEY}-`) && parseSyncState(storage!.getItem(k)).lastSuccessAt) return true;
    }
  } catch { /* stockage indisponible */ }
  return false;
}
