import { describe, expect, it } from 'vitest';
import { lastVersusOthers, sessionFamily, sessionLines } from './sessionFamily';
import { AppData, DEFAULT_APP_DATA, SessionLog, WorkoutType } from './types';
import { FREE_SESSION } from './freeSession';

const fam = (n: string) => sessionFamily(n).family;

describe('type d\'une séance d\'après son nom', () => {
  it.each([
    ['push', ['Push', 'PUSH A', 'push1', 'PushB', 'Séance push 1', 'Push force', 'Push day', 'Poussée', 'Push (pecs épaules triceps)', 'Pecs triceps', 'Pecs / épaules / triceps', 'Upper push', 'Pushday']],
    ['pull', ['Pull', 'Pull B', 'Tirage', 'Jour tirer', 'Dos biceps', 'Pull - dos & biceps', 'Tirage A', 'Tirage force', 'Dos bras', 'Dos biceps avant-bras', 'Dos / biceps / arrière épaules', 'Pullday']],
    ['legs', ['Leg', 'Legs', 'Leg day', 'Jambes', 'Séance jambe 2', 'Quadri ischios', 'Cuisses fesses', 'Legs (quadri, ischios)', 'Legs A (quadri)', 'Legs B (fessiers)']],
    ['upper', ['Upper', 'Upper body A', 'Haut du corps', 'Haut', 'Upper pecs dos', 'Pecs dos épaules', 'Partie haute', 'Train supérieur', 'Membres supérieurs']],
    ['lower', ['Lower', 'Lower body', 'Bas du corps 2', 'Bas', 'Partie basse', 'Train inférieur', 'Lower A quadri']],
    ['fesses', ['Fesses', 'Fessiers', 'Fesses ischios', 'Fessiers / ischio-jambiers', 'Glutes', 'Lower fessiers', 'Chaîne postérieure']],
    ['cuisses', ['Cuisses', 'Quadriceps', 'Quads', 'Jambes quadri']],
    ['epaules-bras', ['Épaules bras', 'Epaule / bras', 'Shoulders & arms', 'Épaules biceps triceps']],
    ['pecs-dos', ['Pecs dos', 'Dos pecs', 'Chest & back', 'Pectoraux - dos']],
    ['full', ['Full body', 'Fullbody B', 'Corps entier']],
    ['bras', ['Bras', 'Arms', 'Biceps triceps']],
  ])('%s', (family, names) => {
    expect(names.map(n => [n, fam(n)])).toEqual(names.map(n => [n, family]));
  });

  it('ne confond pas un exercice, un mélange ou un autre nom avec un type', () => {
    ['Squat lourd', 'Back squat', 'Leg press', 'Tirage vertical', 'Push ups', 'Push pull', 'Jambes épaules', 'Abdos'].forEach(n => expect(fam(n)).toMatch(/^=/));
    expect(new Set(['Push', 'Pull', 'Legs', 'Lower', 'Cuisses', 'Fesses'].map(fam)).size).toBe(6);
    expect(fam('Haut du dos')).toBe('dos');
  });
});

let n = 0;
const s = (date: string, name: string, program: string, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `${name}-${date}`, date, workoutTypeId: `gone${n++}`, workoutTypeName: name, programId: program, startTime: 0,
  sets: [{ exerciseId: 'e', exerciseName: 'Squat', setNumber: 1, reps: 5, weight: 60, completed: true }], ...extra,
});
const type = (name: string, programId: string): WorkoutType => ({ id: `${programId}${name}`, name, color: '', exercises: [], programId });
const lines = (sessions: SessionLog[], extra: Partial<AppData> = {}) =>
  Object.fromEntries(sessionLines({ ...DEFAULT_APP_DATA, workoutTypes: [], ...extra, sessions }).map(l => [l.label, l.points.map(p => p.date.slice(5))]));

