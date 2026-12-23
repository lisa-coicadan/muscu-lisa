import { describe, expect, it } from 'vitest';
import { becomesUsual, fairPair, lastOnOtherMachine, machineCanDiffer, makeUsual, numberMachines, backFromApart, restoreMarks, sideGuess, unusualLoad } from './otherMachine';
import { lastPerformance } from './prefill';
import { suggestLoad } from './suggestion';
import { newRecords, olderRecords } from './statsPage';
import { availablePins, sessionPost } from './social/publish';
import { sessionShareCard } from './sessionShareCard';
import { knownExercises } from './freeHistory';
import { findPreviousEffort } from './effort';
import { computeSessionTonnage } from './tonnage';
import { AppData, DEFAULT_APP_DATA, ExerciseEquipment, SessionLog, SetLog } from './types';

const row = (weight: number, reps = 10, more: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: 'e', exerciseName: 'Leg press', setNumber: 1, reps, weight, completed: true, equipment: 'machine', ...more });
const session = (date: string, sets: SetLog[], more: Partial<SessionLog> = {}): SessionLog =>
  ({ id: date, date, workoutTypeId: 't', workoutTypeName: 'Jambes', startTime: 1, sets, exerciseDifficulty: { e: 7 }, ...more });
const other = { otherMachine: true };
const usual = [session('2026-12-01', [row(40)]), session('2026-12-08', [row(40)])];
const ex = { id: 'e', name: 'Leg press', sets: 1, reps: 10, equipment: 'machine' as const };
const appData = (sessions: SessionLog[]): AppData =>
  ({ ...DEFAULT_APP_DATA, sessions, workoutTypes: [{ id: 't', name: 'Jambes', color: '', exercises: [ex] }] });

