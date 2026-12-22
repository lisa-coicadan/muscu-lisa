// Contenu de l'image partagée d'une séance. Une seule recette pour tous les boutons
// « Partager » (fin de séance et séance déjà enregistrée) : la même séance donne la même image.
import type { BodyWeightLog, SessionLog, SetLog, WorkoutType } from './types';
import { FREE_SESSION, isFreeSession } from './freeSession';
import { sessionsBefore } from './sessionOrder';
import { countSeries, sessionMethodOf } from './seriesCount';
import { buildShareCard, ShareCardData } from './shareCard';
import { fairPair } from './otherMachine';
import { computeBodyweightAdjustedE1RM, computeSessionTonnage, resolveBodyWeightAtDate } from './tonnage';

export interface SessionShareInput {
  session: SessionLog;
  /** Toutes les séances connues ; seules celles d'avant `session` servent aux comparaisons. */
  sessions: SessionLog[];
  workoutTypes: WorkoutType[];
  bodyWeightLogs?: BodyWeightLog[];
  simple: boolean;
}

const isSpecial = (s: SessionLog) => !!s.isDeload || s.sets.some(x => x.isTestMax);

export function sessionShareCard({ session, sessions, workoutTypes, bodyWeightLogs, simple }: SessionShareInput): ShareCardData {
  const bodyWeight = resolveBodyWeightAtDate(bodyWeightLogs, session.date);
  const earlierSessions = sessionsBefore(sessions, session);
  const totalVolume = computeSessionTonnage(session.sets, bodyWeight);

  const groups: Record<string, SetLog[]> = {};
  session.sets.filter(s => s.completed).forEach(s => { (groups[s.exerciseName] ||= []).push(s); });

  // Une séance libre ne se compare à aucune autre. Un deload ou un test de PR non plus, et on ne
  // se compare pas à eux : même règle que l'écran de fin de séance (SessionSummary).
  const last = isFreeSession(session) || isSpecial(session)
    ? undefined
    : earlierSessions.find(s => s.workoutTypeId === session.workoutTypeId && !isSpecial(s));
  const [now, then] = fairPair(session.sets, last?.sets ?? []);
  const nowVolume = computeSessionTonnage(now, bodyWeight);
  const lastVolume = last ? computeSessionTonnage(then, resolveBodyWeightAtDate(bodyWeightLogs, last.date)) : 0;

  return buildShareCard({
    session,
    dateLabel: new Date(session.date + 'T00:00:00').toLocaleDateString('fr-FR', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
    }),
    groupedExercises: Object.entries(groups),
    earlierSessions,
    totalVolume,
    volDiff: lastVolume > 0 ? ((nowVolume - lastVolume) / lastVolume) * 100 : null,
    e1rm: set => computeBodyweightAdjustedE1RM(set, bodyWeight),
    setCount: countSeries(session.sets, sessionMethodOf(workoutTypes, session.methodSettings)),
    simple,
  });
}

export function sessionShareColor(session: SessionLog, workoutTypes: WorkoutType[]): string {
  if (isFreeSession(session)) return FREE_SESSION.color;
  return workoutTypes.find(w => w.id === session.workoutTypeId)?.color || '189 94% 55%';
}
