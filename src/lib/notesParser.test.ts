import { describe, it, expect } from 'vitest';
import { parseSessionNotes, parseMultiSessionNotes } from './notesParser';

describe('parseSessionNotes', () => {
  it('parses the session name from the first non-exercise line', () => {
    const result = parseSessionNotes('Push\nDéveloppé couché : 3x8');
    expect(result.sessionName).toBe('Push');
  });

  it('strips a "séance N :" prefix from the session name', () => {
    expect(parseSessionNotes('séance 1 : Push\nDéveloppé couché : 3x8').sessionName).toBe('Push');
    expect(parseSessionNotes('Séance : Pull\nTractions : 3x8').sessionName).toBe('Pull');
  });

  it('strips a trailing colon from a "séance N Nom :" title too', () => {
    expect(parseSessionNotes('séance 1 push :\nDéveloppé couché : 3x8').sessionName).toBe('push');
  });

  it('a first line that is clearly an exercise is kept, and the session is called « Séance 1 » (Lisa, 07/12)', () => {
    const result = parseSessionNotes('Développé couché : 3x8');
    expect(result.sessionName).toBe('Séance 1');
    expect(result.exercises).toHaveLength(1);
  });

  it('accepts "Nom : SxR", "Nom SxR" and "SxR Nom" order', () => {
    const result = parseSessionNotes(
      'Push\nDéveloppé couché : 3x8\nDéveloppé militaire 4x12\n3x10 Overhead press'
    );
    expect(result.exercises).toEqual([
      { name: 'Développé couché', sets: 3, reps: 8 },
      { name: 'Développé militaire', sets: 4, reps: 12 },
      { name: 'Overhead press', sets: 3, reps: 10 },
    ]);
  });

  it('recognizes weight only when followed by "kg"', () => {
    const result = parseSessionNotes(
      'Push\nDéveloppé militaire : 4x12 @10kg\ndev militaire 4x12 à 10kg\nSquat 3x5 40'
    );
    expect(result.exercises[0]).toEqual({ name: 'Développé militaire', sets: 4, reps: 12, weight: 10 });
    expect(result.exercises[1]).toEqual({ name: 'dev militaire', sets: 4, reps: 12, weight: 10 });
    // "40" with no "kg" must NOT be read as a weight
    expect(result.exercises[2]).toEqual({ name: 'Squat', sets: 3, reps: 5, weight: 40 });
  });

  it('parses a superset where both sides state their own sets x reps', () => {
    const result = parseSessionNotes(
      'Push\nOverhead press 3x12 + Élévations latérales 3x10'
    );
    expect(result.exercises).toHaveLength(2);
    const [a, b] = result.exercises;
    expect(a).toMatchObject({ name: 'Overhead press', sets: 3, reps: 12, supersetRole: 'A' });
    expect(b).toMatchObject({ name: 'Élévations latérales', sets: 3, reps: 10, supersetRole: 'B' });
    expect(a.supersetGroupId).toBe(b.supersetGroupId);
  });

  it('parses a superset where the second clause has only a rep count (inherits sets from the first)', () => {
    const result = parseSessionNotes(
      'Push\n3x 12 overhead press + 10 élévations laterales'
    );
    expect(result.exercises).toHaveLength(2);
    const [a, b] = result.exercises;
    expect(a).toMatchObject({ name: 'overhead press', sets: 3, reps: 12 });
    expect(b).toMatchObject({ name: 'élévations laterales', sets: 3, reps: 10 });
    expect(a.supersetGroupId).toBe(b.supersetGroupId);
  });

  it('extracts weight on the second superset clause instead of losing it to the reps regex', () => {
    const result = parseSessionNotes(
      'Push\n3x12 Développé militaire + 20kg Élévations latérales'
    );
    expect(result.exercises).toHaveLength(2);
    const [a, b] = result.exercises;
    expect(a).toMatchObject({ name: 'Développé militaire', sets: 3, reps: 12 });
    // Previously: weight lost, reps wrongly read as 20, name polluted with "kg".
    expect(b).toMatchObject({ name: 'Élévations latérales', sets: 3, weight: 20 });
    expect(b.reps).toBe(0);
    expect(a.supersetGroupId).toBe(b.supersetGroupId);
  });

  it('three or more exercises joined with "+", each with its numbers, are listed one by one (Lisa, 07/12)', () => {
    const result = parseSessionNotes('Push\n3x8 Développé + 3x8 Tractions + 3x8 Dips');
    expect(result.exercises.map(e => e.name)).toEqual(['Développé', 'Tractions', 'Dips']);
    expect(result.exercises.every(e => !e.supersetGroupId)).toBe(true);
  });

  it('three "+" parts without their own numbers are still refused rather than mangled', () => {
    const result = parseSessionNotes('Push\n3x8 Développé + Tractions + Dips');
    expect(result.exercises).toHaveLength(0);
    expect(result.unrecognizedLines).toHaveLength(1);
  });

  it('flags lines that match no pattern instead of guessing', () => {
    const result = parseSessionNotes(
      'Push\nDéveloppé couché : 3x8\nne pas oublier de bien manger avant\nune ligne sans aucun chiffre'
    );
    expect(result.exercises).toHaveLength(1);
    expect(result.unrecognizedLines).toEqual([
      'ne pas oublier de bien manger avant',
      'une ligne sans aucun chiffre',
    ]);
  });

  it('accepts bullet markers on exercise lines', () => {
    const result = parseSessionNotes('Push\n- Développé couché : 3x8\n* Dips : 3x10\n• Squat 4x5');
    expect(result.exercises.map(e => e.name)).toEqual(['Développé couché', 'Dips', 'Squat']);
  });

  it('strips a numbered-list marker ("1.", "2)") the same way as a bullet, so it never pollutes the name', () => {
    const result = parseSessionNotes('Push\n1. Développé couché : 3x8\n2) Dips : 3x10');
    expect(result.exercises.map(e => e.name)).toEqual(['Développé couché', 'Dips']);
  });

  it('strips a trailing em-dash (iOS smart-punctuation auto-converts "--" to "—")', () => {
    const result = parseSessionNotes('Push\nDéveloppé couché — 3x8');
    expect(result.exercises).toEqual([{ name: 'Développé couché', sets: 3, reps: 8 }]);
  });

  it('ignores blank lines', () => {
    const result = parseSessionNotes('Push\n\n\nDéveloppé couché : 3x8\n\n');
    expect(result.exercises).toHaveLength(1);
    expect(result.unrecognizedLines).toHaveLength(0);
  });

  it('handles a fully empty input', () => {
    const result = parseSessionNotes('');
    expect(result).toEqual({ sessionName: null, exercises: [], unrecognizedLines: [] });
  });

  it('reads a lone "Nx" as sets with reps left unknown (0, to fill in)', () => {
    const result = parseSessionNotes('Pull\n4x tractions');
    expect(result.exercises).toEqual([{ name: 'tractions', sets: 4, reps: 0 }]);
  });

  it('reads a lone "xN" as reps with sets left unknown (0, to fill in)', () => {
    const result = parseSessionNotes('Pull\nx12 tractions');
    expect(result.exercises).toEqual([{ name: 'tractions', sets: 0, reps: 12 }]);
  });

  it('strips checklist-style brackets from any line, including the session name', () => {
    const result = parseSessionNotes('[ ] Push\n[x] Développé couché : 3x8\n[]Dips : 3x10');
    expect(result.sessionName).toBe('Push');
    expect(result.exercises).toEqual([
      { name: 'Développé couché', sets: 3, reps: 8 },
      { name: 'Dips', sets: 3, reps: 10 },
    ]);
  });

  it('rejects the whole line — including a valid clause A — when clause B has no usable name', () => {
    const result = parseSessionNotes('Push\n3x8 Squat + 10kg');
    expect(result.exercises).toHaveLength(0);
    expect(result.unrecognizedLines).toEqual(['3x8 Squat + 10kg']);
  });

  it('rejects the whole line when clause A itself has no sets/reps, even if clause B does', () => {
    const result = parseSessionNotes('Push\ndéveloppé militaire + 3x8 dips');
    expect(result.exercises).toHaveLength(0);
    expect(result.unrecognizedLines).toEqual(['développé militaire + 3x8 dips']);
  });

  it('parses a French decimal-comma weight ("10,5kg")', () => {
    const result = parseSessionNotes('Push\nDéveloppé couché : 3x8 à 10,5kg');
    expect(result.exercises).toEqual([{ name: 'Développé couché', sets: 3, reps: 8, weight: 10.5 }]);
  });

  it('parses a period-decimal weight ("10.5kg") the same as the French comma form', () => {
    const result = parseSessionNotes('Push\nDéveloppé couché : 3x8 à 10.5kg');
    expect(result.exercises).toEqual([{ name: 'Développé couché', sets: 3, reps: 8, weight: 10.5 }]);
  });

  it('recognizes the most natural "SxR WEIGHTkg" phrasing with no "à"/"@" marker at all', () => {
    const result = parseSessionNotes('Push\nSquat 3x10 80kg');
    expect(result.exercises).toEqual([{ name: 'Squat', sets: 3, reps: 10, weight: 80 }]);
  });
});

