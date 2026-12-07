import { describe, it, expect } from 'vitest';
import { parseMultiSessionNotes, parseSessionNotes, notesNotice } from './notesParser';

// Five real-world layouts (ChatGPT-style program notes) with 5/3/1, superset, dropset,
// cluster, EMOM and unilateral lines. The summary lists, per session, the name and each
// exercise as [name, sets, reps, flags].
const NOTES: Record<string, string> = {
  n1: "PUSH\n- Développé couché — 5/3/1 : semaine 1 = 3 × 5, semaine 2 = 3 × 3, semaine 3 = 5/3/1 répétitions; semaine 4 légère.\n- Développé incliné haltères — 3 × 8–12\n- Superset A\n  - Élévations latérales — 3 × 12–20\n  - Extension triceps poulie — 3 × 10–15\n- Dips — 2 × 8–12; dernière série en dropset : baisse la charge et continue proprement.\nPULL\n- Tractions ou tirage vertical — 3 × 6–12\n- Rowing machine — cluster : 3 × (4 + 4 + 4), avec 15–20 s entre mini-séries\n- Face pull — 3 × 12–20\n- Curl incliné — 3 × 8–12\nLEGS\n- Squat — 3 × 6–10\n- Soulevé de terre roumain — 3 × 8–12\n- Fentes bulgares — 3 × 8–10 par jambe (unilatéral)\n- Leg curl — EMOM 6 min : 8 répétitions au début de chaque minute, repos le temps restant.\n- Mollets — 3 × 12–20\n",
  n2: "PUSH — pecs / épaules / triceps\n- [ ] Développé militaire debout — 5/3/1, cycle de 4 semaines\n- [ ] Développé couché haltères — 3 × 8–10\n- [ ] Superset x 3 tours : écartés poulie 12–15 + pushdown triceps 10–15\n- [ ] Élévations latérales — 2 × 15–20, puis dropset sur la dernière série\nPULL — dos / biceps\n- [ ] Tirage vertical prise neutre — 3 × 8–12\n- [ ] Rowing poitrine appuyée — cluster 3 × 12 : 4 reps, 15 s, 4 reps, 15 s, 4 reps\n- [ ] Oiseau machine — 3 × 12–20\n- [ ] Curl barre EZ — 3 × 8–12\nLEGS — jambes / fessiers\n- [ ] Presse à cuisses — 3 × 8–12\n- [ ] Soulevé de terre roumain — 3 × 8–10\n- [ ] Step-up — 3 × 8 par côté (unilatéral)\n- [ ] Leg extension — EMOM 8 min : 8 reps chaque minute\n- [ ] Mollets assis — 3 × 12–20\n",
  n3: "PUSH (A)\n1. DC : 5/3/1 — suivre les % du cycle; pas d’échec.\n2. Incliné machine : 3 séries de 8 à 12.\n3. SS × 3 — élévations lat. 15–20 + extension triceps corde 12–15.\n4. Écartés poulie : 2 × 12–15 + DS sur la dernière (−25 % de charge, reps propres).\nPULL (B)\n1. Tractions assistées : 3 × 6–10.\n2. Rowing poulie basse : cluster 3 × (5 / 5 / 5), 15 s entre blocs de 5.\n3. Face pull : 3 × 15–20.\n4. Curl marteau : 3 × 10–12.\nLEGS (C)\n1. Hack squat : 3 × 6–10.\n2. Hip thrust : 3 × 8–12.\n3. Fente arrière : 3 × 8–10 / jambe — unilatéral.\n4. Leg curl assis : EMOM 6′, 8–10 reps au début de chaque minute.\n5. Mollets presse : 3 × 12–20.\nSS = superset; DS = dropset. Repos : 2–3 min sur les gros exercices, 60–90 s sur les accessoires.\n",
  n4: "PUSH\nExercice\tPrescription\nDéveloppé couché\t5/3/1 selon la semaine du cycle\nDéveloppé incliné haltères\t3 × 8–12\nSuperset : élévations latérales + extension triceps\t3 × 15–20 + 3 × 10–15\nÉcartés machine\t2 × 12–15, puis dropset sur la dernière\n\n\nPULL\nExercice\tPrescription\nTirage vertical\t3 × 8–12\nRowing haltère\tCluster : 3 séries de 4 + 4 + 4 reps, 20 s entre mini-séries\nFace pull\t3 × 12–20\nCurl pupitre\t3 × 10–15\n\n\nLEGS\nExercice\tPrescription\nSquat avant\t3 × 6–10\nSoulevé de terre roumain\t3 × 8–12\nPresse une jambe\t3 × 10 / côté — unilatéral\nLeg extension\tEMOM 7 min : 8 reps/minute\nMollets debout\t3 × 12–20\n",
  n5: "PUSH\n- Développé couché : 5/3/1 — appliquer le cycle hebdomadaire, max d’entraînement prudent.\n- Développé incliné : 3 × 8–12.\n- Superset, 3 tours : élévations latérales × 15 + extension triceps × 12.\n- Dips assistés : 2 × 8–12; dernière série dropset en réduisant la difficulté.\nPULL\n- Tirage vertical : 3 × 8–12.\n- Rowing barre : cluster, 4 reps + 15 s repos + 4 reps + 15 s + 4 reps; faire 3 clusters.\n- Oiseau poulie : 3 × 15–20.\n- Curl haltères : 3 × 10–12.\nLEGS\n- Presse : 3 × 8–12.\n- Soulevé de terre roumain : 3 × 8–10.\n- Split squat : 3 × 8 par jambe (unilatéral).\n- Leg curl : EMOM 8 min — 6 à 8 reps au début de chaque minute.\n- Mollets assis : 3 × 12–20.\n",
};

