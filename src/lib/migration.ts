// Changement d'adresse : de Lovable vers le domaine définitif. Les séances étant liées à
// l'adresse du site, l'ancienne app annonce le départ et propose l'export.

// L'UNIQUE interrupteur. À passer à `true` seulement quand elle dit « on valide la
// migration » (puis publier sur Lovable).
export const MIGRATION_NOTICE_ENABLED = false;
export const NEW_ADDRESS = 'muscu-lisa.fr';

// Aperçus avant activation, sur le serveur de développement seulement :
// ?apercu-migration (ancienne app) et ?apercu-installation (nouvelle adresse).
const previews = (search: string, dev: boolean, name: string) => dev && new URLSearchParams(search).has(name);

interface Place { hostname: string; search: string; dev: boolean }

export function shouldAnnounceMove({ enabled, hostname, search, dev }: Place & { enabled: boolean }): boolean {
  if (previews(search, dev, 'apercu-migration')) return true;
  return enabled && hostname.endsWith('.lovable.app');
}

// Sur iPhone, l'app installée a son propre stockage, distinct de Safari : importer dans
// Safari puis installer ferait perdre l'import de vue.
export function shouldAdviseHomeScreen(
  { hostname, search, dev, userAgent, standalone }: Place & { userAgent: string; standalone: boolean },
): boolean {
  if (previews(search, dev, 'apercu-installation')) return true;
  const onNewAddress = hostname === NEW_ADDRESS || hostname === `www.${NEW_ADDRESS}`;
  return onNewAddress && /iPhone|iPad|iPod/.test(userAgent) && !standalone;
}

// « Comment installer l'app » dans Réglages : sur iPhone, hors de l'app installée, quelle que soit
// l'adresse (le pop-up d'ouverture, lui, n'est que sur la nouvelle). Aperçu : ?apercu-installation.
export function canShowInstallHelp({ search, dev, userAgent, standalone }: Pick<Place, 'search' | 'dev'> & { userAgent: string; standalone: boolean }): boolean {
  if (previews(search, dev, 'apercu-installation')) return true;
  return /iPhone|iPad|iPod/.test(userAgent) && !standalone;
}

// Une séance interrompue (app fermée par iOS en plein entraînement) compte encore comme en
// cours pendant ce délai ; au-delà, le brouillon est considéré comme abandonné.
const DRAFT_STILL_RUNNING_MS = 6 * 60 * 60 * 1000;
export function hasRecentDraft(draft: { startTime: number } | undefined, now: number): boolean {
  return !!draft && now - draft.startTime < DRAFT_STILL_RUNNING_MS;
}

// L'écran de séance signale ici son état, pour que l'annonce ne le dérange jamais.
export const SESSION_START_EVENT = 'migration:session-start';
export const announceSessionStart = () => window.dispatchEvent(new Event(SESSION_START_EVENT));

let sessionInProgress = false;
const listeners = new Set<() => void>();
export const isSessionInProgress = () => sessionInProgress;
export function setSessionInProgress(value: boolean): void {
  if (value === sessionInProgress) return;
  sessionInProgress = value;
  listeners.forEach(listener => listener());
}
export function subscribeToSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