describe('parseMultiSessionNotes', () => {
  it('splits a paste of several "Séance : Nom" blocks into one result per session', () => {
    const results = parseMultiSessionNotes(
      'Séance 1 Push :\nDéveloppé couché : 3x8\n\nSéance 2 Pull :\nTractions : 3x8'
    );
    expect(results).toHaveLength(2);
    expect(results[0].sessionName).toBe('Push');
    expect(results[0].exercises).toEqual([{ name: 'Développé couché', sets: 3, reps: 8 }]);
    expect(results[1].sessionName).toBe('Pull');
    expect(results[1].exercises).toEqual([{ name: 'Tractions', sets: 3, reps: 8 }]);
  });

  it('falls back to a single session when there is no "Séance" marker (existing single-paste behavior)', () => {
    const results = parseMultiSessionNotes('Push\nDéveloppé couché : 3x8');
    expect(results).toHaveLength(1);
    expect(results[0].sessionName).toBe('Push');
  });

  it('falls back to a single session when only one "Séance" marker is present', () => {
    const results = parseMultiSessionNotes('Séance : Push\nDéveloppé couché : 3x8');
    expect(results).toHaveLength(1);
    expect(results[0].sessionName).toBe('Push');
  });

  it('handles three or more sessions in one paste', () => {
    const results = parseMultiSessionNotes(
      'Séance : Push\nDips : 3x10\nSéance : Pull\nTractions : 3x8\nSéance : Legs\nSquat : 3x5'
    );
    expect(results.map(r => r.sessionName)).toEqual(['Push', 'Pull', 'Legs']);
  });

  it('yields a session with 0 exercises when all its lines are unrecognized', () => {
    const results = parseMultiSessionNotes(
      'Séance : Push\nne pas oublier de bien manger\nSéance : Pull\nTractions : 3x8'
    );
    expect(results).toHaveLength(2);
    expect(results[0].sessionName).toBe('Push');
    expect(results[0].exercises).toHaveLength(0);
    expect(results[0].unrecognizedLines).toEqual(['ne pas oublier de bien manger']);
    expect(results[1].exercises).toHaveLength(1);
  });
});