describe('charge radicalement différente', () => {
  it('55 kg au lieu de 40 est mis à part, dans les deux sens', () => {
    expect(unusualLoad(usual, [row(55)])).toMatchObject({ weight: 55, usual: 40 });
    expect(unusualLoad(usual, [row(27.5)])).toMatchObject({ weight: 27.5, usual: 40 });
  });
  it.each([[44, 55], [40, 50], [36, 45]])('25 %% pile compte (%s → %s)', (from, to) => {
    expect(unusualLoad([session('2026-12-01', [row(from)])], [row(to)])).not.toBeNull();
  });
  it('une progression normale ne déclenche rien', () => {
    expect(unusualLoad(usual, [row(45)])).toBeNull();
    // Un seul palier sur une petite charge.
    expect(unusualLoad([session('2026-12-01', [row(5)])], [row(7.5)])).toBeNull();
  });
  it('plus lourd avec moins de reps, ou plus léger avec plus de reps, ne déclenche rien', () => {
    expect(unusualLoad(usual, [row(52.5, 4)])).toBeNull();
    expect(unusualLoad(usual, [row(30, 20)])).toBeNull();
  });
  it('rien avant la première série validée, ni la première fois', () => {
    expect(unusualLoad(usual, [row(55, 10, { completed: false })])).toBeNull();
    expect(unusualLoad([], [row(55)])).toBeNull();
  });
  it('une montée en charge ne passe pas pour une baisse', () => {
    const pyramid = [session('2026-12-01', [row(40), row(50), row(60)])];
    expect(unusualLoad(pyramid, [row(40), row(50, 10, { completed: false }), row(60, 10, { completed: false })])).toBeNull();
  });
  it('échauffement, drop set, série au temps et test de max sont ignorés', () => {
    expect(unusualLoad(usual, [row(15, 10, { isWarmup: true }), row(40), row(20, 10, { dropSetStage: 1 })])).toBeNull();
    expect(unusualLoad(usual, [row(90, 1, { isTestMax: true })])).toBeNull();
    expect(unusualLoad(usual, [row(90, 30, { timed: true })])).toBeNull();
  });
  it('un deload passé ne sert pas de repère, ni une séance déjà mise à part', () => {
    const noise = [...usual, session('2026-12-10', [row(24)], { isDeload: true }), session('2026-12-12', [row(55, 10, other)])];
    expect(unusualLoad(noise, [row(40)])).toBeNull();
    expect(unusualLoad(noise, [row(55)])).toMatchObject({ weight: 55, usual: 40 });
  });
  it('Cluster, EMOM, 5/3/1 et tests de max ne servent pas de repère', () => {
    const emom = [session('2026-12-01', [row(30, 5, { methodUsed: 'emom' })]), session('2026-12-02', [row(20, 1, { isTestMax: true })])];
    expect(unusualLoad(emom, [row(45)])).toBeNull();
    expect(unusualLoad([...emom, ...usual], [row(45)])).toBeNull();
  });
  it('d’anciennes séances sans matériel précisé servent quand même de repère', () => {
    expect(unusualLoad([session('2026-12-01', [row(40, 10, { equipment: undefined })])], [row(55)])).toMatchObject({ usual: 40 });
  });
  it('un matériel changé en cours d’exercice est jugé contre sa propre charge', () => {
    const smith = { equipment: 'smith' as const };
    const past = [session('2026-12-01', [row(40)]), session('2026-12-02', [row(60, 10, smith)])];
    expect(unusualLoad(past, [row(40), row(60, 10, smith)])).toBeNull();
    expect(unusualLoad(past, [row(40), row(90, 10, smith)])).toMatchObject({ weight: 90, usual: 60 });
  });
  it('machine, poulie et Smith seulement', () => {
    const can = (equipment: ExerciseEquipment | undefined, exerciseName = 'Rowing') => machineCanDiffer({ exerciseName, equipment });
    expect([can('machine'), can('poulie'), can('smith'), can(undefined, 'Leg press')]).toEqual([true, true, true, true]);
    expect([can('barre'), can('halteres'), can('elastique'), can(undefined, 'Squat'), can('machine', 'Tractions assistées')]).toEqual([false, false, false, false, false]);
    const bar = { equipment: 'barre' as const, exerciseName: 'Squat' };
    expect(unusualLoad([session('2026-12-01', [row(40, 10, bar)])], [row(80, 10, bar)])).toBeNull();
  });
});

describe('une séance mise à part ne fausse rien', () => {
  const all = [...usual, session('2026-12-15', [row(55, 10, other)])];
  it('la fois d’après repropose 40 kg, et le conseil part de 40', () => {
    expect(lastPerformance(all, 't', 'Leg press')?.weights).toEqual([40]);
    expect(suggestLoad(all, 't', ex)?.from).toBe(40);
  });
  it('ni record dans les Stats, ni épingle, ni effort comparé', () => {
    const before = [session('2026-11-01', [row(40)]), ...all];
    expect(newRecords(appData(before), '2026-12-22')).toEqual([]);
    expect(olderRecords(appData(before), '2026-12-22')).toEqual([]);
    expect(JSON.stringify(availablePins(appData(all), '2026-12-22'))).not.toContain('55');
    expect(findPreviousEffort(all, 'Leg press', 55, 10)).toBeUndefined();
  });
  it('les amis ne voient ni record ni pourcentage ce jour-là, et le vrai progrès d’après est juste', () => {
    const apart = sessionPost(all[2], appData(all));
    expect(apart.blocks![0].items[0]).not.toHaveProperty('record');
    expect(apart.blocks![0].items[0]).not.toHaveProperty('pct');
    expect(apart.compare).toBeNull();
    const next = session('2026-12-20', [row(42.5)]);
    const item = sessionPost(next, appData([...all, next])).blocks![0].items[0];
    expect(item.record).toBe(true);
  });
  it('l’image partagée n’annonce ni record ni gain de tonnage', () => {
    const card = sessionShareCard({ session: all[2], sessions: all, workoutTypes: [], simple: false });
    expect(card.highlights[0].record).toBe(false);
    expect(card.tonnageGainPct).toBeNull();
    expect(card.tonnage).toBe(550); // le total de la séance, lui, compte tout
  });
  it('la séance libre ne propose pas l’exercice en double', () => {
    expect(knownExercises(all)).toHaveLength(1);
  });
  it('le tonnage se compare sans l’exercice mis à part', () => {
    const squat = row(80, 5, { exerciseName: 'Squat', equipment: 'barre' });
    const [a, b] = fairPair([row(55, 10, other), squat], [row(40), squat]);
    expect([computeSessionTonnage(a, undefined), computeSessionTonnage(b, undefined)]).toEqual([400, 400]);
  });
});

