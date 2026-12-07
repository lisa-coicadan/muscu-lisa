import { describe, it, expect } from 'vitest';
import { parseSessionNotes, parseMultiSessionNotes } from './notesParser';

const one = (line: string) => parseSessionNotes(`Push\n${line}`);
const first = (line: string) => one(line).exercises[0];

describe('rep and set spellings', () => {
  it('reads a rep range as its lower bound (8–10 → 8, never an odd 9)', () => {
    expect(first('Développé couché : 3 × 6–10')).toMatchObject({ name: 'Développé couché', sets: 3, reps: 6 });
    expect(first('Squat 3x8-12')).toMatchObject({ name: 'Squat', sets: 3, reps: 8 });
    expect(first('Tractions 3 x 8 à 12 reps')).toMatchObject({ name: 'Tractions', sets: 3, reps: 8 });
    expect(first('Oiseau 3 × 12–20')).toMatchObject({ reps: 12 });
  });

  it('reads a set range as its middle value (rounded up)', () => {
    expect(first('Barre au front : 2 à 3 x 10 à 12 reps')).toMatchObject({ sets: 3, reps: 10 });
  });

  it('does not take "à 10kg" after the reps for a range', () => {
    expect(first('Développé militaire 4x12 à 10kg')).toMatchObject({ sets: 4, reps: 12, weight: 10 });
  });

  it('reads "4 séries de 8", "4 sets of 8" and "3*8"', () => {
    expect(first('Squat 4 séries de 8')).toMatchObject({ name: 'Squat', sets: 4, reps: 8 });
    expect(first('Squat 4 sets of 8')).toMatchObject({ name: 'Squat', sets: 4, reps: 8 });
    expect(first('Squat 3*8')).toMatchObject({ name: 'Squat', sets: 3, reps: 8 });
    expect(first('Curl biceps — 2 séries de 8–12, puis dropset sur la dernière')).toMatchObject({
      name: 'Curl biceps', sets: 2, reps: 8, dropset: true,
    });
  });

  it('keeps "reps" out of the name', () => {
    expect(first('Squat 4x8 reps')).toMatchObject({ name: 'Squat', sets: 4, reps: 8 });
  });

  it('reads "3x8 x 60kg", "(60kg)" and "@ 60"', () => {
    expect(first('Squat 3x8 x 60kg')).toMatchObject({ name: 'Squat', sets: 3, reps: 8, weight: 60 });
    expect(first('Squat 3x8 (60kg)')).toMatchObject({ name: 'Squat', sets: 3, reps: 8, weight: 60 });
    expect(first('Squat 3x8 @ 60')).toMatchObject({ name: 'Squat', sets: 3, reps: 8, weight: 60 });
  });

  it('drops RPE/RIR and an "@8" effort marker instead of polluting the name', () => {
    expect(first('Squat 4x8 RPE 8')).toMatchObject({ name: 'Squat', sets: 4, reps: 8 });
    expect(first('Squat 4x5 @8')).toMatchObject({ name: 'Squat', sets: 4, reps: 5 });
    expect(first('Squat 4x5 @8').weight).toBeUndefined();
  });

  it('reads different reps per set ("3x10/10/8") as that many sets of the first count', () => {
    expect(first('Dips 3x10/10/8')).toMatchObject({ name: 'Dips', sets: 3, reps: 10 });
  });

  it('reads a time-based set: reps hold the seconds, flagged timed', () => {
    expect(first('Gainage 3x45s')).toMatchObject({ name: 'Gainage', sets: 3, reps: 45, timed: true });
  });

  it('a bare number after the numbers is a load, never part of the name (Lisa, 07/12)', () => {
    expect(first('Squat 3x5 40')).toMatchObject({ name: 'Squat', sets: 3, reps: 5, weight: 40 });
  });

  it('a lone "N reps" is read as reps with sets unknown', () => {
    expect(first('Oiseau 12 reps')).toMatchObject({ name: 'Oiseau', sets: 0, reps: 12 });
  });
});

describe('rest and comments are dropped', () => {
  it('cuts rest, then a trailing comment sentence', () => {
    expect(first('Développé incliné (haltères) : 3 x 8 à 10 reps, repos 2 min. Faisceau claviculaire des pectoraux.')).toMatchObject({
      name: 'Développé incliné (haltères)', sets: 3, reps: 8,
    });
  });

  it('keeps "chaque bras" / "RPE" out of the name', () => {
    const ex = first('Curl 3x10 chaque bras');
    expect(ex).toMatchObject({ name: 'Curl', sets: 3, reps: 10, unilateral: true });
  });

  it('still reports plain sentences as unrecognized', () => {
    const r = parseSessionNotes('Push\nFais 3 séries de travail de 5, 3 puis 1 répétition.\nEnchaîne les deux exercices sans repos.');
    expect(r.exercises).toHaveLength(0);
    expect(r.unrecognizedLines).toHaveLength(2);
  });
});

