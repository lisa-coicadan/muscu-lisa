import { describe, expect, it } from 'vitest';
import { applySort, keepTogether, machinesToSort as find, pastUnilateral } from './sortMachines';
import { canBeUnilateral, isAboutHalf, makeUsual, restoreMarks } from './otherMachine';
import { lastPerformance } from './prefill';
import { suggestLoad } from './suggestion';
import type { SessionLog, SetLog, WorkoutType } from './types';

const row = (weight: number, reps = 10, more: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: 'e', exerciseName: 'Leg press', setNumber: 1, reps, weight, completed: true, equipment: 'machine', ...more });
const machinesToSort = (sessions: SessionLog[]) => find(sessions, []);
/** Une séance par charge, une par semaine. */
const weeks = (weights: number[], more: Partial<SetLog> = {}): SessionLog[] => weights.map((w, i) => {
  const date = new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString().slice(0, 10);
  return { id: `s${i}`, date, workoutTypeId: 't', workoutTypeName: 'Jambes', startTime: i, sets: [row(w, 10, more)] };
});
/** La machine de chaque séance, de la plus ancienne à la plus récente. */
const machines = (sessions: SessionLog[]) => machinesToSort(sessions)[0]?.days.map(d => d.machine).reverse();
const accept = (sessions: SessionLog[]) => {
  const [p] = machinesToSort(sessions);
  return applySort(sessions, p.set, Object.fromEntries(p.days.map(d => [d.id, d.machine])), p.usual, [], 'x');
};

describe('trouver les exercices à trier', () => {
  it('des allers-retours entre deux charges : deux groupes, l’habituelle est la dernière', () => {
    const sessions = weeks([40, 55, 40, 57.5, 42.5]);
    expect(machines(sessions)).toEqual([0, 1, 0, 1, 0]);
    expect(machinesToSort(sessions)[0].usual).toBe(0);
    expect(machinesToSort(weeks([40, 40, 55, 55]))[0].usual).toBe(1);
  });
  it('une seule visite ailleurs, même la dernière, ne change pas l’habituelle', () => {
    expect(machinesToSort(weeks([40, 40, 42.5, 40, 55]))[0].usual).toBe(0);
  });
  it('trois machines', () => {
    expect(machines(weeks([40, 90, 55, 40, 90]))).toEqual([0, 1, 2, 0, 1]);
  });
  it('une progression, même grande, n’est pas à trier', () => {
    expect(machinesToSort(weeks([20, 22.5, 25, 30, 32.5, 37.5, 42.5, 50]))).toEqual([]);
  });
  it('une fatigue suivie d’une remontée non plus', () => {
    expect(machinesToSort(weeks([20, 20, 15, 25, 20]))).toEqual([]);
  });
  it('jamais pour une barre ou des haltères, ni pour un deload ou une méthode', () => {
    expect(machinesToSort(weeks([40, 80, 40], { equipment: 'barre' }))).toEqual([]);
    expect(machinesToSort(weeks([10, 24, 10], { equipment: 'halteres' }))).toEqual([]);
    expect(machinesToSort(weeks([40, 20, 40]).map((s, i) => (i === 1 ? { ...s, isDeload: true } : s)))).toEqual([]);
    expect(machinesToSort(weeks([40, 20, 40]).map((s, i) => (i === 1 ? { ...s, sets: [row(20, 5, { methodUsed: 'emom' })] } : s)))).toEqual([]);
  });
  it('poulie et Smith aussi, chaque matériel séparément', () => {
    const mixed = [...weeks([20, 40, 20], { equipment: 'poulie' }), ...weeks([60, 60, 60], { equipment: 'smith' }).map(s => ({ ...s, id: `z${s.id}` }))];
    expect(machinesToSort(mixed).map(p => p.set.equipment)).toEqual(['poulie']);
  });
  it('un « Non, la même » dit pendant la séance n’est pas remis en question', () => {
    const sessions = weeks([40, 40, 55, 55]);
    sessions[2].sets[0].otherMachine = false;
    expect(machinesToSort(sessions)).toEqual([]);
  });
  it('une séance déjà mise à part reste à part, et ne suffit pas à proposer un tri', () => {
    const one = weeks([40, 55, 40]);
    one[1].sets[0].otherMachine = true;
    expect(machinesToSort(one)).toEqual([]);
    const more = weeks([40, 55, 40, 42.5, 55, 40]);
    more[1].sets[0].otherMachine = true;
    more[3].sets[0].otherMachine = true;
    const [p] = machinesToSort(more);
    const days = [...p.days].reverse();
    expect(days[1].machine).toBe(days[4].machine);
    expect(days[3].machine).not.toBe(p.usual);
  });
});

