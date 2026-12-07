import { describe, it, expect } from 'vitest';
import { DEFAULT_APP_DATA, type AppData } from './types';
import { goalForWeek, withGoalHistory } from './goalHistory';
import { rebuildAppData } from './cloudSync/cloudData';
import { settingsData } from './cloudSync/plan';

const data: AppData = { ...DEFAULT_APP_DATA, weeklyGoal: 3 };

describe('objectif à date', () => {
  it('garde l\'ancien objectif sur les semaines passées, le nouveau dès cette semaine', () => {
    const next = { ...data, ...withGoalHistory(data, { weeklyGoal: 5 }, '2026-12-10') };
    expect(goalForWeek(next, '2026-11-30')).toBe(3);
    expect(goalForWeek(next, '2026-12-07')).toBe(5);
  });
  it('deux changements la même semaine ne laissent que le dernier', () => {
    const once = { ...data, ...withGoalHistory(data, { weeklyGoal: 5 }, '2026-12-08') };
    const twice = { ...once, ...withGoalHistory(once, { weeklyGoal: 4 }, '2026-12-10') };
    expect(twice.weeklyGoalHistory).toEqual([{ from: '', goal: 3 }, { from: '2026-12-07', goal: 4 }]);
  });
  it('ne touche à rien sans changement, ni pendant un import', () => {
    expect(withGoalHistory(data, { weeklyGoal: 3 }, '2026-12-10')).toEqual({ weeklyGoal: 3 });
    expect(withGoalHistory(data, { weeklyGoal: 5, sessions: [] }, '2026-12-10')).not.toHaveProperty('weeklyGoalHistory');
  });
  it('l\'historique et le « prévu » survivent à l\'aller-retour par le compte', () => {
    const session = { id: 's', date: '2026-12-08', workoutTypeId: 'a', workoutTypeName: 'A', startTime: 0, sets: [], plan: [{ exerciseId: 'e', name: 'Squat', reps: [5, null] }] };
    const full: AppData = { ...data, weeklyGoalHistory: [{ from: '', goal: 3 }], sessions: [session] };
    const back = rebuildAppData(settingsData(full), full.sessions, [])!;
    expect(back.weeklyGoalHistory).toEqual(full.weeklyGoalHistory);
    expect(back.sessions[0].plan).toEqual(session.plan);
  });
});
