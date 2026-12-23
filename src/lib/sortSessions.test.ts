import { describe, expect, it } from 'vitest';
import { applyTags, forgetEquipment, keepUsual, machinesOf, programLacks, sessionsToSort, tagProgram, untagProgram, variantGroups } from './sortSessions';
import { restoreMarks } from './otherMachine';
import type { SessionLog, SetLog } from './types';

const row = (weight: number, more: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: 'e', exerciseName: 'Développé couché', setNumber: 1, reps: 10, weight, completed: true, ...more });
const weeks = (rows: SetLog[]): SessionLog[] => rows.map((r, i) => ({
  id: `s${i}`, date: new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString().slice(0, 10), workoutTypeId: 't', workoutTypeName: 'Haut', startTime: i, sets: [r],
}));
const items = (sessions: SessionLog[]) => sessionsToSort(sessions, []);
const groups = (sessions: SessionLog[]) => items(sessions)[0].missing.map(d => d.group).reverse();
const groupOf = (sessions: SessionLog[]) => Object.fromEntries(items(sessions)[0].missing.map(d => [d.id, d.group]));

describe('ce qui est à trier', () => {
  it('les séances sans matériel, par groupes de poids, avec le matériel probable', () => {
    const sessions = weeks([row(14), row(40), row(14), row(42.5)]);
    expect(groups(sessions)).toEqual([0, 1, 0, 1]);
    expect(items(sessions)[0]).toMatchObject({ base: 'Développé couché', guesses: [{ equipment: 'barre', unilateral: false }, { equipment: 'barre', unilateral: false }] });
  });
  it('un poids déjà précisé ailleurs donne son matériel', () => {
    const sessions = weeks([row(14, { equipment: 'halteres' }), row(14), row(40)]);
    expect(items(sessions)[0].guesses.map(g => g.equipment)).toEqual(['halteres', 'barre']);
  });
  it('rien si le matériel est choisi ou écrit dans le nom, sans charge, au poids du corps ou en cardio', () => {
    expect(items(weeks([row(40, { equipment: 'barre' })]))).toEqual([]);
    expect(items(weeks([row(14, { exerciseName: 'Curl haltères' })]))).toEqual([]);
    expect(items(weeks([row(0, { exerciseName: 'Fentes' })]))).toEqual([]);
    expect(items(weeks([row(5, { exerciseName: 'Pompes' })]))).toEqual([]);
    expect(items(weeks([row(5, { exerciseName: 'Rameur' })]))).toEqual([]);
  });
  it('un exercice n’apparaît qu’une fois, même avec du matériel manquant et des machines mélangées', () => {
    const machine = { exerciseName: 'Leg press', equipment: 'machine' as const };
    const sessions = weeks([row(40, machine), row(90, machine), row(40, machine), row(40, { exerciseName: 'Leg press' })]);
    expect(items(sessions)).toHaveLength(1);
    expect(items(sessions)[0].missing).toHaveLength(1);
  });
  it('une jambe et deux jambes ne sont jamais dans le même groupe', () => {
    expect(groups(weeks([row(40), row(40, { unilateral: true }), row(40)]))).toEqual([0, 1, 0]);
  });
});

