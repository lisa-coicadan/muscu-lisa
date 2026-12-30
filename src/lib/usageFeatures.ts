// Journal d'usage, lot 3 : quelles fonctions de l'app servent vraiment. Lu dans la séance enregistrée elle-même
// (échauffement, dégressive, superset, test de 1RM, méthodes, RPE, forme, note…), donc aucun ajout dans l'écran Séance.
// Jamais de contenu : seulement l'identifiant fixe de la fonction. Module pur, sans React.
import type { SessionLog, WorkoutType } from './types';

/** Identifiants fixes des fonctions (détail de l'événement « feature_use »). */
export const FEATURE_LABELS: Record<string, string> = {
  warmup: 'Échauffement',
  dropset: 'Série dégressive',
  superset: 'Superset',
  test_1rm: 'Test de 1RM',
  method_531: 'Méthode 5/3/1',
  method_cluster: 'Méthode Cluster',
  method_emom: 'Méthode EMOM',
  amrap: 'Série AMRAP (max de reps)',
  timed: 'Exercice au temps',
  rpe: 'RPE noté',
  failed_set: 'Série ratée notée',
  feeling: 'Forme du jour',
  notes: 'Note de séance',
  caption: 'Texte pour les amis',
  deload: 'Séance en deload',
  rest_timer: 'Chrono de repos',
  advice: 'Conseil',
  export: 'Export de sauvegarde',
  import: 'Import de sauvegarde',
  weigh_in: 'Poids de corps noté',
  goal_change: 'Objectif de la semaine changé',
  cardio_saved: 'Séance de cardio',
  friend_like: 'J’aime (Amis)',
  friend_comment: 'Commentaire (Amis)',
  friend_request: 'Demande d’ami',
  friend_motivate: 'Message de motivation',
};

/** Écrans secondaires (détail de l'événement « screen_view »). */
export const SCREEN_LABELS: Record<string, string> = {
  summary: 'Récap de fin de séance',
  history: 'Historique d’un exercice',
  settings: 'Réglages de la séance',
  cardio: 'Saisie de cardio',
  testMaxSetup: 'Préparer un test de 1RM',
  session_detail: 'Détail d’une séance passée',
};

/** Fonctions utilisées pendant une séance enregistrée, chacune une seule fois. */
export function sessionFeatures(session: SessionLog, workoutTypes: WorkoutType[] = []): string[] {
  const out = new Set<string>();
  const done = (session.sets ?? []).filter((s) => s.completed || s.failed);
  if (done.some((s) => s.isWarmup)) out.add('warmup');
  if (done.some((s) => s.dropSetStage)) out.add('dropset');
  if (done.some((s) => s.supersetGroupId)) out.add('superset');
  if (done.some((s) => s.isTestMax)) out.add('test_1rm');
  if (done.some((s) => s.amrap)) out.add('amrap');
  if (done.some((s) => s.timed)) out.add('timed');
  if (done.some((s) => s.failed)) out.add('failed_set');
  if (done.some((s) => s.rpe != null) || Object.keys(session.exerciseDifficulty ?? {}).length > 0) out.add('rpe');
  const type = workoutTypes.find((t) => t.id === session.workoutTypeId);
  const names = new Set(done.map((s) => s.exerciseName));
  for (const ex of type?.exercises ?? []) {
    if (ex.method && names.has(ex.name)) out.add(ex.method.type === 'emom' ? 'method_emom' : ex.method.type === 'cluster' ? 'method_cluster' : 'method_531');
  }
  if (session.feeling) out.add('feeling');
  if (session.notes?.trim()) out.add('notes');
  if (session.friendCaption?.trim()) out.add('caption');
  if (session.isDeload) out.add('deload');
  return [...out];
}

/** Modèles d'image de l'écran Partager (détail de « share_image » et « copy_image »). */
export const SHARE_LABELS: Record<string, string> = {
  muscles: 'Muscles', cardio: 'Cardio', seance: 'Séance', chiffres: 'Chiffres', record: 'Record', niveau: 'Record et niveau', semaine: 'Semaine', annee: 'Année', mois: '12 mois', neon: 'Néon',
};
const shareLabel = (name: string, detail: string | null) =>
  `${name === 'copy_image' ? 'Copie d’image' : 'Partage d’image'}${detail ? ` (${SHARE_LABELS[detail] ?? detail})` : ''}`;
export const isShareEvent = (name: string): boolean => name === 'share_image' || name === 'copy_image';

/** Libellé lisible d'un événement du journal (pour l'Espace admin). */
export function usageLabel(name: string, detail: string | null): string {
  if (name === 'feature_use' && detail) return FEATURE_LABELS[detail] ?? detail;
  if (name === 'screen_view' && detail) return `Écran : ${SCREEN_LABELS[detail] ?? detail}`;
  if (isShareEvent(name)) return shareLabel(name, detail);
  if (name === 'mode_change') return `Changement de mode${detail ? ` (${detail === 'simple' ? 'Simple' : 'Complet'})` : ''}`;
  return detail ? `${name} ${detail}` : name;
}
