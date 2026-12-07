// Objectif du mois, déduit des objectifs de la semaine (muscu + cardio), arrondi vers le bas.
export function monthGoal(weekly: number, cardioWeekly: number, year: number, month: number): number {
  const days = new Date(year, month + 1, 0).getDate();
  return Math.floor(((weekly + cardioWeekly) * days) / 7);
}
