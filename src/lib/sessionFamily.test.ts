import { describe, expect, it } from 'vitest';
import { evolution, sessionFamily, sessionForm, sessionLines, shownLines } from './sessionFamily';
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

const sets = (...list: [string, number][]) => list.map(([exerciseName, weight], i) => ({ exerciseId: exerciseName, exerciseName, setNumber: i + 1, reps: 10, weight, completed: true }));
const points = (sessions: SessionLog[], extra: Partial<AppData> = {}) => sessionLines({ ...DEFAULT_APP_DATA, workoutTypes: [], ...extra, sessions })[0].points;

describe('écart avec l\'habitude, sur les mêmes exercices', () => {
  it('ignore un exercice sauté ou nouveau', () => {
    const [first, second] = points([
      s('2026-11-01', 'Fesses', 'p', { sets: sets(['RDL', 100], ['Hip thrust', 500]) }),
      s('2026-11-08', 'Fesses', 'p', { sets: sets(['RDL', 110], ['Leg curl', 30]) }),
    ]);
    expect(first).toMatchObject({ change: null, exercises: [] });
    expect(second.change).toBe(10);
    expect(second.exercises).toEqual([{ name: 'RDL', now: 1100, usual: 1000, times: 1 }]);
    expect(second.firstTimes).toEqual(['Leg curl']);
  });

  it('compare à la moyenne des 3 dernières fois, même anciennes', () => {
    const list = [900, 100, 110, 120, 121].map((w, i) => s(`2026-0${i + 1}-01`, 'Push', 'p', { sets: sets(['Dips machine', w]) }));
    expect(points(list)[4].change).toBe(10);
  });

  it('« squat » puis « squat » noté à la barre : le même exercice ; deux séances le même jour dans l\'ordre', () => {
    const [a] = sets(['Squat', 100]), [b] = sets(['Squat', 110]);
    expect(points([
      s('2026-11-08', 'Push', 'p', { id: 'soir', startTime: 2, sets: [{ ...b, equipment: 'barre' }] }), s('2026-11-08', 'Push', 'p', { id: 'matin', startTime: 1, sets: [a] }),
    ]).map(p => p.change)).toEqual([null, 10]);
  });

  it('deux types le même jour : le dernier fait en premier', () => {
    expect(sessionLines({ ...DEFAULT_APP_DATA, workoutTypes: [], sessions: [
      s('2026-11-01', 'Push', 'p'), s('2026-11-08', 'Push', 'p', { startTime: 1 }), s('2026-11-08', 'Pull', 'p', { startTime: 2 }),
    ] }).map(l => l.label)).toEqual(['Pull', 'Push']);
  });

  it('un deload ne compte pas dans l\'habitude', () => {
    expect(points([
      s('2026-11-01', 'Push', 'p', { sets: sets(['RDL', 100]) }), s('2026-11-04', 'Push', 'p', { sets: sets(['RDL', 10]), isDeload: true }),
      s('2026-11-08', 'Push', 'p', { sets: sets(['RDL', 100]) }),
    ]).map(p => p.change)).toEqual([null, 0]);
  });
});

describe('évolution du début à la fin', () => {
  const evo = (...weeks: [string, number][][]) => evolution(points(weeks.map((w, i) => s(`2026-0${i + 1}-01`, 'Push', 'p', { sets: sets(...w) }))));
  it('moyenne des 3 premières fois face aux 3 dernières, et pas seulement la dernière', () => {
    expect(evo([['Dips', 90]], [['Dips', 100]], [['Dips', 110]], [['Dips', 500]], [['Dips', 130]], [['Dips', 130]], [['Dips', 100]])).toBe(20);
  });
  it('jamais la même séance des deux côtés, et un exercice fait une seule fois ne compte pas', () => {
    expect(evo([['RDL', 100], ['Hip thrust', 500]], [['RDL', 300]], [['RDL', 110], ['Leg curl', 30]])).toBe(10);
    expect(evo([['RDL', 100]], [['Leg curl', 30]])).toBeNull();
  });
});