describe('retour sur l’autre machine', () => {
  const twice = [...usual, session('2026-12-12', [row(55, 10, other)]), session('2026-12-15', [row(57.5, 8, other)])];
  it('rappelle ce qui a été fait à peu près à ce poids', () => {
    expect(lastOnOtherMachine(twice, row(55), 55)).toEqual({ weight: 57.5, reps: 8 });
    expect(lastOnOtherMachine(twice, row(55), 90)).toBeNull();
    // Rien encore fait aujourd'hui : la dernière fois sur une autre machine.
    expect(lastOnOtherMachine(twice, row(55), 0)).toEqual({ weight: 57.5, reps: 8 });
  });
  it('demande à la 3e séance de suite, pas avant', () => {
    expect(becomesUsual(twice, row(55), 55)).toBe(true);
    expect(becomesUsual(twice.slice(0, 3), row(55), 55)).toBe(false);
    expect(becomesUsual([...twice, session('2026-12-18', [row(40)])], row(55), 55)).toBe(false);
  });
  it('après un « Non », ne redemande pas à la séance suivante', () => {
    expect(becomesUsual([...twice, session('2026-12-18', [row(55, 10, other)])], row(55), 55)).toBe(false);
  });
  it('devenir l’habituelle échange les deux, sans toucher aux charges, et se défait', () => {
    const next = makeUsual(twice, row(55), 55);
    expect(next.map(s => !!s.sets[0].otherMachine)).toEqual([true, true, false, false]);
    expect(next.map(s => s.sets[0].weight)).toEqual([40, 40, 55, 57.5]);
    expect(lastPerformance(next, 't', 'Leg press')?.weights).toEqual([57.5]);
    expect(unusualLoad(next, [row(55)])).toBeNull();
    expect(makeUsual(next, row(40), 40).map(s => !!s.sets[0].otherMachine)).toEqual([false, false, true, true]);
  });
  it('l’ancienne machine redevenue habituelle retrouve tout son historique', () => {
    const a = [30, 40, 50, 60].map((w, i) => session(`2026-11-0${i + 1}`, [row(w)]));
    const b = [90, 90].map((w, i) => session(`2026-11-1${i}`, [row(w, 10, other)]));
    const onB = makeUsual([...a, ...b], row(90), 90, 'x');
    expect(onB.map(s => !!s.sets[0].otherMachine)).toEqual([true, true, true, true, false, false]);
    const back = makeUsual(onB, row(45), 45, 'y');
    expect(back.map(s => !!s.sets[0].otherMachine)).toEqual([false, false, false, false, true, true]);
  });
});

