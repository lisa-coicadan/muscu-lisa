// Tri des activités lues chez Garmin. Aucun accès réseau ici : testé dans src/lib/garmin.test.ts.
export interface GarminRun { id: string; date: string; durationMinutes: number; distanceKm?: number; avgHr?: number; maxHr?: number }

type Raw = { activityId?: number | string; startTimeLocal?: string; activityType?: { typeKey?: string }; duration?: number; distance?: number; averageHR?: number; maxHR?: number };

const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** Les courses à pied seulement (route, tapis, sentier, piste…), avec une vraie durée. */
export function toRuns(answer: unknown): GarminRun[] {
  const list: unknown = Array.isArray(answer) ? answer : (answer as { activityList?: unknown } | null)?.activityList;
  if (!Array.isArray(list)) return [];
  return (list as (Raw | null)[]).flatMap((a) => {
    const date = String(a?.startTimeLocal ?? '').slice(0, 10);
    if (!a?.activityId || !/running|_run$/.test(String(a.activityType?.typeKey ?? '')) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !positive(a.duration)) return [];
    return [{
      id: `garmin-${a.activityId}`,
      date,
      durationMinutes: Math.round(a.duration) / 60,
      ...(positive(a.distance) ? { distanceKm: Math.round(a.distance / 10) / 100 } : {}),
      ...(positive(a.averageHR) ? { avgHr: Math.round(a.averageHR) } : {}),
      ...(positive(a.maxHR) ? { maxHr: Math.round(a.maxHR) } : {}),
    }];
  });
}