describe('enregistrer', () => {
  it('chaque groupe prend son matériel et son côté, sans changer une charge', () => {
    const sessions = weeks([row(14), row(40), row(14)]);
    const next = applyTags(sessions, 'Développé couché', groupOf(sessions), { 0: { equipment: 'halteres', unilateral: true }, 1: { equipment: 'barre', unilateral: false } });
    expect(next.map(s => [s.sets[0].equipment, s.sets[0].unilateral, s.sets[0].weight])).toEqual([['halteres', true, 14], ['barre', undefined, 40], ['halteres', true, 14]]);
    expect(items(next)).toEqual([]);
    expect(restoreMarks(next, sessions)[0].sets[0].equipment).toBeUndefined();
  });
  it('un groupe laissé « À choisir » reste à trier ; les autres exercices ne bougent pas', () => {
    const sessions = weeks([row(14), row(40)]);
    sessions[0].sets.push(row(80, { exerciseName: 'Squat' }));
    const next = applyTags(sessions, 'Développé couché', { 's0|0|e': 0, 's1|0|e': 1 }, { 0: { equipment: 'halteres', unilateral: false }, 1: { unilateral: false } });
    expect(next[1]).toBe(sessions[1]);
    expect(next[0].sets[1].equipment).toBeUndefined();
  });
  it('les échauffements de la même séance suivent', () => {
    const sessions = weeks([row(40)]);
    sessions[0].sets.unshift(row(20, { isWarmup: true }), row(40, { completed: false }));
    const next = applyTags(sessions, 'Développé couché', groupOf(sessions), { 0: { equipment: 'smith', unilateral: false } });
    expect(next[0].sets.every(s => s.equipment === 'smith')).toBe(true);
  });
  it('« Je ne sais plus » : plus proposé, ni pour le matériel ni pour les machines, et annulable', () => {
    const sessions = weeks([40, 90, 40].map(w => row(w, { exerciseName: 'Leg press' })));
    const next = forgetEquipment(sessions, 'Leg press');
    expect(items(next)).toEqual([]);
    expect(items(restoreMarks(next, sessions))).toHaveLength(1);
  });
  it('le matériel une fois connu, les machines mélangées sont trouvées avec les séances déjà précisées', () => {
    const name = { exerciseName: 'Tirage vertical' };
    const sessions = weeks([row(40, { ...name, equipment: 'poulie' }), row(70, name), row(40, { ...name, equipment: 'poulie' })]);
    expect(machinesOf(sessions, [], 'Tirage vertical').length + items(sessions)[0].missing.length).toBeGreaterThan(0);
    const next = applyTags(sessions, 'Tirage vertical', groupOf(sessions), { 0: { equipment: 'poulie', unilateral: false } });
    expect(machinesOf(next, [], 'Tirage vertical')[0].days).toHaveLength(3);
    const free = applyTags(sessions, 'Tirage vertical', groupOf(sessions), { 0: { equipment: 'halteres', unilateral: false } });
    expect(machinesOf(free, [], 'Tirage vertical')).toEqual([]);
  });
  it('« Je ne sais plus » vaut pour les séances suivantes ; un matériel précisé plus tard fait revenir le tri des machines', () => {
    const name = { exerciseName: 'Leg press' };
    const next = forgetEquipment(weeks([row(40, name), row(90, name), row(40, name)]), 'Leg press');
    expect(items([...next, { ...weeks([row(40, name)])[0], id: 'n', date: '2026-12-01' }])).toEqual([]);
    const known = next.map(s => ({ ...s, sets: s.sets.map(x => ({ ...x, equipment: 'machine' as const })) }));
    expect(items(known)[0].proposals).toHaveLength(1);
  });
  it('barre puis haltères le même jour : deux lignes ; une pyramide : une seule, avec ses poids', () => {
    const two = weeks([row(40)]);
    two[0].sets.push(row(14, { exerciseId: 'f' }));
    expect(items(two)[0].missing.map(d => d.weight).sort()).toEqual([14, 40]);
    const pyramid = weeks([row(40)]);
    pyramid[0].sets.unshift(row(20));
    expect(items(pyramid)[0].missing).toMatchObject([{ weight: 40, low: 20 }]);
  });
  it('le matériel proposé suit le nom écrit', () => {
    expect(items(weeks([row(12, { exerciseName: 'Élévations latérales poulie', unilateral: true })]))[0].guesses[0]).toEqual({ equipment: 'poulie', unilateral: true });
    expect(items(weeks([row(30, { exerciseName: 'Overhead press' })]))[0].guesses[0].equipment).toBe('barre');
  });
  it('une séance déjà à part prend aussi le matériel, et le reste sauf si le matériel ou le côté explique l’écart', () => {
    const name = { exerciseName: 'Tirage horizontal' };
    const sessions = weeks([row(40, name), row(80, { ...name, otherMachine: true })]);
    expect(items(sessions)[0].missing).toHaveLength(2);
    const pick = (equipment: 'machine' | 'halteres', unilateral = false, other = false) => applyTags(sessions, 'Tirage horizontal', groupOf(sessions), { 0: { equipment, unilateral }, 1: { equipment, unilateral, other } })[1].sets[0];
    expect(items(sessions)[0].guesses.map(g => !!g.other)).toEqual([false, true]);
    expect(pick('machine', false, true)).toMatchObject({ equipment: 'machine', otherMachine: true });
    expect(pick('machine').otherMachine).toBe(false);
    expect(pick('halteres').otherMachine).toBeUndefined();
    expect(pick('machine', true).otherMachine).toBeFalsy();
  });
  it('programme : le matériel seul, un « Unilatéral » déjà coché reste, et annuler remet chacun comme avant', () => {
    const types = [{ id: 't', name: 'Jambes', color: '', exercises: [{ id: 'a', name: 'Leg press', sets: 3, reps: 10 }, { id: 'b', name: 'Leg press', sets: 3, reps: 10, unilateral: true }] }];
    const before = programLacks(types, 'Leg press');
    const next = tagProgram(types, Object.fromEntries(before.map(e => [e.id, { equipment: 'machine' as const }])));
    expect(next[0].exercises.map(e => [e.equipment, !!e.unilateral])).toEqual([['machine', false], ['machine', true]]);
    expect(untagProgram(next, before)[0].exercises.map(e => [e.equipment, !!e.unilateral])).toEqual([[undefined, false], [undefined, true]]);
  });
});

