import { describe, it, expect } from 'vitest';
import { calculatePaceMinPerKm, formatCardioDuration, formatSessionDuration, formatCardioDistance, formatKm, formatPace, compareCardioSession } from './cardio';

describe('calculatePaceMinPerKm', () => {
  it('computes minutes per km from duration and distance', () => {
    expect(calculatePaceMinPerKm(30, 5)).toBe(6);
    expect(calculatePaceMinPerKm(25.5, 5)).toBe(5.1);
  });

  it('returns null when distance is missing or zero', () => {
    expect(calculatePaceMinPerKm(30, undefined)).toBeNull();
    expect(calculatePaceMinPerKm(30, 0)).toBeNull();
  });

  it('returns null when duration is zero', () => {
    expect(calculatePaceMinPerKm(0, 5)).toBeNull();
  });

  it('returns null for negative duration or distance rather than a negative pace', () => {
    expect(calculatePaceMinPerKm(-30, 5)).toBeNull();
    expect(calculatePaceMinPerKm(30, -5)).toBeNull();
  });
});

describe('formatCardioDistance', () => {
  it('shows meters (rounded) for swimming, never km', () => {
    expect(formatCardioDistance(0.4, 'Natation')).toBe('400 m');
    expect(formatCardioDistance(1.2, 'Natation')).toBe('1200 m');
  });

  it('shows km for every other activity type', () => {
    expect(formatCardioDistance(5, 'Course à pied')).toBe('5 km');
    expect(formatCardioDistance(21.1, 'Vélo')).toBe('21,1 km');
  });

  it('rounds a km value to 2 decimals (e.g. an averaged distance)', () => {
    expect(formatCardioDistance(5.333333333333, 'Course à pied')).toBe('5,33 km');
    expect(formatKm(1234.5)).toBe('1\u00a0234,5 km');
    expect(formatKm(5.2)).toBe('5,2 km');
  });

  it('actually rounds (not truncates) a swim distance that lands mid-meter', () => {
    // 0.4567 * 1000 = 456.7 -> must round to 457, not floor/truncate to 456.
    expect(formatCardioDistance(0.4567, 'Natation')).toBe('457 m');
  });
});

describe('formatSessionDuration', () => {
  it('écrit une séance de muscu comme le cardio, « — » sans durée', () => {
    expect([45, 60, 81].map(formatSessionDuration)).toEqual(['45 min', '1h', '1h 21min']);
    expect(formatSessionDuration(undefined)).toBe('—');
    expect(formatSessionDuration(0)).toBe('—');
  });
});

describe('formatCardioDuration', () => {
  it('formats whole minutes without seconds', () => {
    expect(formatCardioDuration(25)).toBe('25 min');
  });

  it('formats minutes with seconds', () => {
    expect(formatCardioDuration(25.5)).toBe('25min30');
    expect(formatCardioDuration(25 + 5 / 60)).toBe('25min05');
  });

  it('formats a zero-duration session', () => {
    expect(formatCardioDuration(0)).toBe('0 min');
  });

  it('passe en heures et minutes dès 60 minutes (choix de Lisa)', () => {
    expect(formatCardioDuration(59)).toBe('59 min');
    expect(formatCardioDuration(60)).toBe('1h');
    expect(formatCardioDuration(72)).toBe('1h 12min');
    expect(formatCardioDuration(125)).toBe('2h 5min');
  });

  it('garde les secondes au-delà d’une heure', () => {
    expect(formatCardioDuration(72.5)).toBe('1h 12min30');
    expect(formatCardioDuration(60 + 5 / 60)).toBe('1h 0min05');
    // 59 min 59,9 s s'arrondit à l'heure pile, jamais « 60 min ».
    expect(formatCardioDuration(59.999)).toBe('1h');
  });
});

describe('formatPace', () => {
  it('formats pace as minutes and seconds per km', () => {
    expect(formatPace(6)).toBe('6min00/km');
    expect(formatPace(5.5)).toBe('5min30/km');
  });
});

