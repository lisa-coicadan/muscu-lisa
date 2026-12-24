import type { AppData } from './types';
import { savedAutoRest } from './sessionDock';
import { savedPins } from './social/pinChoice';
import { savedCorner } from './timerCorner';

/** Épingles du profil, chrono automatique et place du chrono n'étaient gardés que sur ce téléphone : ils rejoignent
 *  les données, donc le compte. Appelé une fois le compte lu, jamais avant : une vieille valeur du téléphone passerait devant celle du compte. */
export function adoptDevicePrefs(data: AppData): AppData {
  const found: Partial<AppData> = {};
  const pins = savedPins(), rest = savedAutoRest(), corner = savedCorner();
  if (data.profilePins === undefined && pins) found.profilePins = pins;
  if (data.autoRest === undefined && rest !== undefined) found.autoRest = rest;
  if (data.timerCorner === undefined && corner) found.timerCorner = corner;
  return Object.keys(found).length ? { ...data, ...found } : data;
}