describe('le même exercice fait deux fois dans la séance', () => {
  // Capture de Lisa : développé militaire, 8 à 20 kg, à la barre et aux haltères le même jour.
  const shot: [string, number, number][] = [
    ['2026-03-29', 10, 10], ['2026-07-07', 10, 8], ['2026-07-07', 15, 6], ['2026-07-13', 8, 10], ['2026-07-13', 15, 6],
    ['2026-07-20', 12, 8], ['2026-07-20', 15, 6], ['2026-07-27', 10, 10], ['2026-07-27', 15, 6], ['2026-08-03', 12, 6], ['2026-08-03', 15, 6],
    ['2026-08-23', 17.5, 5], ['2026-11-16', 20, 6],
  ];
  const sessions = [...new Set(shot.map(s => s[0]))].map((date, i): SessionLog => ({
    id: date, date, workoutTypeId: 't', workoutTypeName: 'Haut', startTime: i,
    sets: shot.filter(s => s[0] === date).map(([, weight, reps], n) => row(weight, { exerciseId: `e${n}`, exerciseName: 'Développé militaire', reps })),
  }));
  it('la version lourde et la légère font deux groupes, barre et haltères déjà proposés', () => {
    const item = items(sessions)[0];
    const weightsOf = (equipment: string) => item.missing.filter(d => item.guesses[d.group].equipment === equipment).map(d => d.weight).sort((a, b) => a - b);
    expect(item.guesses).toHaveLength(2);
    expect(weightsOf('barre')).toEqual([15, 15, 15, 15, 15, 17.5, 20]);
    expect(weightsOf('halteres')).toEqual([8, 10, 10, 10, 12, 12]);
  });
  it('deux fois à la même charge : un seul groupe', () => {
    const twice = weeks([row(40)]);
    twice[0].sets.push(row(40, { exerciseId: 'f' }));
    expect(items(twice)[0].guesses).toHaveLength(1);
  });
  const day = (session: string, exercise: string, weight: number) => ({ session, exercise, weight, reps: 8 });
  it('une progression après les séances doubles reste dans son groupe', () => {
    const days = [day('a', 'x', 15), day('a', 'y', 10), ...[11, 12, 13, 14, 15].map((w, i) => day(`s${i}`, 'z', w))];
    expect(variantGroups(days).groups).toEqual([0, 1, 1, 1, 1, 1, 1]);
  });
  it('deux charges voisines le même jour ne coupent pas une progression en deux', () => {
    const days = [day('a', 'x', 35), day('b', 'x', 40), day('b', 'y', 42.5), day('c', 'x', 45), day('d', 'x', 50)];
    expect(new Set(variantGroups(days).groups).size).toBe(1);
  });
  it('les mêmes lignes du programme restent ensemble même si l’une dépasse l’autre', () => {
    const days = [day('a', 'x', 12), day('a', 'y', 15), day('b', 'x', 20), day('b', 'y', 15), day('c', 'x', 25), day('c', 'y', 15)];
    expect(variantGroups(days).groups).toEqual([0, 1, 0, 1, 0, 1]);
  });
  it('un matériel déjà précisé à cette charge est gardé ; un squat n’est jamais proposé aux haltères', () => {
    const twice = (name: string, more: SessionLog[] = []) => {
      const s = weeks([row(24, { exerciseName: name })]);
      s[0].sets.push(row(14, { exerciseName: name, exerciseId: 'f' }));
      return items([...more, ...s])[0].guesses.map(g => g.equipment);
    };
    const known = [{ ...weeks([row(24, { equipment: 'halteres' })])[0], id: 'k', date: '2025-12-01' }];
    known[0].sets.push(row(14, { equipment: 'halteres' }));
    expect(twice('Développé couché', known)).toEqual(['halteres', 'halteres']);
    expect(twice('Squat')).toEqual(['barre', 'barre']);
  });
});

