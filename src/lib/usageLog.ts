import { getSharedAccountService, hasStoredAccountSession } from './cloudSync/sharedService';
import type { UsageEvent } from './cloudSync/account';

// Journal d'usage : quels écrans et quelles fonctions sont utilisés, pour que Lisa repère les habitudes
// et améliore l'appli (texte « Données personnelles » : TEAM_SEES dans cloudSync/account.ts).
// Jamais de contenu de séance : un nom court et, au plus, un détail court (ex. le nom de l'onglet).
// Sans compte, en mode démo ou hors réseau : rien n'est envoyé, et un échec ne gêne jamais l'app.

const FLUSH_AFTER_MS = 5000;
const MAX_BUFFER = 20;

export interface UsageLogDeps {
  hasAccount: () => boolean;
  send: (events: UsageEvent[]) => Promise<unknown>;
}

const defaultDeps: UsageLogDeps = {
  hasAccount: () => hasStoredAccountSession(),
  send: async (events) => getSharedAccountService()?.trackEvents?.(events),
};

export function createUsageLog(deps: UsageLogDeps = defaultDeps) {
  let buffer: UsageEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let enabled = true;

  const flush = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (buffer.length === 0) return;
    const batch = buffer; buffer = [];
    try { void Promise.resolve(deps.send(batch)).catch(() => {}); } catch { /* le journal ne doit jamais gêner l'app */ }
  };

  const track = (name: string, detail?: string) => {
    try {
      if (!enabled || !deps.hasAccount()) return;
      buffer.push(detail ? { name, detail } : { name });
      if (buffer.length >= MAX_BUFFER) flush();
      else if (!timer) timer = setTimeout(flush, FLUSH_AFTER_MS);
    } catch { /* idem */ }
  };

  /** Mode démo : jeu de données fictif, rien ne part. */
  const setEnabled = (value: boolean) => { enabled = value; if (!value) { buffer = []; if (timer) { clearTimeout(timer); timer = null; } } };

  return { track, flush, setEnabled };
}

const shared = createUsageLog();
export const trackUsage = shared.track;
export const flushUsage = shared.flush;
export const setUsageLogEnabled = shared.setEnabled;

/** Une seule fois par lancement de l'app (ex. le chrono de repos, qui sert à chaque série). */
const once = new Set<string>();
export function trackUsageOnce(name: string, detail?: string) {
  const key = `${name}|${detail ?? ''}`;
  if (once.has(key)) return;
  once.add(key);
  trackUsage(name, detail);
}

/** Au-delà de ce temps en arrière-plan, revenir dans l'app compte comme une ouverture (« app_resume »). */
export const RESUME_AFTER_MS = 60_000;

/**
 * Envoie ce qui reste quand l'appli passe en arrière-plan (sinon l'ouverture serait perdue), et note un retour
 * dans l'app après au moins une minute ailleurs : sur iPhone, une PWA rouverte depuis l'arrière-plan ne relance
 * pas l'app, donc sans cela ces ouvertures n'étaient pas comptées.
 */
export function startUsageLog(target: Document | undefined = typeof document === 'undefined' ? undefined : document, now: () => number = Date.now): () => void {
  if (!target) return () => {};
  let hiddenAt: number | null = null;
  const onChange = () => {
    if (target.visibilityState === 'hidden') { hiddenAt = now(); flushUsage(); return; }
    if (hiddenAt != null && now() - hiddenAt >= RESUME_AFTER_MS) trackUsage('app_resume');
    hiddenAt = null;
  };
  target.addEventListener('visibilitychange', onChange);
  return () => target.removeEventListener('visibilitychange', onChange);
}
