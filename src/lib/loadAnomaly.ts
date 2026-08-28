import { LowLoadReason, SessionLog } from './types';
import { resolveSetVariantName } from './exerciseNormalize';
import { computeBodyweightAdjustedE1RM } from './tonnage';

// Baisse (%) sous la baseline qui déclenche le bandeau "charge basse" dans WorkoutTab.
// Réglé volontairement bas : un faux positif ne coûte qu'un tap sur "Non, c'est normal",
// alors qu'une vraie baisse manquée (fatigue/blessure non détectée) n'a aucun rattrapage
// automatique. Ajustable ici si l'usage réel montre que c'est trop sensible.
export const LOW_LOAD_DROP_THRESHOLD_PERCENT = 8;
// Nombre de séances récentes (hors deload) prises en compte pour la baseline.
export const LOW_LOAD_BASELINE_LOOKBACK_SESSIONS = 6;
// Une seule séance qualifiante suffit déjà à établir une baseline — pas besoin d'un gros
// historique pour que la détection se déclenche.
export const LOW_LOAD_MIN_BASELINE_SESSIONS = 1;

export const LOW_LOAD_REASON_LABELS: Record<LowLoadReason, string> = {
  equipment: 'Matériel ou salle différente',
  fatigue: 'Fatigue',
  injury: 'Blessure',
};

export interface LowLoadCheckResult {
  isLow: boolean;
  baselineE1rm?: number;
  dropPercent?: number; // arrondi à 1 décimale, présent seulement si isLow
}

export function detectLowLoad(params: {
  candidateE1rm: number;
  variantName: string; // resolveSetVariantName(set) du set candidat
  isCurrentSessionDeload: boolean;
  pastSessions: Pick<SessionLog, 'date' | 'isDeload' | 'sets'>[];
  bodyWeightAt: (date: string) => number | undefined;
}): LowLoadCheckResult {
  if (params.isCurrentSessionDeload) return { isLow: false };

  const sorted = [...params.pastSessions].sort((a, b) => b.date.localeCompare(a.date));
  const perSessionBest: number[] = [];
  for (const session of sorted) {
    if (session.isDeload) continue; // charge réduite intentionnelle, jamais comparable
    const bw = params.bodyWeightAt(session.date);
    let best: number | undefined;
    for (const s of session.sets) {
      if (!s.completed || s.failed || s.isWarmup || s.reps <= 0) continue;
      if (resolveSetVariantName(s) !== params.variantName) continue;
      const e1 = computeBodyweightAdjustedE1RM(s, bw);
      if (best === undefined || e1 > best) best = e1;
    }
    if (best !== undefined) perSessionBest.push(best);
    if (perSessionBest.length >= LOW_LOAD_BASELINE_LOOKBACK_SESSIONS) break;
  }

  if (perSessionBest.length < LOW_LOAD_MIN_BASELINE_SESSIONS) return { isLow: false };
  const baseline = Math.max(...perSessionBest);
  if (baseline <= 0) return { isLow: false };

  const dropPercent = Math.round((1 - params.candidateE1rm / baseline) * 1000) / 10;
  const isLow = params.candidateE1rm < baseline * (1 - LOW_LOAD_DROP_THRESHOLD_PERCENT / 100);
  return isLow ? { isLow: true, baselineE1rm: baseline, dropPercent } : { isLow: false, baselineE1rm: baseline };
}