describe('lignes par type de séance', () => {
  it('suit la même séance d\'un programme à l\'autre malgré un nom différent, et marque le changement', () => {
    const list = [s('2026-10-01', 'Séance push 1', 'p1'), s('2026-11-01', 'Push force', 'p2'), s('2026-11-08', 'Push force', 'p2')];
    expect(lines(list)).toEqual({ 'Push force': ['10-01', '11-01', '11-08'] });
    expect(sessionLines({ ...DEFAULT_APP_DATA, sessions: list })[0].points.map(p => p.newProgram)).toEqual([false, true, false]);
  });

  it('Push A et Push B gardent leur ligne et reprennent chacune l\'ancienne Push', () => {
    expect(lines([s('2026-10-01', 'Push', 'p1'), s('2026-11-01', 'Push A', 'p2'), s('2026-11-03', 'Push B', 'p2')]))
      .toEqual({ 'Push B': ['10-01', '11-03'], 'Push A': ['10-01', '11-01'] });
  });

  it('A suit A et B suit B ; une C sans suite reste à part', () => {
    expect(lines([
      s('2026-10-01', 'Push A', 'p1'), s('2026-10-03', 'Push B', 'p1'), s('2026-10-05', 'Push C', 'p1'),
      s('2026-11-01', 'Poussée 1', 'p2'), s('2026-11-03', 'Poussée 2', 'p2'),
    ])).toEqual({ 'Poussée 2': ['10-03', '11-03'], 'Poussée 1': ['10-01', '11-01'], 'Push C': ['10-05'] });
  });

  it('A suit A même quand un mot s\'ajoute à la lettre', () => {
    expect(lines([s('2026-10-01', 'Legs A', 'p1'), s('2026-10-03', 'Legs B', 'p1'), s('2026-11-01', 'Legs A (quadri) lourd', 'p2'), s('2026-11-03', 'Legs B (fessiers)', 'p2')]))
      .toEqual({ 'Legs B (fessiers)': ['10-03', '11-03'], 'Legs A (quadri) lourd': ['10-01', '11-01'] });
  });

  it('une séance d\'un ancien programme ne réunit pas A et B du programme actif', () => {
    expect(Object.keys(lines([s('2026-11-01', 'Push A', 'p2'), s('2026-11-03', 'Push B', 'p2'), s('2026-11-05', 'Push', 'p1')], { activeProgramId: 'p2' })).sort())
      .toEqual(['Push A', 'Push B']);
  });

  it('garde le trait si la première séance du nouveau programme est à 0 kg', () => {
    const empty = s('2026-11-01', 'Push', 'p2');
    empty.sets[0].weight = 0;
    const [l] = sessionLines({ ...DEFAULT_APP_DATA, sessions: [s('2026-10-01', 'Push', 'p1'), empty, s('2026-11-05', 'Push', 'p2')] });
    expect(l.points.map(p => p.newProgram)).toEqual([false, true]);
  });

  it('A et B d\'avant se rejoignent dans une Push seule', () => {
    expect(lines([s('2026-10-01', 'Push A', 'p1'), s('2026-10-03', 'Push B', 'p1'), s('2026-11-01', 'Push', 'p2')]))
      .toEqual({ Push: ['10-01', '10-03', '11-01'] });
  });

  it('sépare dès la première séance du nouveau programme, d\'après ce qu\'il propose', () => {
    expect(lines([s('2026-10-01', 'Push A', 'p1'), s('2026-10-03', 'Push B', 'p1'), s('2026-11-01', 'Push A', 'p2')],
      { workoutTypes: [type('Push A', 'p2'), type('Push B', 'p2')] }))
      .toEqual({ 'Push A': ['10-01', '11-01'], 'Push B': ['10-03'] });
  });

  it('laisse de côté deload, test de max et séance libre', () => {
    const test = s('2026-11-05', 'Push', 'p1');
    test.sets[0].isTestMax = true;
    expect(lines([
      s('2026-11-01', 'Push', 'p1'), s('2026-11-03', 'Push', 'p1', { isDeload: true }), test,
      s('2026-11-07', FREE_SESSION.name, 'p1', { workoutTypeId: FREE_SESSION.id }),
    ])).toEqual({ Push: ['11-01'] });
  });

  it('un autre nom garde sa propre ligne', () => {
    expect(lines([s('2026-11-01', 'Abdos', 'p1'), s('2026-11-03', 'Push', 'p1')])).toEqual({ Push: ['11-03'], Abdos: ['11-01'] });
  });
});

describe('dernière séance face à la moyenne des autres', () => {
  it('calcule, et ne dit rien avec une seule séance', () => {
    expect(lastVersusOthers([{ tonnage: 5900 }, { tonnage: 5850 }, { tonnage: 6150 }])).toBe(5);
    expect(lastVersusOthers([{ tonnage: 5900 }])).toBeNull();
    expect(lastVersusOthers([])).toBeNull();
  });
});