describe('methods are recognized as hints', () => {
  it('5/3/1 on a line without numbers (sets/reps left to the method)', () => {
    const ex = first('5/3/1 — Développé couché (barre) : selon cycle 5/3/1 (dernière série AMRAP), repos 3 min. Poussée horizontale principale.');
    expect(ex).toMatchObject({ name: 'Développé couché (barre)', sets: 0, reps: 0, method: '531' });
    expect(ex.amrap).toBeUndefined();
  });

  it('dropset phrase is removed and flagged, and its "+" is not a superset', () => {
    const ex = first('Extension triceps poulie haute (corde ou barre) : 3 x 10 à 12 reps + 1 dropset sur la 3e série, repos 1 min 15. Finition triceps.');
    expect(ex).toMatchObject({ name: 'Extension triceps poulie haute (corde ou barre)', sets: 3, reps: 10, dropset: true });
    expect(ex.supersetGroupId).toBeUndefined();
  });

  it('cluster "3 séries de (3 x 3 reps)"', () => {
    const ex = first('Cluster — Rowing barre ou tirage lourd : 3 séries de (3 x 3 reps), 15 à 20 s intra-cluster et 2 min 30 entre séries.');
    expect(ex).toMatchObject({ sets: 3, reps: 3, method: 'cluster', clusterMiniSets: 3 });
    expect(ex.name).toBe('Rowing barre ou tirage lourd');
  });

  it('cluster "3 × (4 + 4 + 4)" is not read as a superset', () => {
    const ex = first('Rowing machine — cluster 3 × (4 + 4 + 4)');
    expect(ex).toMatchObject({ name: 'Rowing machine', sets: 3, reps: 4, method: 'cluster', clusterMiniSets: 3 });
    expect(ex.supersetGroupId).toBeUndefined();
  });

  it('EMOM, with the duration before or after the name', () => {
    expect(first('Leg curl — EMOM 6 minutes')).toMatchObject({ name: 'Leg curl', method: 'emom', emomMinutes: 6, sets: 6 });
    expect(first('EMOM 8 min — Oiseau ou face pull : 12 à 15 reps chaque minute')).toMatchObject({
      name: 'Oiseau ou face pull', method: 'emom', emomMinutes: 8, reps: 12,
    });
  });

  it('unilateral phrases are removed from the name and flagged', () => {
    expect(first('Fentes bulgares — 3 × 8–10 par jambe (unilatéral)')).toMatchObject({
      name: 'Fentes bulgares', sets: 3, reps: 8, unilateral: true,
    });
    expect(first('Tirage vertical unilatéral : 3 x 10 à 12 reps par côté')).toMatchObject({
      name: 'Tirage vertical', unilateral: true,
    });
    expect(first('Leg curl : 3 × 10–12 / côté')).toMatchObject({ name: 'Leg curl', unilateral: true });
  });

  it('AMRAP outside 5/3/1', () => {
    expect(first('Tractions 3x8 AMRAP')).toMatchObject({ name: 'Tractions', amrap: true });
  });
});

describe('supersets', () => {
  it('"Superset : A + B — 3 × 12–20 chacun" shares sets and reps', () => {
    const r = one('Superset : élévations latérales + extension triceps à la poulie — 3 × 12–20 chacun');
    expect(r.exercises).toHaveLength(2);
    const [a, b] = r.exercises;
    expect(a).toMatchObject({ name: 'élévations latérales', sets: 3, reps: 12, supersetRole: 'A' });
    expect(b).toMatchObject({ name: 'extension triceps à la poulie', sets: 3, reps: 12, supersetRole: 'B' });
    expect(a.supersetGroupId).toBe(b.supersetGroupId);
  });

  it('pairs "Superset A1" with the following "Superset A2"', () => {
    const r = parseSessionNotes(
      'Push\nSuperset A1 — Élévations latérales (câble ou haltères) : 3 x 12 à 15 reps, enchaîné sans pause avec A2.\nSuperset A2 — Écarté poulie ou butterfly : 3 x 12 à 15 reps, repos 1 min 30 après A2.',
    );
    expect(r.exercises).toHaveLength(2);
    const [a, b] = r.exercises;
    expect(a).toMatchObject({ name: 'Élévations latérales (câble ou haltères)', sets: 3, reps: 12, supersetRole: 'A' });
    expect(b).toMatchObject({ name: 'Écarté poulie ou butterfly', sets: 3, reps: 12, supersetRole: 'B' });
    expect(a.supersetGroupId).toBe(b.supersetGroupId);
  });

  it('a lone "Superset A1" with no partner stays a normal exercise', () => {
    const r = parseSessionNotes('Push\nSuperset A1 — Curl : 3x10\nDips 3x10');
    expect(r.exercises[0].supersetGroupId).toBeUndefined();
  });

  it('without the "Superset" word, a shared spec after clause B is still rejected', () => {
    const r = one('développé militaire + 3x8 dips');
    expect(r.exercises).toHaveLength(0);
  });
});

