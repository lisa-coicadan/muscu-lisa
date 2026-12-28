// Smith : le poids de la barre vide change d'une salle à l'autre. On la compte toujours 10 kg, pour que les charges se comparent.
import type { SessionLog } from './types';
import { resolveSetVariant, splitEquipmentVariant } from './exerciseNormalize';

export const SMITH_HINT = 'Compte 10 kg pour la barre vide, pour comparer à égalité';
const HINT_TIMES = 3;
/** Les séances d'avant le rappel ne comptent pas : personne ne l'avait encore vu. */
const SINCE = '2026-12-28';

const onSmith = (s: Parameters<typeof resolveSetVariant>[0]) => /guid[ée]e|multipower/i.test(s.exerciseName) || /smith/i.test(resolveSetVariant({ ...s, otherMachine: undefined }).equipmentLabel ?? '');

/** Le rappel s'affiche les 3 premières fois (depuis son arrivée) qu'on fait cet exercice à la Smith. */
export function showSmithHint(set: Parameters<typeof resolveSetVariant>[0], sessions: SessionLog[]): boolean {
  if (!onSmith(set)) return false;
  const base = splitEquipmentVariant(set.exerciseName).base;
  let times = 0;
  for (const session of sessions) {
    if (session.date >= SINCE && session.sets.some((s) => s.completed && onSmith(s) && splitEquipmentVariant(s.exerciseName).base === base) && ++times >= HINT_TIMES) return false;
  }
  return true;
}