function summary(text: string) {
  return parseMultiSessionNotes(text).map(r => ({
    session: r.sessionName,
    exercises: r.exercises.map(e => [
      e.name, e.sets, e.reps,
      [e.method, e.dropset && 'dropset', e.unilateral && 'unilateral', e.supersetRole && `ss${e.supersetRole}`].filter(Boolean).join(','),
    ]),
    rejected: r.unrecognizedLines.length,
  }));
}

describe('real-world note layouts', () => {
  it('n1', () => {
    expect(summary(NOTES.n1)).toEqual([{"session":"Push","exercises":[["Développé couché",0,0,"531"],["Développé incliné haltères",3,8,""],["Élévations latérales",3,12,"ssA"],["Extension triceps poulie",3,10,"ssB"],["Dips",2,8,"dropset"]],"rejected":0},{"session":"Pull","exercises":[["Tractions ou tirage vertical",3,6,""],["Rowing machine",3,4,"cluster"],["Face pull",3,12,""],["Curl incliné",3,8,""]],"rejected":0},{"session":"Legs","exercises":[["Squat",3,6,""],["Soulevé de terre roumain",3,8,""],["Fentes bulgares",3,8,"unilateral"],["Leg curl",6,8,"emom"],["Mollets",3,12,""]],"rejected":0}]);
  });

  it('n2', () => {
    expect(summary(NOTES.n2)).toEqual([{"session":"Push","exercises":[["Développé militaire debout",0,0,"531"],["Développé couché haltères",3,8,""],["écartés poulie",3,12,"ssA"],["pushdown triceps",3,10,"ssB"],["Élévations latérales",2,15,"dropset"]],"rejected":0},{"session":"Pull","exercises":[["Tirage vertical prise neutre",3,8,""],["Rowing poitrine appuyée",3,4,"cluster"],["Oiseau machine",3,12,""],["Curl barre EZ",3,8,""]],"rejected":0},{"session":"Legs","exercises":[["Presse à cuisses",3,8,""],["Soulevé de terre roumain",3,8,""],["Step-up",3,8,"unilateral"],["Leg extension",8,8,"emom"],["Mollets assis",3,12,""]],"rejected":0}]);
  });

  it('n3', () => {
    expect(summary(NOTES.n3)).toEqual([{"session":"Push","exercises":[["DC",0,0,"531"],["Incliné machine",3,8,""],["élévations lat",3,15,"ssA"],["extension triceps corde",3,12,"ssB"],["Écartés poulie",2,12,"dropset"]],"rejected":0},{"session":"Pull","exercises":[["Tractions assistées",3,6,""],["Rowing poulie basse",3,5,"cluster"],["Face pull",3,15,""],["Curl marteau",3,10,""]],"rejected":0},{"session":"Legs","exercises":[["Hack squat",3,6,""],["Hip thrust",3,8,""],["Fente arrière",3,8,"unilateral"],["Leg curl assis",6,8,"emom"],["Mollets presse",3,12,""]],"rejected":1}]);
  });

  it('n4', () => {
    expect(summary(NOTES.n4)).toEqual([{"session":"Push","exercises":[["Développé couché",0,0,"531"],["Développé incliné haltères",3,8,""],["élévations latérales",3,15,"ssA"],["extension triceps",3,10,"ssB"],["Écartés machine",2,12,"dropset"]],"rejected":0},{"session":"Pull","exercises":[["Tirage vertical",3,8,""],["Rowing haltère",3,4,"cluster"],["Face pull",3,12,""],["Curl pupitre",3,10,""]],"rejected":0},{"session":"Legs","exercises":[["Squat avant",3,6,""],["Soulevé de terre roumain",3,8,""],["Presse une jambe",3,10,"unilateral"],["Leg extension",7,8,"emom"],["Mollets debout",3,12,""]],"rejected":0}]);
  });

  it('n5', () => {
    expect(summary(NOTES.n5)).toEqual([{"session":"Push","exercises":[["Développé couché",0,0,"531"],["Développé incliné",3,8,""],["élévations latérales",3,15,"ssA"],["extension triceps",3,12,"ssB"],["Dips assistés",2,8,"dropset"]],"rejected":0},{"session":"Pull","exercises":[["Tirage vertical",3,8,""],["Rowing barre",3,4,"cluster"],["Oiseau poulie",3,15,""],["Curl haltères",3,10,""]],"rejected":0},{"session":"Legs","exercises":[["Presse",3,8,""],["Soulevé de terre roumain",3,8,""],["Split squat",3,8,"unilateral"],["Leg curl",8,6,"emom"],["Mollets assis",3,12,""]],"rejected":0}]);
  });

});