describe('alternatives and names', () => {
  it('keeps the full name and lists the options', () => {
    const ex = first('Tractions ou tirage vertical : 3 × 6–12');
    expect(ex.name).toBe('Tractions ou tirage vertical');
    expect(ex.alternatives).toEqual(['Tractions', 'tirage vertical']);
  });

  it('does not treat equipment in parentheses as alternatives', () => {
    const ex = first('Développé couché (barre ou haltères) 4 × 6–8');
    expect(ex.alternatives).toBeUndefined();
    expect(ex.name).toBe('Développé couché (barre ou haltères)');
  });

  it('a "+10kg" added weight is a weight, not a superset', () => {
    expect(first('Tractions lestées +10kg 4x6')).toMatchObject({ name: 'Tractions lestées', sets: 4, reps: 6, weight: 10 });
  });
});

describe('session names', () => {
  it('cuts a description after a dash or in parentheses', () => {
    expect(parseSessionNotes('Push — pectoraux, épaules, triceps\nDips 3x10').sessionName).toBe('Push');
    expect(parseSessionNotes('Séance 1 : Push (Pectoraux, Épaules)\nDips 3x10').sessionName).toBe('Push');
  });

  it('strips a weekday or "Jour N" prefix', () => {
    expect(parseSessionNotes('Lundi : Push\nDips 3x10').sessionName).toBe('Push');
    expect(parseSessionNotes('Jour 1 : Pull\nDips 3x10').sessionName).toBe('Pull');
  });

  it('keeps "Séance A" whole instead of turning it into "A"', () => {
    expect(parseSessionNotes('Séance A\nDips 3x10').sessionName).toBe('Séance A');
    expect(parseSessionNotes('Séance A : Push\nDips 3x10').sessionName).toBe('Push');
  });
});

describe('several sessions in one paste', () => {
  it('splits on "Jour N" and weekday markers', () => {
    const r = parseMultiSessionNotes('Jour 1 : Push\nDips 3x10\nJour 2 : Pull\nTractions 3x8');
    expect(r.map(s => s.sessionName)).toEqual(['Push', 'Pull']);
    const w = parseMultiSessionNotes('Lundi : Push\nDips 3x10\nMercredi : Pull\nTractions 3x8');
    expect(w.map(s => s.sessionName)).toEqual(['Push', 'Pull']);
  });

  it('splits on lone title lines between blank lines (ChatGPT style)', () => {
    const text = [
      'Push — pectoraux, épaules, triceps', '',
      '* Développé couché : 3 × 6–10', '* Élévations latérales : 3 × 12–20', '',
      'Pull — dos', '',
      '* Tractions ou tirage vertical : 3 × 6–12',
    ].join('\n');
    const r = parseMultiSessionNotes(text);
    expect(r.map(s => s.sessionName)).toEqual(['Push', 'Pull']);
    expect(r[0].exercises.map(e => e.name)).toEqual(['Développé couché', 'Élévations latérales']);
    expect(r[1].exercises).toHaveLength(1);
    expect(r[1].unrecognizedLines).toEqual([]);
  });

  it('does not split a single session whose exercises are separated by blank lines', () => {
    const r = parseMultiSessionNotes('Push\n\nDips 3x10\n\nDéveloppé couché 3x8');
    expect(r).toHaveLength(1);
    expect(r[0].exercises).toHaveLength(2);
  });
});