describe('enregistrer le tri', () => {
  it('l’habituelle compte, l’autre est à part ; aucune charge ne change et rien n’est reproposé', () => {
    const sessions = weeks([40, 55, 40, 55, 40, 55, 42.5, 60]);
    const [p] = machinesToSort(sessions);
    const next = applySort(sessions, p.set, Object.fromEntries(p.days.map(d => [d.id, d.machine])), 0, [], 'x');
    expect(next.map(s => s.sets[0].otherMachine)).toEqual([false, true, false, true, false, true, false, true]);
    expect(next.map(s => s.sets[0].weight)).toEqual(sessions.map(s => s.sets[0].weight));
    expect(lastPerformance(next, 't', 'Leg press')?.weights).toEqual([42.5]);
    expect(machinesToSort(next)).toEqual([]);
  });
  it('chaque autre machine garde son repère', () => {
    const next = accept(weeks([40, 90, 20, 40]));
    expect(next.map(s => s.sets[0].otherMachineGroup)).toEqual([undefined, 'x/1', 'x/2', undefined]);
  });
  it('les autres exercices de la séance ne sont pas touchés', () => {
    const sessions = weeks([40, 55, 40]).map(s => ({ ...s, sets: [...s.sets, row(80, 5, { exerciseName: 'Squat', equipment: 'barre' })] }));
    expect(accept(sessions).every(s => s.sets[1].otherMachine === undefined)).toBe(true);
  });
  it('« C’est la même machine » : plus proposé, rien n’est mis à part', () => {
    const sessions = weeks([40, 55, 40]);
    const next = keepTogether(sessions, sessions[0].sets[0]);
    expect(machinesToSort(next)).toEqual([]);
    expect(next.every(s => !s.sets[0].otherMachine)).toBe(true);
  });
  it('annuler remet exactement comme avant', () => {
    const sessions = weeks([40, 55, 40]);
    const back = restoreMarks(accept(sessions), sessions);
    expect(machinesToSort(back)).toHaveLength(1);
    expect(back.map(s => s.sets[0].otherMachine)).toEqual([undefined, undefined, undefined]);
    expect(machinesToSort(restoreMarks(keepTogether(sessions, sessions[0].sets[0]), sessions))).toHaveLength(1);
  });
});

describe('relecture externe', () => {
  it('une séance confirmée habituelle rejoint la machine de sa charge', () => {
    const sessions = weeks([40, 55, 40]);
    sessions[2].sets[0].otherMachine = false;
    expect(machines(sessions)).toEqual([0, 1, 0]);
    expect(machinesToSort(sessions)[0].usual).toBe(0);
  });
  it('une ancienne séance en EMOM, sans méthode enregistrée, n’est pas une autre machine', () => {
    const types = [{ id: 't', name: 'Jambes', exercises: [{ id: 'e', name: 'Leg press', sets: 3, reps: 10, method: { type: 'emom', trainingMax: 0 } }] }] as unknown as WorkoutType[];
    const sessions = weeks([60, 100, 60]);
    sessions[1].sets[0].methodUsed = 'none';
    expect(find(sessions, types)).toEqual([]);
    expect(find(sessions, [])).toHaveLength(1);
  });
  it('deux machines le même jour gardent chacune leur marque', () => {
    const sessions = weeks([40, 55, 40]);
    sessions[0].sets.push(row(55, 10, { exerciseId: 'e2', otherMachine: true }));
    const next = accept(sessions);
    expect(next[0].sets.map(s => s.otherMachine)).toEqual([false, true]);
    expect(next[0].sets[1].otherMachineGroup).toBe(next[1].sets[0].otherMachineGroup);
  });
  it('un deload n’est jamais mis à part', () => {
    const sessions = weeks([60, 40, 60, 42.5, 60]).map((s, i) => (i === 3 ? { ...s, isDeload: true } : s));
    expect(accept(sessions).map(s => s.sets[0].otherMachine)).toEqual([false, true, false, undefined, false]);
  });
  it('déjà confirmé, puis changement d’habituelle et retour : pas reproposé', () => {
    const sessions = [...keepTogether(weeks([40, 55, 40]), row(40)), ...weeks([90, 90, 90], { otherMachine: true }).map((s, i) => ({ ...s, id: `n${i}`, date: `2026-06-0${i + 1}` }))];
    const there = makeUsual(sessions, row(90), 90, 'x');
    expect(machinesToSort(makeUsual(there, row(40), 40, 'y'))).toEqual([]);
  });
  it('deux autres machines triées ne se remélangent pas quand l’une devient l’habituelle', () => {
    const sessions = weeks([40, 55, 60]);
    sessions[1].sets[0] = row(55, 10, { otherMachine: true, otherMachineGroup: 'x/1' });
    sessions[2].sets[0] = row(60, 10, { otherMachine: true, otherMachineGroup: 'x/2' });
    expect(makeUsual(sessions, row(55), 55, 'z').map(s => s.sets[0].otherMachine)).toEqual([true, false, true]);
  });
  it('une série plus lourde ajoutée à une séance confirmée ne la remet pas à trier', () => {
    const sessions = keepTogether(weeks([40, 55, 40]), row(40));
    sessions[1] = { ...sessions[1], sets: [...sessions[1].sets, row(57.5)] };
    expect(machinesToSort(sessions)).toEqual([]);
  });
});

