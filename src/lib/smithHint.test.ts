import { describe, expect, it } from 'vitest';
import { showSmithHint } from './smithHint';
import type { SessionLog, SetLog } from './types';

const set = (exerciseName: string, more: Partial<SetLog> = {}): SetLog => ({ exerciseId: 'a', exerciseName, setNumber: 1, reps: 8, weight: 40, completed: true, ...more });
const times = (n: number, s: SetLog, date = '2026-12-29') => Array.from({ length: n }, (_, i) => ({ id: String(i), date, workoutTypeId: 'w', workoutTypeName: 'x', startTime: 0, sets: [s] }) as SessionLog);
const squat = set('Squat', { equipment: 'smith' });

describe('rappel de la barre vide à la Smith', () => {
  it('les 3 premières fois, puis plus jamais', () => {
    expect([0, 1, 2, 3, 10].map((n) => showSmithHint(squat, times(n, squat)))).toEqual([true, true, true, false, false]);
  });
  it('compté exercice par exercice, et seulement à la Smith', () => {
    expect(showSmithHint(squat, times(5, set('Développé couché', { equipment: 'smith' })))).toBe(true);
    expect(showSmithHint(squat, times(5, set('Squat', { equipment: 'barre' })))).toBe(true);
    expect(showSmithHint(squat, times(5, set('Squat', { equipment: 'smith', completed: false })))).toBe(true);
  });
  it('les séances d’avant son arrivée ne comptent pas', () => {
    expect(showSmithHint(squat, times(9, squat, '2026-12-01'))).toBe(true);
  });
  it('jamais sur un autre matériel ; écrit dans le nom, ça marche aussi', () => {
    for (const equipment of ['barre', 'halteres', 'machine', undefined] as const) expect(showSmithHint(set('Squat', { equipment }), [])).toBe(false);
    expect(showSmithHint(set('Squat smith'), [])).toBe(true);
    expect(showSmithHint(set('Squat barre guidée'), [])).toBe(true);
  });
});