describe('cardio and time-based lines', () => {
  it('sets cardio lines aside instead of making them exercises', () => {
    const r = parseSessionNotes('Push\nDips 3x10\nCourse 30min\nVélo 20 min à 25 km/h');
    expect(r.exercises).toHaveLength(1);
    expect(r.cardioLines).toEqual(['Course 30min', 'Vélo 20 min à 25 km/h']);
    expect(r.unrecognizedLines).toEqual([]);
  });

  it('has no cardioLines key when there is none', () => {
    expect(parseSessionNotes('Push\nDips 3x10').cardioLines).toBeUndefined();
  });

  it('reads time-based sets: seconds, ranges and minutes', () => {
    expect(parseSessionNotes('Push\nGainage 3 × 30–45 s').exercises[0]).toMatchObject({ name: 'Gainage', sets: 3, reps: 30, timed: true });
    expect(parseSessionNotes('Push\nPlanche 3 x 1 min').exercises[0]).toMatchObject({ name: 'Planche', sets: 3, reps: 60, timed: true });
  });
});

describe('titres de séances écrits normalement', () => {
  const noms = (t: string) => parseMultiSessionNotes(t).map(s => [s.sessionName, s.exercises.length]);
  const push = 'Développé couché : 3x8\nDéveloppé militaire 4x12';
  const pull = 'Tractions 4x6\nRowing 3x10';

  it('l’exemple grisé de l’écran donne deux séances', () => {
    expect(noms(`Push\n${push}\n\nPull\n${pull}`)).toEqual([['Push', 2], ['Pull', 2]]);
  });
  it('avec « : », ou sans ligne vide', () => {
    expect(noms(`Push :\n${push}\n\nPull :\n${pull}`)).toEqual([['Push', 2], ['Pull', 2]]);
    expect(noms(`Push\n${push}\nPull\n${pull}`)).toEqual([['Push', 2], ['Pull', 2]]);
  });
  it('noms libres séparés par une ligne vide', () => {
    expect(noms(`Dos et biceps\n${pull}\n\nPecs\n${push}`)).toEqual([['Dos et biceps', 2], ['Pecs', 2]]);
  });
  it('une sous-partie (« Finisher ») ne crée pas de séance', () => {
    expect(noms(`Push\n${push}\n\nFinisher\nDips 3x10`)).toHaveLength(1);
  });
});

