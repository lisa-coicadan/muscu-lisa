import { describe, it, expect } from 'vitest';
import { addExercise, buildWorkoutTypes, draftsFromNotes } from './onboardingProgram';
import { equipmentInDoubt, suggestEquipment } from './equipment';
import { parseSessionNotes } from './notesParser';

// Deux programmes réels collés au premier démarrage (08/12/2026).
const LISTE = "haut du corps 1 : \n\n* handstand \n* 4x chest pull ups ou muscle up élastique\n* 3x10 dips \n* 3x10 rowing bucheron \n* 3x10 curl haltères\n\n\nhaut du corps 2 : \n\n* 4x tractions (lestée puis à vide) \n* 3x10 dev militaire \n* 3x12 élévations latérales\n* 3x12 poulie triceps \n* L sit et gainage banane \n\n\nbas du corps 1 : (squat force, barre libre)\n\n* squat en force\n* 3x10 RDL barre \n* 4x10 hip trust barre\n* 3x15 banc lombaire \n\n\nbas du corps 2 : \n\n* 4x10 fentes bulgares smith \n* 3x10 squat smith pieds avancés \n* 3x10 step up \n* 3x10 leg curl\n";
const PYRAMIDES = "push -> lundi 11h\n\n* 15-12-10-8 dev couché \n\n+ 8-10-12-15 pompes (2 min)\n\n* 15-12-10 dev incline \n\n+ 10-12-15 dips bancs (1min 30)\n\n* 15-12-10 dev Arnold\n\n+ 1’ élévations latérales (1min 30)\n\n* 3x12 pull over haltère \n\n+ 3x12 thruster aux haltères (1min 30)\n\nlegs -> jeudi 8h\n\n* 10-12-15-20 squat \n\n+ chaise max (1min 30) 1-1-1-1\n\n* 15-12-10 fentes smith \n\n+ 10-12-12+12 goblet squat (2min)\n\n* 12-10-10+10-10+10 leg press (2min)\n* 8+8-8+8-8+8+8 leg extension \n\n+ 3x12 sdt jambe tendu (2min)\n\ndos -> samedi 8h\n\n* 4x8 dead lift (2min) \n* 8+8-8+10-8+12 tirage vertical supination (2min)\n* 3x8 rowing bûcheron (lent)\n\n+ 12-12-8+8 tirage horizontal (2min)\n\n* 12-12-8+8 tirage vertical neutre \n\n+ 3x12 tirage menton barre (1min 30)\n\nfesses -> dimanche 13h\n\n* 6x20 hip trust (1m30)\n* 4x12 fentes marches (1m30)\n* 3x12-12+12 press (2min)\n* 3x12 sdt jambe tendu \n\n+ 10-25-30 abducteur (1m30)\n";

const resume = (texte: string) => draftsFromNotes(texte).map(s => ({ nom: s.name, n: s.exercises.length, rejet: s.rejected }));

describe('notes : listes à puces, pyramides et « + » à la ligne', () => {
  it('4 séances, y compris les exercices écrits sans chiffres', () => {
    expect(resume(LISTE)).toEqual([
      { nom: 'haut du corps 1', n: 5, rejet: [] },
      { nom: 'haut du corps 2', n: 5, rejet: [] },
      { nom: 'bas du corps 1', n: 4, rejet: [] },
      { nom: 'bas du corps 2', n: 4, rejet: [] },
    ]);
  });

  it('« pieds » n’est pas un dropset', () => {
    const e = draftsFromNotes(LISTE)[3].exercises[1];
    expect(e.name).toBe('squat smith pieds avancés');
    expect(e.dropset).toBeUndefined();
  });

  it('aucune ligne perdue dans le programme en pyramides', () => {
    const d = draftsFromNotes(PYRAMIDES);
    expect(d.map(s => s.exercises.length)).toEqual([8, 7, 6, 5]);
    expect(d.flatMap(s => s.rejected)).toEqual([]);
  });

  it('« + » à la ligne lie en superset ; « 8+8 » est un dropset ; « max 1-1-1-1 » = 4 × max', () => {
    const [push, legs] = draftsFromNotes(PYRAMIDES);
    const [a, b] = push.exercises;
    expect([a.sets, a.reps, a.supersetRole, b.sets, b.reps, b.supersetRole]).toEqual([4, 15, 'A', 4, 8, 'B']);
    expect(b.supersetGroupId).toBe(a.supersetGroupId);
    expect(legs.exercises[1]).toMatchObject({ name: 'chaise', sets: 4, maxReps: true });
    expect(legs.exercises[4]).toMatchObject({ name: 'leg press', sets: 4, reps: 12, dropset: true });
  });

  it('développé militaire proposé aux haltères, overhead press à la barre', () => {
    expect(suggestEquipment('dev militaire')).toBe('halteres');
    expect(suggestEquipment('overhead press')).toBe('barre');
  });
});