describe('compareCardioSession', () => {
  it('reports no headline / all-null metrics with zero prior history', () => {
    const result = compareCardioSession({ durationMinutes: 30, distanceKm: 5 }, []);
    expect(result.headline).toBeNull();
    expect(result.distance?.last).toBeNull();
    expect(result.distance?.average).toBeNull();
    expect(result.duration.last).toBeNull();
  });

  it('prioritizes pace (speed) for the headline when it improved', () => {
    // Same duration, more distance → both pace and distance improve; pace wins the headline.
    const result = compareCardioSession(
      { durationMinutes: 30, distanceKm: 6 },
      [{ date: '2026-07-01', durationMinutes: 30, distanceKm: 5 }]
    );
    expect(result.headline).toEqual({ metric: 'pace', improved: true });
    expect(result.distance).toEqual({ current: 6, last: 5, average: 5, improved: true, changePercent: 20 });
  });

  it('flags a slower pace than last time as not improved', () => {
    const result = compareCardioSession(
      { durationMinutes: 30, distanceKm: 4 },
      [{ date: '2026-07-01', durationMinutes: 30, distanceKm: 5 }]
    );
    expect(result.headline).toEqual({ metric: 'pace', improved: false });
  });

  it('falls back to duration when distance is not logged for this session', () => {
    const result = compareCardioSession(
      { durationMinutes: 40 },
      [{ date: '2026-07-01', durationMinutes: 30, distanceKm: 5 }]
    );
    expect(result.distance).toBeNull();
    expect(result.pace).toBeNull();
    expect(result.headline).toEqual({ metric: 'duration', improved: true });
  });

  it('treats a faster pace (lower min/km) as improved', () => {
    // 30min/5km = 6min/km now vs 30min/4km = 7.5min/km last time — faster now.
    const result = compareCardioSession(
      { durationMinutes: 30, distanceKm: 5 },
      [{ date: '2026-07-01', durationMinutes: 30, distanceKm: 4 }]
    );
    expect(result.pace?.improved).toBe(true);
    expect(result.pace?.current).toBe(6);
    expect(result.pace?.last).toBe(7.5);
    // Pace dropped from 7.5 to 6 (faster) — a positive changePercent, even though the
    // raw arithmetic delta (6-7.5)/7.5 is negative, since faster = improvement here.
    expect(result.pace?.changePercent).toBeCloseTo(20, 5);
  });

  it('picks the most recent session as "last", not just the first in the array', () => {
    const result = compareCardioSession(
      { durationMinutes: 30, distanceKm: 5 },
      [
        { date: '2026-07-01', durationMinutes: 30, distanceKm: 3 },
        { date: '2026-07-15', durationMinutes: 30, distanceKm: 4.5 },
      ]
    );
    expect(result.distance?.last).toBe(4.5);
    expect(result.distance?.average).toBe(3.75);
  });

  it('falls back to distance for the headline when pace is not computable (current distance logged as 0)', () => {
    // distanceKm: 0 on the current session makes calculatePaceMinPerKm return null (pace
    // block stays null entirely), but distance is still !== undefined so its block exists
    // and is comparable against a prior session with real distance.
    const result = compareCardioSession(
      { durationMinutes: 30, distanceKm: 0 },
      [{ date: '2026-07-01', durationMinutes: 25, distanceKm: 5 }]
    );
    expect(result.pace).toBeNull();
    expect(result.headline).toEqual({ metric: 'distance', improved: false });
  });

  it('treats an explicit distanceKm: 0 as a real logged value, distinct from "not logged" (undefined)', () => {
    // Unlike the "no distance logged" case above (where distance is null), a session
    // explicitly logged at 0km still produces a real (non-null) distance metric.
    const result = compareCardioSession({ durationMinutes: 20, distanceKm: 0 }, []);
    expect(result.distance).not.toBeNull();
    expect(result.distance?.current).toBe(0);
    expect(result.distance?.last).toBeNull();
    expect(result.distance?.improved).toBeNull();
  });

  it('averages pace and distance correctly when some prior sessions have no distance logged at all', () => {
    const result = compareCardioSession(
      { durationMinutes: 30, distanceKm: 6 },
      [
        { date: '2026-07-01', durationMinutes: 30, distanceKm: 5 }, // pace 6
        { date: '2026-07-08', durationMinutes: 20 }, // no distance -> excluded from both averages
        { date: '2026-07-15', durationMinutes: 24, distanceKm: 4 }, // pace 6, most recent -> "last"
      ]
    );
    expect(result.distance?.average).toBe(4.5); // (5+4)/2, the distance-less session excluded
    expect(result.pace?.average).toBe(6); // (6+6)/2, not poisoned by a null/NaN entry
    expect(result.distance?.last).toBe(4);
    expect(result.pace?.last).toBe(6);
  });

  it('treats a strict equality with the last session as "not improved" (uses > , not >=)', () => {
    const result = compareCardioSession(
      { durationMinutes: 30, distanceKm: 5 },
      [{ date: '2026-07-01', durationMinutes: 30, distanceKm: 5 }]
    );
    expect(result.distance?.improved).toBe(false);
    expect(result.distance?.changePercent).toBe(0);
    expect(result.pace?.improved).toBe(false);
    expect(result.pace?.changePercent).toBe(0);
    expect(result.duration.improved).toBe(false);
    expect(result.duration.changePercent).toBe(0);
    expect(result.headline).toEqual({ metric: 'pace', improved: false });
  });
});