describe('face pull : deux poulies', () => {
  it('« Autre poulie » est déjà proposée pour le poids le plus rare, et comptée à part', () => {
    const name = { exerciseName: 'Face pull' };
    const sessions = weeks([row(12.5, name), row(35, name), row(15, name), row(16.5, name)]);
    const item = items(sessions)[0];
    const guess = (w: number) => item.guesses[item.missing.find(d => d.weight === w)!.group];
    expect(guess(35)).toMatchObject({ equipment: 'poulie', other: true });
    expect(guess(15).other).toBeUndefined();
    const next = applyTags(sessions, 'Face pull', groupOf(sessions), item.guesses);
    expect(next.map(s => s.sets[0].otherMachine)).toEqual([false, true, false, false]);
    expect(items(next)).toEqual([]);
  });
  const name = { exerciseName: 'Face pull' };
  const others = (sessions: SessionLog[]) => Object.fromEntries(items(sessions)[0].missing.map(d => [d.weight, !!items(sessions)[0].guesses[d.group].other]));
  it('l’habituelle suit les séances déjà précisées', () => {
    const p = { ...name, equipment: 'poulie' as const };
    expect(others(weeks([row(35, p), row(35, p), row(12.5, name), row(12.5, name), row(35, name)]))).toEqual({ 12.5: true, 35: false });
  });
  it('un deload n’est jamais proposé comme une autre poulie', () => {
    const sessions = weeks([row(40, name), row(40, name), row(20, name)]);
    sessions[2].isDeload = true;
    expect(others(sessions)).toEqual({ 40: false, 20: false });
  });
  it('une séance déjà à part garde son groupe à elle, même au même poids', () => {
    const sessions = weeks([row(40, name), row(40, { ...name, otherMachine: true, otherMachineGroup: 'T0' }), row(40, name)]);
    const item = items(sessions)[0];
    const next = applyTags(sessions, 'Face pull', groupOf(sessions), item.guesses);
    expect(next.map(s => s.sets[0].otherMachine)).toEqual([false, true, false]);
    expect(next[1].sets[0].otherMachineGroup).toBe('T0');
  });
  it('25 et 20 kg le même jour : pas deux poulies', () => {
    const sessions = weeks([row(25, { exerciseName: 'Extension triceps' })]);
    sessions[0].sets.push(row(20, { exerciseName: 'Extension triceps', exerciseId: 'f' }));
    expect(items(sessions)[0].guesses.some(g => g.other)).toBe(false);
  });
  it('il reste toujours une habituelle, sauf si elle est déjà connue', () => {
    const tags = { 0: { equipment: 'poulie' as const, unilateral: true }, 1: { equipment: 'poulie' as const, unilateral: false, other: true } };
    expect(keepUsual(tags, { 0: 3, 1: 1 }, 0)[1].other).toBe(false);
    expect(keepUsual(tags, { 0: 3, 1: 1 }, 0, ['poulie|false'])[1].other).toBe(true);
  });
});