describe('écritures demandées par Lisa (07/12)', () => {
  const lire = (t: string) => parseMultiSessionNotes(t).map(s => [s.sessionName, s.exercises.map(e => [e.name, e.sets, e.reps, e.timed ? 's' : e.maxReps ? 'max' : ''].join('|'))]);

  it('sans titre : « Séance 1 », aucun exercice perdu', () => {
    expect(lire('Développé couché 3x8\nDips 3x10')).toEqual([['Séance 1', ['Développé couché|3|8|', 'Dips|3|10|']]]);
  });
  it('deux exercices séparés par une virgule', () => {
    expect(lire('Push\nDéveloppé 3x8, Dips 3x10')).toEqual([['Push', ['Développé|3|8|', 'Dips|3|10|']]]);
    expect(lire('Push\nDéveloppé couché, 3x8, 62,5kg')[0][1]).toHaveLength(1);
  });
  it('le nom sur une ligne, « 3x8 » sur la suivante', () => {
    expect(lire('Push\nDéveloppé couché\n3x8\nDips\n4 séries de 10')).toEqual([['Push', ['Développé couché|3|8|', 'Dips|4|10|']]]);
  });
  it('les mots « séries » et « reps »', () => {
    expect(lire('Bras\nCurl 3 séries 12 reps\nTriceps 12 reps 4 séries')).toEqual([['Bras', ['Curl|3|12|', 'Triceps|4|12|']]]);
  });
  it('ni symboles ni emojis dans les noms', () => {
    expect(lire('## 💪 Push\n✅ Dips 3x10\n\n🔥 **Pull** 🔥\nRowing 3x10')).toEqual([['Push', ['Dips|3|10|']], ['Pull', ['Rowing|3|10|']]]);
  });
  it('« max », « 1min », « 1min30 » ; « 3/10 » reste à corriger à la main', () => {
    expect(lire('Push\nPompes max\nTractions 3 x max\nGainage 1min\nPlanche 3x1min30')).toEqual([['Push', ['Pompes|0|0|max', 'Tractions|3|0|max', 'Gainage|0|60|s', 'Planche|3|90|s']]]);
    expect(parseSessionNotes('Push\nDips 3/10').unrecognizedLines).toEqual(['Dips 3/10']);
  });
  it('une durée de cardio ou de repos ne devient pas un exercice', () => {
    const r = parseSessionNotes('Push\nCourse 30min\nDips 3x10 repos 2min');
    expect(r.exercises).toHaveLength(1);
    expect(r.cardioLines).toEqual(['Course 30min']);
  });
});

describe('deuxième série d’écritures demandées par Lisa (07/12)', () => {
  const ex = (t: string) => parseMultiSessionNotes(t).map(s => [s.sessionName, s.exercises.map(e => `${e.name}|${e.sets}|${e.reps}${e.maxReps ? '|max' : ''}`)]);
  const seul = (l: string) => ex(`Push\n${l}`)[0][1];

  it('« et », et le titre sur la même ligne', () => {
    expect(seul('Dips 3x10 et Pompes 3x15')).toEqual(['Dips|3|10', 'Pompes|3|15']);
    expect(ex('Push : Développé 3x8, Dips 3x10')).toEqual([['Push', ['Développé|3|8', 'Dips|3|10']]]);
  });
  it('plus de 20 séries : on redemande', () => {
    expect(seul('Squat 60x8')).toEqual(['Squat|0|8']);
    expect(seul('Squat 100x3')).toEqual(['Squat|0|3']);
  });
  it('les charges ne polluent ni le nom ni les séries', () => {
    expect(seul('Développé 8x60kg')).toEqual(['Développé|0|8']);
    expect(seul('Développé 3x8 60')).toEqual(['Développé|3|8']);
    expect(seul('Développé 3x8 60 kilos')).toEqual(['Développé|3|8']);
  });
  it('« 3 fois 8 », « 10-10-8 », « 10, 10, 8 », « AMRAP »', () => {
    expect(seul('Dips 3 fois 8')).toEqual(['Dips|3|8']);
    expect(seul('Dips 10-10-8')).toEqual(['Dips|3|10']);
    expect(seul('Dips : 10, 10, 8')).toEqual(['Dips|3|10']);
    expect(seul('Tractions AMRAP')).toEqual(['Tractions|0|0|max']);
  });
  it('un repos en secondes ne rend pas l’exercice « au temps »', () => {
    for (const l of ['Dips — 3 × 10 — repos 90s', 'Dips 3x10 r=90s', 'Dips 3x10 repos 90 sec']) {
      expect(parseSessionNotes(`Push\n${l}`).exercises[0]).toMatchObject({ sets: 3, reps: 10 });
      expect(parseSessionNotes(`Push\n${l}`).exercises[0].timed).toBeFalsy();
    }
  });
  it('« Mon programme » au-dessus de « Push »', () => {
    expect(ex('Mon programme de muscu\nPush\nDips 3x10')).toEqual([['Push', ['Dips|3|10']]]);
  });
  it('des mètres : mis de côté avec le cardio', () => {
    const r = parseSessionNotes('Push\nRameur 3x500m\nMarche du fermier 3x30m\nDips 3x10');
    expect(r.exercises.map(e => e.name)).toEqual(['Dips']);
    expect(r.cardioLines).toHaveLength(2);
  });
});