import { cardioHasPace, cardioAsksDistance, cardioPaceParts, formatCardioClock, postPace } from './cardio';

describe('bilan cardio : mesures par sport', () => {
  it('seuls course, vélo et natation ont une allure', () => {
    expect(['Course à pied', 'Vélo', 'Natation', 'Hyrox', 'Autre'].map(a => cardioHasPace(a as never))).toEqual([true, true, true, false, false]);
  });
  it('Hyrox ne demande pas de distance, les autres oui', () => {
    expect(cardioAsksDistance('Hyrox')).toBe(false);
    expect(cardioAsksDistance('Autre')).toBe(true);
  });
  it('allure course en min/km (5,2 km en 27:30 = 5:17 /km)', () => {
    expect(cardioPaceParts('Course à pied', 27.5 / 5.2)).toEqual({ value: '5:17', unit: '/km' });
  });
  it('vitesse vélo en km/h (32 km en 1h12 = 26,7 km/h)', () => {
    expect(cardioPaceParts('Vélo', 72 / 32)).toEqual({ value: '26,7', unit: 'km/h' });
  });
  it('allure natation aux 100 m (1500 m en 35 min = 2:20 /100 m)', () => {
    expect(cardioPaceParts('Natation', 35 / 1.5)).toEqual({ value: '2:20', unit: '/100 m' });
  });
  it('chrono lisible', () => {
    expect(formatCardioClock(27.5)).toBe('27:30');
    expect(formatCardioClock(78 + 42 / 60)).toBe('1:18:42');
  });
});

describe('postPace (fil Amis)', () => {
  it('donne l’allure dans l’unité du sport', () => {
    expect(postPace('Course à pied', 26, 5)).toEqual(['5:12 /km', 'allure']);
    expect(postPace('Vélo', 60, 25)).toEqual(['25,0 km/h', 'vitesse']);
    expect(postPace('Natation', 20, 1)).toEqual(['2:00 /100 m', 'allure']);
  });
  it('rien sans distance, sans durée, ni pour Hyrox ou une activité libre', () => {
    expect(postPace('Course à pied', 26, undefined)).toBeNull();
    expect(postPace('Course à pied', undefined, 5)).toBeNull();
    expect(postPace('Hyrox', 70, 8)).toBeNull();
    expect(postPace('Randonnée', 120, 9)).toBeNull();
  });
});