describe('drop set écrit « 3x10+10 » et ajout à la main', () => {
  it('3 séries de 10, premier palier à 10 répétitions', () => {
    const drafts = draftsFromNotes('Legs\n3x10+10 leg press');
    expect(drafts[0].exercises).toHaveLength(1);
    expect(drafts[0].exercises[0]).toMatchObject({ name: 'leg press', sets: 3, reps: 10, dropset: true, dropStep: 0 });
    expect(buildWorkoutTypes(drafts, 'complete', 'p')[0].exercises[0].dropSet).toEqual({ stepReps: 0 });
  });

  it('un exercice ajouté : lu avec ses chiffres, ou à compléter', () => {
    const [s] = draftsFromNotes('Legs\nsquat 3x8');
    expect(addExercise(s, 'dips 3x10').exercises[1]).toMatchObject({ name: 'dips', sets: 3, reps: 10 });
    expect(addExercise(s, 'handstand').exercises[1]).toMatchObject({ name: 'handstand', sets: 0, reps: 0 });
    expect(addExercise(s, '  ').exercises).toHaveLength(1);
  });
});

describe('superset avec le second exercice à la ligne', () => {
  it('« + pompes 10 » prend les séries du dessus', () => {
    const [a, b] = draftsFromNotes('Push\ndev couché 3x8\n+ pompes 10')[0].exercises;
    expect(b).toMatchObject({ name: 'pompes', sets: 3, reps: 10, supersetRole: 'B', supersetGroupId: a.supersetGroupId });
  });
});

describe('matériel demandé seulement en cas de doute', () => {
  it.each(['leg press', 'poulie triceps', 'squat smith', 'rowing bucheron', 'dips', 'pompes', 'leg curl'])('%s : choisi d’office', name => {
    expect(equipmentInDoubt(name)).toBe(false);
  });
  it.each(['squat', 'dev couché', 'dev militaire'])('%s : on demande', name => {
    expect(equipmentInDoubt(name)).toBe(true);
  });
});

describe('tiret qui enchaîne un second exercice', () => {
  const read = (line: string) => parseSessionNotes(`Jambes\n${line}`).exercises;

  it('« fentes smith - chaise » : superset, la chaise est au temps', () => {
    const [a, b] = read('* 4x8-10 fentes smith - chaise');
    expect(a.name.toLowerCase()).toBe('fentes smith');
    expect(b.name.toLowerCase()).toBe('chaise');
    expect(a.supersetGroupId).toBe(b.supersetGroupId);
    expect(a.supersetGroupId).toBeTruthy();
    expect(b).toMatchObject({ sets: 4, reps: 0, timed: true });
  });

  it('« curl haltère banc - 10 marteau » : superset', () => {
    const [a, b] = read('3x10 curl haltère banc - 10 marteau');
    expect(b.name.toLowerCase()).toBe('marteau');
    expect(b).toMatchObject({ sets: 3, reps: 10, supersetGroupId: a.supersetGroupId });
  });

  it('« chaise 45s » : 45 secondes, le nom reste « chaise »', () => {
    expect(read('4x8 fentes smith - chaise 45s')[1]).toMatchObject({ name: 'chaise', reps: 45, timed: true });
  });

  it('un commentaire après un tiret ne crée pas de superset', () => {
    expect(read('3x8 squat - lourd')).toHaveLength(1);
  });
});

describe('chaise et marteau : pas de question sur le matériel', () => {
  it('chaise sans matériel, marteau aux haltères', () => {
    expect(equipmentInDoubt('chaise')).toBe(false);
    expect(equipmentInDoubt('marteau')).toBe(false);
    expect(suggestEquipment('marteau')).toBe('halteres');
  });
});

describe('écritures proches du 5/3/1 et des secondes', () => {
  const read = (line: string) => parseSessionNotes(`Haut\n${line}`).exercises;

  it.each(['dips lestés en 5/3/1', 'dips lestés 5-3-1', 'dips lestés méthode 5 3 1', 'dips lestés : 531', 'dips lestés (Wendler)', 'dips lestés avec la méthode 5.3.1', '5/3/1 dips lestés'])('%s', line => {
    expect(read(line)).toEqual([expect.objectContaining({ name: 'dips lestés', method: '531' })]);
  });

  it.each(['+ 1’ planche', '+ 60’’ planche', "+ 60'' planche", '- 60’’ planche'])('relevé de jambes %s : superset, 60 s de planche', suite => {
    const [a, b] = read(`3x10 relevé de jambes ${suite}`);
    expect(b).toMatchObject({ name: 'planche', reps: 60, timed: true, supersetGroupId: a.supersetGroupId });
  });
});

describe('détail des méthodes écrites dans les notes', () => {
  const methode = (line: string) => buildWorkoutTypes(draftsFromNotes(`Haut\n${line}`), 'complete', 'p')[0].exercises[0];

  it.each(['EMOM 10 min squat', 'emom squat 10 min', 'squat emom 10 minutes'])('%s : 10 minutes, le nom reste « squat »', line => {
    expect(methode(line)).toMatchObject({ name: 'squat', method: { type: 'emom', durationMinutes: 10 } });
  });

  it.each([['3x(4+4+4) squat', 3, [4, 4, 4]], ['4 séries de 5+3+2 squat', 4, [5, 3, 2]], ['3 séries de (3 x 3) squat', 3, [3, 3, 3]]])('%s : les mini-séries sont reprises', (line, series, reps) => {
    const m = methode(line as string).method as { numSeries: number; miniSeries: { reps: number }[] };
    expect(m.numSeries).toBe(series);
    expect(m.miniSeries.map(x => x.reps)).toEqual(reps);
  });
});