describe('tables (Excel / Gemini)', () => {
  it('reads tab-separated rows and skips the header row', () => {
    const text = [
      'Séance 1 : Push (Pectoraux, Épaules, Triceps)',
      'Exercice\tSéries × Reps\tRepos\tFocus / Note',
      'Développé couché (barre ou haltères)\t4 × 6–8\t2 min 30–3 min\tMouvement principal',
      'Élévations latérales\t4 × 12–15\t1 min\tFaisceau latéral',
    ].join('\n');
    const r = parseSessionNotes(text);
    expect(r.sessionName).toBe('Push');
    expect(r.unrecognizedLines).toEqual([]);
    expect(r.exercises).toMatchObject([
      { name: 'Développé couché (barre ou haltères)', sets: 4, reps: 6 },
      { name: 'Élévations latérales', sets: 4, reps: 12 },
    ]);
  });

  it('reads method hints that live in the spec cell', () => {
    const text = [
      'Séance 2 : Pull',
      'Format / Exercice\tSéries × Reps\tRepos\tFocus / Note',
      'Extension triceps poulie haute\t3 × 10–12 + 1 dropset sur la 3e\t1 min 15\tDropset final',
      'Leg curl\t3 × 10–12 / côté\t1 min\tIsolation',
      '5/3/1 — Squat (barre)\tSelon cycle 5/3/1 (dernière série AMRAP)\t3 min\tMouvement principal',
      'EMOM 8 min — Oiseau / face pull\tChaque minute : 12–15 reps\tReste de la minute\tVolume',
    ].join('\n');
    const r = parseSessionNotes(text);
    expect(r.unrecognizedLines).toEqual([]);
    expect(r.exercises[0]).toMatchObject({ name: 'Extension triceps poulie haute', sets: 3, reps: 10, dropset: true });
    expect(r.exercises[1]).toMatchObject({ name: 'Leg curl', unilateral: true });
    expect(r.exercises[2]).toMatchObject({ name: 'Squat (barre)', method: '531' });
    expect(r.exercises[3]).toMatchObject({ method: 'emom', emomMinutes: 8, reps: 12 });
  });

  it('reads a markdown pipe table and ignores its separator row', () => {
    const text = 'Push\n| Exercice | Séries × Reps |\n|---|---|\n| Squat | 4 × 6–8 |';
    const r = parseSessionNotes(text);
    expect(r.exercises).toMatchObject([{ name: 'Squat', sets: 4, reps: 6 }]);
    expect(r.unrecognizedLines).toEqual([]);
  });
});

describe('a full ChatGPT program with methods', () => {
  it('reads Push/Pull/Legs with numbered lines and method sentences', () => {
    const text = [
      'Push', '',
      '1. Développé couché — 5/3/1',
      'Fais 3 séries de travail de 5, 3 puis 1 répétition, en augmentant la charge.',
      '2. Développé incliné avec haltères — 3 × 8–12',
      '3. Superset : élévations latérales + extension triceps à la poulie — 3 × 12–20 chacun',
      'Enchaîne les deux exercices sans repos, puis repose-toi 60–90 secondes.',
      '4. Développé épaules — 3 × 8–12', '',
      'Pull', '',
      '1. Tractions ou tirage vertical — 3 × 6–12',
      '2. Rowing à la machine — cluster 3 × (4 + 4 + 4)',
      '3. Curl biceps — 2 séries de 8–12, puis dropset sur la dernière',
      '4. Leg curl — EMOM 6 minutes',
    ].join('\n');
    const r = parseMultiSessionNotes(text);
    expect(r.map(s => s.sessionName)).toEqual(['Push', 'Pull']);
    const [push, pull] = r;
    expect(push.exercises.map(e => e.name)).toEqual([
      'Développé couché', 'Développé incliné avec haltères', 'élévations latérales', 'extension triceps à la poulie', 'Développé épaules',
    ]);
    expect(push.exercises[0]).toMatchObject({ method: '531' });
    expect(push.exercises[2].supersetGroupId).toBe(push.exercises[3].supersetGroupId);
    expect(push.unrecognizedLines).toHaveLength(2); // the two instruction sentences
    expect(pull.exercises.map(e => e.method)).toEqual([undefined, 'cluster', undefined, 'emom']);
    expect(pull.exercises[2]).toMatchObject({ sets: 2, reps: 8, dropset: true });
  });
});

describe('unilatéral : « un côté à la fois »', () => {
  it('reconnaît les formulations courantes', () => {
    for (const l of ['Fentes 3x10 un côté à la fois', 'Rowing haltère 3x10, un bras à la fois', 'Split squat 3x8 côté par côté', 'Curl 3x12 une jambe à la fois']) {
      const r = parseSessionNotes(`Séance\n${l}`);
      expect(r.exercises[0]?.unilateral, l).toBe(true);
    }
  });
});

describe('dropset collé aux répétitions', () => {
  it('« 3x8 dropset » garde ses 8 répétitions', () => {
    const e = parseSessionNotes('Push\nDips 3x8 dropset').exercises[0];
    expect([e.sets, e.reps, e.dropset]).toEqual([3, 8, true]);
    const f = parseSessionNotes('Push\nDips 2x8-12 dropset').exercises[0];
    expect([f.sets, f.reps, f.dropset]).toEqual([2, 8, true]);
  });
});