describe('« max dips » et tiret entre deux exercices', () => {
  const read = (line: string) => parseSessionNotes(`Push\nSquat 3x5\n${line}`);
  it('« max dips » = dips au maximum de reps ; « max dips ou max tractions » propose les deux', () => {
    expect(read('max dips').exercises[1]).toMatchObject({ name: 'dips', maxReps: true });
    expect(read('Max dips ou max tractions').exercises[1]).toMatchObject({ maxReps: true, alternatives: ['dips', 'tractions'] });
  });
  it('« 3x10 overhead press - 3x12 curl barre » est un superset, avec ses séries propres', () => {
    const [, a, b] = read('3x10 overhead press - 3x12 curl barre').exercises;
    expect(a).toMatchObject({ name: 'overhead press', sets: 3, reps: 10 });
    expect(b).toMatchObject({ name: 'curl barre', sets: 3, reps: 12 });
    expect(a.supersetGroupId).toBeTruthy();
    expect(a.supersetGroupId).toBe(b.supersetGroupId);
  });
  it('« Overhead press 3x10 - Curl barre 3x12 » aussi ; « Dips 3x8 - lourd » reste un seul exercice', () => {
    const [, a, b] = read('Overhead press 3x10 - Curl barre 3x12').exercises;
    expect(a.supersetGroupId).toBe(b.supersetGroupId);
    expect(read('Dips 3x8 - lourd').exercises).toHaveLength(2);
  });
});

