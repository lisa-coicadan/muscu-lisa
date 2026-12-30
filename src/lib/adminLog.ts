// Espace admin : journal d'une personne, découpé en visites. Module pur, sans React.
// Les actions viennent de la fonction SQL admin_person_log (90 jours au plus) : jamais de valeur ni de contenu.
import { SCREEN_LABELS, usageLabel } from './usageFeatures';

export interface LogEvent { at: string; name: string; detail: string | null; version: string | null }

/** Une visite : ses actions dans l'ordre où elles ont été faites. */
export interface LogVisit { start: string; end: string; version: string | null; events: LogEvent[] }

const MINUTE = 60_000;
/** Rouvrir l'app après ce temps sans action commence une nouvelle visite… */
export const NEW_VISIT_MS = 30 * MINUTE;
/** … et ce temps-là pendant une séance en cours, où l'on peut rester longtemps sans rien ouvrir. */
export const NEW_VISIT_IN_SESSION_MS = 180 * MINUTE;

const TABS: Record<string, string> = { calendrier: 'Calendrier', seance: 'Séance', stats: 'Stats', amis: 'Amis', moi: 'Moi' };

/** Ce que la personne a fait, en français : « Ouvre l’app », « Onglet Stats »… */
export function actionLabel(e: Pick<LogEvent, 'name' | 'detail'>): string {
  switch (e.name) {
    case 'app_open': return 'Ouvre l’app';
    case 'app_resume': return 'Revient dans l’app';
    case 'tab_view': return `Onglet ${TABS[e.detail ?? ''] ?? e.detail ?? ''}`.trim();
    case 'screen_view': return SCREEN_LABELS[e.detail ?? ''] ?? `Écran ${e.detail ?? ''}`.trim();
    case 'session_start': return 'Commence une séance';
    case 'session_saved': return 'Enregistre la séance';
    case 'session_draft': return 'Garde la séance en brouillon';
    case 'session_resume': return 'Reprend un brouillon';
    case 'session_abandon': return e.detail === 'draft_discard' ? 'Abandonne le brouillon' : 'Supprime la séance en cours';
    case 'cardio_capture': return 'Lit une capture de cardio';
    default: return usageLabel(e.name, e.detail);
  }
}

/** Découpe le journal en visites, la plus récente d'abord ; dans chaque visite, l'ordre réel des actions. */
export function toVisits(events: LogEvent[]): LogVisit[] {
  const visits: LogVisit[] = [];
  let inSession = false;
  for (const e of events) {
    const cur = visits[visits.length - 1];
    const gap = cur ? Date.parse(e.at) - Date.parse(cur.end) : Infinity;
    if (!cur || gap >= (inSession ? NEW_VISIT_IN_SESSION_MS : NEW_VISIT_MS)) {
      visits.push({ start: e.at, end: e.at, version: e.version, events: [e] });
      inSession = false;
    } else {
      cur.events.push(e); cur.end = e.at; cur.version = e.version ?? cur.version;
    }
    if (e.name === 'session_start' || e.name === 'session_resume') inSession = true;
    else if (e.name === 'session_saved' || e.name === 'session_abandon' || e.name === 'session_draft') inSession = false;
  }
  return visits.reverse();
}

/** Lecture de la réponse SQL ; null si la réponse n'a pas la forme attendue. */
export function parsePersonLog(raw: unknown): LogEvent[] | null {
  const events = (raw as { events?: unknown } | null)?.events;
  if (!Array.isArray(events)) return null;
  return (events as Record<string, unknown>[])
    .filter((e) => e && e.name && !Number.isNaN(Date.parse(String(e.at))))
    .map((e) => ({ at: String(e.at), name: String(e.name), detail: e.detail == null ? null : String(e.detail), version: e.version == null ? null : String(e.version) }));
}

/** Journal 100 % fictif, pour l'exemple. */
export function demoLog(now = Date.now()): LogEvent[] {
  const day = 24 * 60;
  const steps: [number, string, string | null][] = [
    [3 * day + 90, 'app_open', null], [3 * day + 89, 'tab_view', 'amis'], [3 * day + 88, 'feature_use', 'friend_like'],
    [day + 80, 'app_open', null], [day + 79, 'session_start', null], [day + 40, 'app_resume', null], [day + 12, 'session_saved', null],
    [day + 12, 'feature_use', 'warmup'], [day + 11, 'screen_view', 'summary'], [day + 9, 'tab_view', 'stats'], [day + 7, 'share_image', 'seance'],
  ];
  return steps.map(([min, name, detail]) => ({ at: new Date(now - min * MINUTE).toISOString(), name, detail, version: '2.43' }));
}
