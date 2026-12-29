import { getSharedAccountService, hasStoredAccountSession } from './cloudSync/sharedService';
import type { ErrorReport } from './cloudSync/account';

// Journal des erreurs : quand l'app plante chez quelqu'un qui a un compte, le message technique
// part dans la base pour que Lisa puisse l'aider (texte « Données personnelles » : TEAM_SEES dans cloudSync/account.ts).
// Jamais de contenu de séance. Sans compte, rien n'est envoyé. Un échec d'envoi est ignoré sans bruit.

const MAX_PER_VISIT = 10;
// Bruit sans conséquence, pas un vrai plantage.
const IGNORED = [/ResizeObserver loop/i, /^Script error\.?$/i, /Load failed$/i, /Failed to fetch/i, /NetworkError/i, /AbortError/i];

export interface ErrorLogDeps {
  hasAccount: () => boolean;
  send: (r: ErrorReport) => Promise<unknown>;
  userAgent?: string;
}

const defaultDeps = (): ErrorLogDeps => ({
  hasAccount: () => hasStoredAccountSession(),
  send: async (r) => getSharedAccountService()?.reportError(r),
  userAgent: typeof navigator === 'undefined' ? undefined : navigator.userAgent,
});

export function toReport(reason: unknown): ErrorReport | null {
  let message = '';
  let stack: string | undefined;
  if (reason instanceof Error) { message = `${reason.name}: ${reason.message}`; stack = reason.stack; }
  else if (typeof reason === 'string') message = reason;
  else if (reason && typeof (reason as { message?: unknown }).message === 'string') message = String((reason as { message: string }).message);
  message = message.trim();
  if (!message || IGNORED.some((re) => re.test(message))) return null;
  return { message, stack };
}

/** Branche la capture des erreurs. Renvoie une fonction qui débranche (utile aux tests). */
export function startErrorLog(deps: ErrorLogDeps = defaultDeps(), target: Window | undefined = typeof window === 'undefined' ? undefined : window): () => void {
  if (!target) return () => {};
  const seen = new Set<string>();
  let sent = 0;
  const handle = (reason: unknown) => {
    try {
      const report = toReport(reason);
      if (!report || sent >= MAX_PER_VISIT || seen.has(report.message)) return;
      if (!deps.hasAccount()) return;
      seen.add(report.message); sent++;
      void Promise.resolve(deps.send({ ...report, userAgent: deps.userAgent })).catch(() => {});
    } catch { /* le journal ne doit jamais gêner l'app */ }
  };
  const onError = (e: ErrorEvent) => handle(e.error ?? e.message);
  const onRejection = (e: PromiseRejectionEvent) => handle(e.reason);
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  return () => { target.removeEventListener('error', onError); target.removeEventListener('unhandledrejection', onRejection); };
}