describe('seconde relecture', () => {
  const squat = (weight: number, completed = true) => row(weight, 5, { exerciseId: 's', exerciseName: 'Squat', equipment: 'barre', completed });
  it('plus rien à comparer d’un côté : ni -100 %, ni « en dessous », pour elle comme pour les amis', () => {
    const before = session('2026-12-01', [row(40), squat(80)]);
    for (const skipped of [[], [squat(80, false)]]) {
      const now = session('2026-12-08', [row(55, 10, other), ...skipped]);
      expect(fairPair(now.sets, before.sets)).toEqual([[], []]);
      expect(sessionPost(now, appData([before, now])).compare).toBeNull();
      expect(sessionShareCard({ session: now, sessions: [before, now], workoutTypes: [], simple: false }).tonnageGainPct).toBeNull();
    }
  });
  it('plus léger que toutes les séries d’habitude : à part, même si une charge préremplie reste à faire', () => {
    const pyramid = [session('2026-12-01', [row(35), row(40), row(45)])];
    expect(unusualLoad(pyramid, [row(28), row(28), row(45, 10, { completed: false })])).toMatchObject({ weight: 28, usual: 45 });
    // Le début normal d'une pyramide, arrêtée là, reste sur la machine habituelle.
    expect(unusualLoad(pyramid, [row(35), row(40, 10, { completed: false }), row(45, 10, { completed: false })])).toBeNull();
  });
  it('annuler remet les marques d’avant et garde le reste', () => {
    const before = [...usual, session('2026-12-12', [row(55, 10, other)]), session('2026-12-15', [row(55, 10, other)])];
    const after = makeUsual(before, row(55), 55, 'x');
    const added = session('2026-12-20', [row(50)]);
    const back = restoreMarks([...after, added], before);
    expect(back.map(s => !!s.sets[0].otherMachine)).toEqual([false, false, true, true, false]);
    expect(back[0].sets[0].otherMachineGroup).toBeUndefined();
    expect(back[4]).toBe(added);
  });
  it('un exercice fait seulement sur une autre machine reste proposé en séance libre', () => {
    expect(knownExercises([session('2026-12-01', [row(55, 10, other)])])).toMatchObject([{ exerciseName: 'Leg press', equipment: 'machine' }]);
  });
});

describe('le seuil selon la charge', () => {
  // Première charge qui déclenche, vers le haut et vers le bas, à 10 reps.
  it.each([[10, 17.5, 5], [15, 22.5, 7.5], [20, 27.5, 12.5], [40, 50, 30], [60, 75, 47.5], [80, 100, 62.5], [100, 125, 80]])(
    '%s kg : à part dès %s ou %s', (from, up, down) => {
      const past = [session('2026-12-01', [row(from)])];
      const apart = (w: number) => unusualLoad(past, [row(w)]) !== null;
      expect([apart(up), apart(up - 2.5), apart(down), apart(down + 2.5)]).toEqual([true, false, true, false]);
    });
  it('5 → 10 kg est à part, 2,5 → 5 non', () => {
    expect(unusualLoad([session('2026-12-01', [row(5)])], [row(10)])).not.toBeNull();
    expect(unusualLoad([session('2026-12-01', [row(5)])], [row(7.5)])).toBeNull();
    expect(unusualLoad([session('2026-12-01', [row(2.5)])], [row(5)])).toBeNull();
  });
  it('après une ou plusieurs semaines basses, on compare au meilleur déjà fait, pas à la dernière fois', () => {
    const at = (...weights: number[]) => weights.map((w, i) => session(`2026-10-${10 + i}`, [row(w)]));
    expect(unusualLoad(at(20, 20, 15), [row(25)])).toBeNull();
    expect(unusualLoad(at(20, 20, 15, 15, 15, 15, 15), [row(25)])).toBeNull();
    // Vraiment au-dessus de tout ce qui a été fait : la question se pose, avec le bon repère.
    expect(unusualLoad(at(20, 20, 15), [row(30)])).toMatchObject({ weight: 30, usual: 20 });
    // Un poids fait à part, sur une autre machine, ne compte pas comme déjà fait.
    expect(unusualLoad([...at(20, 20), session('2026-10-20', [row(30, 10, other)])], [row(30)])).toMatchObject({ usual: 20 });
  });
  it('une vieille charge isolée (faute de frappe, autre machine) ne cache pas la question', () => {
    const odd = [60, 30, 30, 30, 30].map((w, i) => session(`2026-10-${10 + i}`, [row(w)]));
    expect(unusualLoad(odd, [row(60)])).toMatchObject({ weight: 60, usual: 30 });
    // Faite deux fois, elle compte comme déjà faite.
    const twice = [60, 60, 30, 30, 30].map((w, i) => session(`2026-10-${10 + i}`, [row(w)]));
    expect(unusualLoad(twice, [row(60)])).toBeNull();
  });
  it('vers le bas, seules les dernières séances comptent : les débuts légers ne cachent pas une autre machine', () => {
    const grown = [15, 40, 40, 40].map((w, i) => session(`2026-10-${10 + i}`, [row(w)]));
    expect(unusualLoad(grown, [row(25)])).toMatchObject({ weight: 25, usual: 40 });
  });
  it('un cran de 5 kg de plus reste une progression', () => {
    for (const [from, to] of [[10, 15], [15, 20], [20, 25]]) expect(unusualLoad([session('2026-12-01', [row(from)])], [row(to)])).toBeNull();
  });
});