describe('troisième série d’écritures (07/12)', () => {
  const ex = (t: string) => parseMultiSessionNotes(t).map(s => [s.sessionName, s.exercises.map(e => `${e.name}|${e.sets}|${e.reps}`)]);
  const seul = (l: string) => ex(`Push\n${l}`)[0][1];

  it('« + » à trois et « / » : autant d’exercices', () => {
    expect(seul('Dips 3x10 + Pompes 3x15 + Squat 3x8')).toEqual(['Dips|3|10', 'Pompes|3|15', 'Squat|3|8']);
    expect(seul('Dips 3x10 / Pompes 3x15')).toEqual(['Dips|3|10', 'Pompes|3|15']);
    expect(parseSessionNotes('Push\nDips 3x10 + Pompes 3x15').exercises.every(e => e.supersetGroupId)).toBe(true);
  });
  it('« J1 - Push » / « J2 - Pull » et les groupes musculaires sans ligne vide', () => {
    expect(ex('J1 - Push\nDips 3x10\nJ2 - Pull\nRowing 3x10')).toEqual([['Push', ['Dips|3|10']], ['Pull', ['Rowing|3|10']]]);
    expect(ex('Pecs / triceps\nDips 3x10\nDos / biceps\nRowing 3x10')).toEqual([['Pecs / triceps', ['Dips|3|10']], ['Dos / biceps', ['Rowing|3|10']]]);
  });
  it('parenthèses, fréquence, tours', () => {
    expect(seul('Dips (3x10)')).toEqual(['Dips|3|10']);
    expect(ex('Push : 3x par semaine\nDips 3x10')).toEqual([['Push', ['Dips|3|10']]]);
    expect(seul('3 tours : 10 dips, 15 pompes')).toEqual(['dips|3|10', 'pompes|3|15']);
  });
  it('« Semaine 1 » au-dessus, et « --- » entre deux séances', () => {
    expect(ex('Semaine 1\nPush\nDips 3x10')).toEqual([['Push', ['Dips|3|10']]]);
    const r = parseMultiSessionNotes('Push\nDips 3x10\n---\nPull\nRowing 3x10');
    expect(r.map(s => s.sessionName)).toEqual(['Push', 'Pull']);
    expect(r.flatMap(s => s.unrecognizedLines)).toEqual([]);
  });
  it('on n’explique charges et cardio qu’à qui en a écrit', () => {
    const notice = (t: string) => notesNotice(parseMultiSessionNotes(t));
    expect(notice('Push\nDips 3x10')).toBe('');
    expect(notice('Push\nDips 3x10 20kg')).toMatch(/charges/);
    expect(notice('Push\nDips 3x10 20kg')).not.toMatch(/cardio/i);
    expect(notice('Push\nDips 3x10\nCourse 30min')).toMatch(/cardio/i);
    expect(notice('Push\nDips 3x10\nCourse 30min')).not.toMatch(/charges/);
  });
});
