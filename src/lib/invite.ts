// Lien d'invitation « /invitation/<code> » : gardé sur ce téléphone jusqu'à ce que la personne ait un compte.
// iPhone : l'app ajoutée à l'écran d'accueil ne partage pas la mémoire de Safari. Le fichier d'installation est donc
// remplacé par un autre dont l'adresse de départ contient le code (vercel.json, vite.config.ts).
import { cloudAccountsAvailable, getSupabase } from '@/lib/cloudSync/client';
import { hasStoredAccountSession } from '@/lib/cloudSync/sharedService';

const KEY = 'invitation';
const USED = 'invitation-faite';
const PATH = /^\/invitation\/([a-z0-9]{8,40})\/?$/i;

export const inviteLink = (code: string, origin = window.location.origin) => `${origin}/invitation/${code}`;
export const INVITE_MESSAGE = 'Viens t’entraîner avec moi sur Muscu Lisa !';

/** Menu de partage de l'iPhone, pour ce lien seulement : une séance se partage toujours en image (useSessionShare). */
export const shareInvite = (url: string) => navigator.share({ text: INVITE_MESSAGE, url });

const get = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const set = (key: string, value: string | null) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* stockage plein ou fermé */ } };

/** Le code en attente, et si la personne a déjà dit oui (en créant son compte ou en se connectant depuis l'accueil). */
export function pendingInvite(): { code: string; agreed: boolean } | null {
  const [code, agreed] = (get(KEY) ?? '').split(':');
  return code ? { code, agreed: agreed === 'oui' } : null;
}
export function agreeToInvite() { const p = pendingInvite(); if (p) set(KEY, `${p.code}:oui`); }
/** Terminé, refusé ou lien périmé : le même lien rouvert ne redemande rien. */
export function closeInvite() { const p = pendingInvite(); if (p) { set(USED, p.code); set(KEY, null); } }

/** Au démarrage, avant l'affichage : retient le code et remet l'adresse normale. */
export function captureInvite(loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location) {
  const code = PATH.exec(loc.pathname)?.[1];
  if (code) {
    if (get(USED) !== code && pendingInvite()?.code !== code) set(KEY, code);
    window.history.replaceState(window.history.state, '', `/${loc.search}${loc.hash}`);
  }
  const waiting = pendingInvite();
  if (waiting) document.querySelector('link[rel="manifest"]')?.setAttribute('href', `/invitation/${waiting.code}/app.webmanifest`);
}

export interface Inviter { name: string; icon?: string; iconColor?: string }
export async function readInviter(code: string): Promise<Inviter | null> {
  if (!cloudAccountsAvailable()) return null;
  const { data, error } = await (await getSupabase()).rpc('invite_from', { invite: code });
  if (error) throw error;
  const row = (data as { pseudo: string; icon: string | null; icon_color: string | null }[] | null)?.[0];
  return row ? { name: row.pseudo, icon: row.icon ?? undefined, iconColor: row.icon_color ?? undefined } : null;
}

let accepting: Promise<boolean> | null = null;
/** Devient ami avec la personne qui a invité. Faux tant qu'il n'y a pas de compte connecté : on réessaiera. */
export function acceptInvite(): Promise<boolean> {
  accepting ??= (async () => {
    const p = pendingInvite();
    if (!p || !cloudAccountsAvailable() || !hasStoredAccountSession()) return false;
    const c = await getSupabase();
    if (!(await c.auth.getSession()).data.session) return false;
    const { data: host, error } = await c.rpc('accept_invite', { invite: p.code });
    if (error) throw error;
    closeInvite();
    if (host) void c.functions.invoke('notify', { body: { kind: 'friend', to: host } }).catch(() => {});
    return !!host;
  })().finally(() => { accepting = null; });
  return accepting;
}
