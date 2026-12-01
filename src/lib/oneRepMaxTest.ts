import { roundWeightSmart } from './weightRounding';

// A dedicated PR-testing ramp (see item 5 of the personalization roadmap conversation) —
// distinct from the normal 5/3/1 week sets, which are volume/intensity work, not a true-max
// attempt. Percentages/reps/RPE targets are a coach-supplied protocol; deliberately excludes
// rest-time guidance and general advice per her instruction — only the load progression and
// the RPE-driven adjustments she asked for (per-stage RPE, success/failure, adapt next load).
export interface RampStage {
  key: string;
  label: string;
  percentage: number; // fraction of the targeted 1RM
  reps: number;
}

export const RAMP_STAGES: RampStage[] = [
  { key: 'mobilisation', label: 'Mobilisation', percentage: 0.35, reps: 9 },
  { key: 'activation', label: 'Activation', percentage: 0.5, reps: 5 },
  { key: 'montee', label: 'Montée en charge', percentage: 0.6, reps: 3 },
  { key: 'alerte', label: 'Alerte nerveuse', percentage: 0.7, reps: 2 },
  { key: 'dernier', label: 'Dernier échauffement', percentage: 0.8, reps: 1 },
  { key: 'ouverture', label: 'Ouverture', percentage: 0.9, reps: 1 },
  { key: 'pr', label: 'Le PR', percentage: 1.0, reps: 1 },
];

export interface RampSetPlan {
  key: string;
  label: string;
  weight: number;
  reps: number;
}

export function generateRampPlan(targetOneRepMax: number): RampSetPlan[] {
  if (targetOneRepMax <= 0) return [];
  return RAMP_STAGES.map(s => ({
    key: s.key,
    label: s.label,
    weight: roundWeightSmart(targetOneRepMax * s.percentage),
    reps: s.reps,
  }));
}

// Rampe d'un test au poids du corps strict (cible 0) ou assisté (cible négative) : les
// pourcentages s'appliquent à la charge réellement soulevée (`bodyLoadKg`, la part du poids du
// corps, plus la cible), puis sont reconvertis en assistance, qui diminue de palier en palier.
// Sans pesée connue, ou si la cible ne laisse rien à soulever : 2,5 kg d'assistance en moins
// à chaque palier. Aucun palier ne dépasse la cible.
export function generateAssistedRampPlan(target: number, bodyLoadKg?: number): RampSetPlan[] {
  if (target > 0) return [];
  const total = bodyLoadKg !== undefined ? bodyLoadKg + target : 0;
  return RAMP_STAGES.map((s, i) => {
    let weight = target - 2.5 * (RAMP_STAGES.length - 1 - i);
    if (s.percentage === 1) weight = target;
    else if (total > 0) weight = Math.min(target, 0 - roundWeightSmart(bodyLoadKg! - total * s.percentage));
    return { key: s.key, label: s.label, weight, reps: s.reps };
  });
}

// A bonus attempt beyond the planned 100% PR stage, offered only when "Ouverture" (90%)
// felt easy — 102-105% per the coach protocol, using the low end (102%) since the
// "Ouverture" RPE already decided the 100% target was worth pushing on.
export function generateBonusStage(targetOneRepMax: number): RampSetPlan {
  return { key: 'bonus', label: 'Tentative bonus', weight: roundWeightSmart(targetOneRepMax * 1.02), reps: 1 };
}

// Guidance shown right after rating RPE on the "Ouverture" (90%) stage — purely a
// suggestion, the actual 100% weight stays freely editable.
export function getOuvertureGuidance(rpe: number): string | null {
  if (rpe <= 8) {
    return 'Ça monte facile — tu peux viser plus haut pour ton 100% (+2,5 à +5%), ou garder ton objectif et prévoir une tentative bonus ensuite.';
  }
  if (rpe >= 9.5) {
    return 'C\'est lourd — ajuste ton 100% à la baisse, ou vise ton ancien record pour sécuriser une barre solide plutôt que de risquer l\'échec.';
  }
  return null;
}

// Numéro de série de la tentative allégée proposée après un échec : un cran après la
// tentative bonus (RAMP_STAGES.length + 1), sans champ de données supplémentaire.
export const FALLBACK_SET_NUMBER = RAMP_STAGES.length + 2;

// Plus petit saut de charge réaliste à ce niveau (mêmes paliers que roundWeightSmart).
const gymStep = (weight: number): number => (weight < 15 && weight > 0 ? 0.5 : weight < 40 && weight > 0 ? 1 : weight < 100 ? 2.5 : 5);

// La tentative allégée du protocole : 4 % sous la charge ratée (le milieu des « 3 à 5 % »),
// arrondie au palier de la salle et toujours strictement en dessous. Au poids du corps ou en
// assisté (charge nulle ou négative), alléger veut dire ajouter 2,5 kg d'assistance.
// Elle doit apporter quelque chose : jamais une charge déjà réussie pendant ce test
// (`bestSuccess`) ni en dessous. Sans charge libre entre les deux, null : rien à proposer.
export function generateFallbackStage(failedWeight: number, bestSuccess?: number): RampSetPlan | null {
  let weight = failedWeight - 2.5;
  if (failedWeight > 0) {
    weight = roundWeightSmart(failedWeight * 0.96);
    if (weight >= failedWeight) weight = Math.max(0, failedWeight - gymStep(failedWeight));
  }
  if (bestSuccess !== undefined && weight <= bestSuccess) {
    // Pour se glisser entre les deux, 2,5 kg au plus, même au-delà de 100 kg.
    const step = Math.min(gymStep(failedWeight), 2.5);
    weight = (Math.floor(bestSuccess / step) + 1) * step;
    if (weight >= failedWeight) return null;
  }
  return { key: 'fallback', label: 'Tentative allégée', weight, reps: 1 };
}

// Après une tentative maximale réussie : environ 2 % de plus (le bas des « 102 à 105 % » du
// protocole), arrondi au palier de la salle et toujours strictement au-dessus de la charge
// réussie. Au poids du corps ou en assisté, charger veut dire ajouter 2,5 kg.
export function generateHeavierStage(succeededWeight: number): RampSetPlan {
  let weight = succeededWeight + 2.5;
  if (succeededWeight > 0) {
    weight = roundWeightSmart(succeededWeight * 1.02);
    if (weight <= succeededWeight) {
      weight = succeededWeight + (succeededWeight < 15 ? 0.5 : succeededWeight < 40 ? 1 : succeededWeight < 100 ? 2.5 : 5);
    }
  }
  return { key: 'bonus', label: 'Tentative bonus', weight, reps: 1 };
}

// Guidance shown after marking the "Le PR" (or bonus) stage as failed — the coach protocol
// is explicit that a failed max attempt should never be retried in the same session. Une fois
// la tentative allégée elle-même ratée, il n'y a plus rien à proposer.
// Quand il n'y a plus rien à tenter (tentative allégée ratée, ou aucune charge entre la
// meilleure réussite et l'échec), on s'arrête sur ce qui a été réussi (`bestSuccess`).
export function getFailureGuidance(afterFallback = false, nothingBetween = false, bestSuccess?: string): string {
  if (afterFallback || nothingBetween) {
    return bestSuccess
      ? `Bravo, ${bestSuccess} réussis aujourd'hui ! Arrête-toi là et range les barres. 💪`
      : 'Échec — arrête-toi là : range les barres pour aujourd\'hui.';
  }
  return 'Échec — ne retente pas cette charge dans cette séance. Si c\'était de justesse, tu peux baisser de 3 à 5% pour valider une répétition propre puis t\'arrêter là. Sinon, range les barres pour aujourd\'hui.';
}