describe('anciennes jambes', () => {
  const squat = sets(['Squat', 80], ['Fentes', 20]), hip = sets(['Hip thrust', 150], ['RDL', 60]);
  const old = [s('2026-10-01', 'jambes (squat)', 'p1', { sets: squat }), s('2026-10-03', 'jambes 2', 'p1', { sets: hip })];

  it('rejoignent cuisses et fesses, par le nom ou par les exercices', () => {
    const now = [s('2026-11-01', 'CUISSE (squat)', 'p2', { sets: sets(['Presse', 90]) }), s('2026-11-03', 'FESSES', 'p2', { sets: hip })];
    expect(lines([...old, ...now])).toEqual({ FESSES: ['10-03', '11-03'], 'CUISSE (squat)': ['10-01', '11-01'] });
  });

  it('restent réunies quand un nouveau programme commence à peine', () => {
    const now = [s('2026-11-01', 'CUISSE (squat)', 'p2', { sets: squat }), s('2026-11-03', 'FESSES', 'p2', { sets: hip })];
    expect(Object.keys(lines([...old, ...now, s('2026-12-01', 'Push', 'p3')], { activeProgramId: 'p3' })).sort()).toEqual(['CUISSE (squat)', 'FESSES', 'Push']);
  });

  it('un mot vague (« force ») ne l\'emporte pas sur les exercices', () => {
    expect(lines([s('2026-10-01', 'Jambes force', 'p1', { sets: hip }), s('2026-11-01', 'Cuisses force', 'p2', { sets: squat }), s('2026-11-03', 'Fessiers', 'p2', { sets: hip })]))
      .toEqual({ Fessiers: ['10-01', '11-03'], 'Cuisses force': ['11-01'] });
  });

  it('restent à part si rien ne se ressemble, ou si le programme en cours a encore des jambes', () => {
    const other = s('2026-10-05', 'jambes 3', 'p1', { sets: sets(['Mollets', 50]) });
    const now = [s('2026-11-01', 'Cuisses', 'p2', { sets: squat }), s('2026-11-03', 'Fesses', 'p2', { sets: hip })];
    expect(lines([other, ...now])).toHaveProperty('jambes 3');
    expect(Object.keys(lines([...old, ...now, s('2026-11-05', 'Legs', 'p2', { sets: squat })])).sort()).toEqual(['Cuisses', 'Fesses', 'Legs']);
  });
});

describe('séances montrées', () => {
  const day = (i: number) => new Date(Date.UTC(2026, 10, 1 + i * 3)).toISOString().slice(0, 10);
  const all = sessionLines({ ...DEFAULT_APP_DATA, workoutTypes: [], sessions: [
    ...Array.from({ length: 14 }, (_, i) => s(day(i), 'Push', 'p')), s('2026-03-01', 'Haut du corps', 'p'),
  ] });
  it('au moins 10 par type, toutes sur « Tout », et un type arrêté seulement sur « Tout »', () => {
    const count = (p: 'week' | 'month' | 'quarter' | 'all') => shownLines(all, p, '2026-12-12').map(l => [l.label, l.points.length]);
    expect(count('week')).toEqual([['Push', 10]]);
    expect(count('month')).toEqual([['Push', 10]]);
    expect(count('quarter')).toEqual([['Push', 14]]);
    expect(count('all')).toEqual([['Push', 14], ['Haut du corps', 1]]);
  });
});

describe('forme', () => {
  it('suit les couleurs choisies par Lisa, l\'ancien RPE servant pour les vieilles séances', () => {
    expect([5, 4, 3, 2, 1].map(f => sessionForm({ feeling: f as 1 })!.tone)).toEqual(['easy', 'easy', 'medium', 'medium', 'hard']);
    expect([5, 6, 7, 8, 9, 10].map(d => sessionForm({ difficulty: d })!.tone)).toEqual(['easy', 'easy', 'medium', 'medium', 'hard', 'hard']);
    expect(sessionForm({ feeling: 1, difficulty: 5 })!.tone).toBe('hard');
    expect(sessionForm({})).toBeNull();
    expect(sessionForm({ difficulty: 9 }, true)).toBeNull();
  });
});