describe('en unilatéral', () => {
  it('environ la moitié, pas plus loin ni plus près', () => {
    expect(isAboutHalf([20, 20, 22.5], [40, 42.5])).toBe(true);
    expect(isAboutHalf([25], [40])).toBe(true);
    expect(isAboutHalf([30], [40])).toBe(false);
    expect(isAboutHalf([10], [40])).toBe(false);
    expect(isAboutHalf([40], [20])).toBe(false);
  });
  it('déjà en unilatéral, par l’étiquette ou le nom : rien à proposer', () => {
    expect(canBeUnilateral(row(40))).toBe(true);
    expect(canBeUnilateral(row(40, 10, { unilateral: true }))).toBe(false);
    expect(canBeUnilateral(row(40, 10, { exerciseName: 'Rowing un bras' }))).toBe(false);
  });
  it('même machine, variante à part : rien n’est mis de côté, et les deux ne se comparent plus', () => {
    const sessions = weeks([40, 20, 40, 20]).map(s => ({ ...s, sets: s.sets.map(x => ({ ...x, equipment: undefined })) }));
    const [p] = machinesToSort(sessions);
    const next = applySort(sessions, p.set, Object.fromEntries(p.days.map(d => [d.id, d.machine])), 0, [1], 'x');
    expect(next.map(s => !!s.sets[0].unilateral)).toEqual([false, true, false, true]);
    expect(next.every(s => s.sets[0].otherMachine === false)).toBe(true);
    // Le matériel lu dans le nom reste connu.
    expect(next[1].sets[0].equipment).toBe('machine');
    expect(next.map(s => s.sets[0].weight)).toEqual([40, 20, 40, 20]);
    expect(machinesToSort(next)).toEqual([]);
    const back = restoreMarks(next, sessions);
    expect(back.map(s => [s.sets[0].unilateral, s.sets[0].equipment, s.sets[0].otherMachine])).toEqual(sessions.map(() => [undefined, undefined, undefined]));
  });
});

describe('la variante unilatérale ne donne plus sa charge à l’autre', () => {
  const past = weeks([40, 40, 20]);
  past[2].sets[0].unilateral = true;
  past.forEach(s => { s.sets[0].rpe = 7; });
  it('préremplissage et conseil : la dernière fois dans la même variante', () => {
    expect(lastPerformance(past, 't', 'Leg press', false)?.weights).toEqual([40]);
    expect(lastPerformance(past, 't', 'Leg press', true)?.weights).toEqual([20]);
    const ex = { id: 'e', name: 'Leg press', sets: 1, reps: 10, equipment: 'machine' as const };
    expect(suggestLoad(past, 't', ex)?.from).toBe(40);
    expect(suggestLoad(past, 't', { ...ex, unilateral: true })?.from).toBe(20);
  });
  it('variante jamais faite : on garde la dernière charge connue', () => {
    expect(lastPerformance(past.slice(0, 2), 't', 'Leg press', true)?.weights).toEqual([40]);
  });
});

describe('« avant, c’était en unilatéral »', () => {
  const sides = (sessions: SessionLog[]) => sessions.map(s => !!s.sets[0].unilateral);
  it('prend aussi le début de la progression, jamais une autre machine', () => {
    const past = weeks([12, 15, 18, 20, 20]);
    past[4].sets[0].otherMachine = true;
    expect(sides(pastUnilateral(past, past, row(40), 40))).toEqual([true, true, true, true, false]);
  });
  it('laisse les séances à deux côtés, et celles d’après le jour rempli', () => {
    const past = weeks([40, 20, 20]);
    expect(sides(pastUnilateral(past, past.slice(0, 2), row(40), 40))).toEqual([false, true, false]);
  });
  it('un deload suit les séances ordinaires d’à côté', () => {
    const past = weeks([20, 13, 20]);
    past[1].isDeload = true;
    expect(sides(pastUnilateral(past, past, row(40), 40))).toEqual([true, true, true]);
  });
});
