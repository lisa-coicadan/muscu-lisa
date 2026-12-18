// Choix des notifications d'un compte, gardés sur ce téléphone. Tout est activé au départ.
export const NOTIF_KINDS = [
  ['requests', 'Demandes d’ami'],
  ['likes', 'J’aime sur mes séances'],
  ['comments', 'Commentaires'],
  ['motivation', 'Messages de motivation'],
] as const;
export type NotifKind = (typeof NOTIF_KINDS)[number][0];
export type NotifPrefs = Record<NotifKind, boolean>;

const KEY = 'notif-prefs';

export function readNotifPrefs(): NotifPrefs {
  const all = Object.fromEntries(NOTIF_KINDS.map(([k]) => [k, true])) as NotifPrefs;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<NotifPrefs>;
    for (const [k] of NOTIF_KINDS) if (saved[k] === false) all[k] = false;
  } catch { /* choix illisibles : tout reste activé */ }
  return all;
}

export function writeNotifPref(kind: NotifKind, on: boolean): NotifPrefs {
  const next = { ...readNotifPrefs(), [kind]: on };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* stockage plein */ }
  return next;
}
