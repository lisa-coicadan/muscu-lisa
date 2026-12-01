import { SessionLog } from './types';

// Les séances qui précèdent `session`, la plus récente d'abord : date de la séance, puis heure
// de début le même jour. Une séance ne se compare qu'à ce qui existait avant elle, même si une
// autre, plus ancienne, a été saisie après coup.
export function sessionsBefore<T extends Pick<SessionLog, 'id' | 'date' | 'startTime'>>(
  sessions: T[],
  session: Pick<SessionLog, 'id' | 'date' | 'startTime'>,
): T[] {
  return sessions
    .filter(s => s.id !== session.id
      && (s.date < session.date || (s.date === session.date && s.startTime < session.startTime)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.startTime - a.startTime);
}
