/** La date du jour à l'heure du téléphone. `toISOString()` donne l'heure de Londres : entre minuit et 1 h (2 h en été), c'était encore la veille. */
export const todayIso = (now: Date = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/** Le même jour, pour les calculs faits en UTC pur (deload, rappel de pesée) : midi UTC du jour du téléphone. */
export const todayUtc = (now: Date = new Date()): Date => new Date(`${todayIso(now)}T12:00:00Z`);