describe('fourchettes de répétitions, durées et cas limites relevés à l’essai de décembre', () => {
  const first = (text: string) => parseSessionNotes(`Séance\n${text}`).exercises[0];

  it('« 3x12-15 » garde 12 et mémorise la fourchette écrite pour prévenir', () => {
    expect(first('Squat 3x12-15')).toMatchObject({ name: 'Squat', sets: 3, reps: 12, repsRange: '12-15' });
  });

  it('« 15-20 reps » garde aussi la borne basse et la fourchette', () => {
    expect(first('Squat 3 séries de 15-20 reps')).toMatchObject({ reps: 15, repsRange: '15-20' });
  });

  it('sans fourchette, rien n’est mémorisé', () => {
    expect(first('Squat 3x12').repsRange).toBeUndefined();
  });

  it('« Gainage 3x45s » : 45 secondes (durée), pas 45 répétitions', () => {
    expect(first('Gainage 3x45s')).toMatchObject({ name: 'Gainage', sets: 3, reps: 45, timed: true });
  });

  it('une charge écrite (60kg) est lue par le lecteur', () => {
    expect(first('Dév couché 4x10 60kg')).toMatchObject({ sets: 4, reps: 10, weight: 60 });
  });

  it.each(['Superset curl/triceps 3x12', 'Superset curl / triceps 3x12', 'Superset curl & triceps 3x12', 'SS curl/triceps 3x12', 'Superset curl et triceps 3x12'])(
    '« %s » : deux exercices liés (A et B), 3x12 chacun',
    line => {
      const [a, b] = parseSessionNotes(`Push\n${line}`).exercises;
      expect(a).toMatchObject({ name: 'curl', sets: 3, reps: 12, supersetRole: 'A' });
      expect(b).toMatchObject({ name: 'triceps', sets: 3, reps: 12, supersetRole: 'B' });
      expect(a.supersetGroupId).toBeTruthy();
      expect(a.supersetGroupId).toBe(b.supersetGroupId);
    },
  );

  it('sans le mot « superset », « Dips/pompes 3x12 » reste un seul exercice (c’est un nom)', () => {
    const { exercises } = parseSessionNotes('Push\nDips/pompes 3x12');
    expect(exercises).toHaveLength(1);
    expect(exercises[0].name).toBe('Dips/pompes');
  });

  it('« Squat 5/3/1 » en 1re ligne est un exercice en 5/3/1, pas le nom de la séance', () => {
    const r = parseSessionNotes('Squat 5/3/1\nDips 3x10');
    expect(r.sessionName).toBe('Séance 1');
    expect(r.exercises.map(e => [e.name, e.method])).toEqual([['Squat', '531'], ['Dips', undefined]]);
  });

  it('« Squat 531 » seul : un exercice 5/3/1 dans une séance sans titre', () => {
    const r = parseSessionNotes('Squat 531');
    expect(r.sessionName).toBe('Séance 1');
    expect(r.exercises.map(e => [e.name, e.method])).toEqual([['Squat', '531']]);
  });

  it('un titre avec un chiffre mais sans méthode reste un titre', () => {
    expect(parseSessionNotes('Push 2\nDips 3x10').sessionName).toBe('Push 2');
  });
});

describe('« en cluster » / « en EMOM » ne restent pas dans le nom', () => {
  const first = (text: string) => parseSessionNotes(`Séance\n${text}`).exercises[0];
  it('« Dips en cluster » donne « Dips »', () => {
    expect(first('Dips en cluster')).toMatchObject({ name: 'Dips', method: 'cluster' });
  });
  it('« Squat en EMOM 10 min » donne « Squat »', () => {
    expect(first('Squat en EMOM 10 min')).toMatchObject({ name: 'Squat', method: 'emom' });
  });
});