describe('plus de deux machines', () => {
  const day = (weight: number, more = {}) => ({ weight, reps: 10, ...more });
  it('chaque machine garde son numéro, même en progressant dessus : la plus proche gagne', () => {
    expect(numberMachines([day(55), day(90), day(65), day(75), day(90)])).toEqual([1, 2, 1, 1, 2]);
  });
  it('plus léger avec plus de reps reste la même machine', () => {
    expect(numberMachines([day(55, { reps: 8 }), day(40, { reps: 20 })])).toEqual([1, 1]);
  });
  it('un deload ou un échauffement seul rejoint la plus proche sans créer de machine', () => {
    expect(numberMachines([day(33, { vague: true }), day(55), day(20, { vague: true }), day(100)])).toEqual([1, 1, 1, 2]);
    expect(numberMachines([day(20, { vague: true })])).toEqual([1]);
  });
  it('les anciennes machines habituelles restent chacune d’un bloc', () => {
    expect(numberMachines([day(30, { group: 'x' }), day(60, { group: 'x' }), day(20)])).toEqual([1, 1, 2]);
    expect(numberMachines([day(50, { group: 'x' }), day(55, { group: 'y' }), day(50, { group: 'x' })])).toEqual([1, 2, 1]);
  });
  it('à la 3e machine, le compte des séances de suite repart de zéro et l’habituelle reste 40', () => {
    const all = [...usual, session('2026-12-10', [row(55, 10, other)]), session('2026-12-12', [row(55, 10, other)])];
    expect(unusualLoad(all, [row(90)])).toMatchObject({ weight: 90, usual: 40 });
    expect(becomesUsual(all, row(90), 90)).toBe(false);
    expect(lastPerformance(all, 't', 'Leg press')?.weights).toEqual([40]);
  });
});

describe('d’abord l’unilatéral', () => {
  it('moitié, double, ou rien', () => {
    const load = (weight: number, usual: number, more: Partial<SetLog> = {}) => sideGuess({ weight, usual, set: row(weight, 10, more) });
    expect(load(20, 40)).toBe('now');
    expect(load(40, 20)).toBe('before');
    expect(load(55, 40)).toBeNull();
    expect(load(40, 20, { unilateral: true })).toBe('both');
    expect(load(20, 40, { unilateral: true })).toBeNull();
  });
  it('un nom qui dit déjà unilatéral : jamais « des deux côtés »', () => {
    expect(sideGuess({ weight: 40, usual: 20, set: row(40, 10, { exerciseName: 'Leg curl uni', unilateral: true }) })).toBeNull();
  });
  it('la 3e fois de suite : les deux d’avant reviennent sur l’habituelle, avec le bon côté', () => {
    const before = [session('2026-12-01', [row(40)]), session('2026-12-02', [row(20, 10, other)]), session('2026-12-03', [row(20, 10, other)])];
    const next = backFromApart(before, before, row(20), 20, true);
    expect(next.map(s => [!!s.sets[0].unilateral, !!s.sets[0].otherMachine])).toEqual([[false, false], [true, false], [true, false]]);
  });
});
