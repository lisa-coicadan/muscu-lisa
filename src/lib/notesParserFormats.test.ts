import { describe, it, expect } from 'vitest';
import { parseMultiSessionNotes, parseSessionNotes } from './notesParser';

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
    expect(summary(NOTES.n1)).toEqual([{"session": "Push", "exercises": [["Développé couché", 0, 0, "531"], ["Développé incliné haltères", 3, 10, ""], ["Élévations latérales", 3, 16, "ssA"], ["Extension triceps poulie", 3, 13, "ssB"], ["Dips", 2, 10, "dropset"]], "rejected": 0}, {"session": "Pull", "exercises": [["Tractions ou tirage vertical", 3, 9, ""], ["Rowing machine", 3, 4, "cluster"], ["Face pull", 3, 16, ""], ["Curl incliné", 3, 10, ""]], "rejected": 0}, {"session": "Legs", "exercises": [["Squat", 3, 8, ""], ["Soulevé de terre roumain", 3, 10, ""], ["Fentes bulgares", 3, 9, "unilateral"], ["Leg curl", 6, 8, "emom"], ["Mollets", 3, 16, ""]], "rejected": 0}]);
  });

  it('n2', () => {
    expect(summary(NOTES.n2)).toEqual([{"session": "Push", "exercises": [["Développé militaire debout", 0, 0, "531"], ["Développé couché haltères", 3, 9, ""], ["écartés poulie", 3, 14, "ssA"], ["pushdown triceps", 3, 13, "ssB"], ["Élévations latérales", 2, 18, "dropset"]], "rejected": 0}, {"session": "Pull", "exercises": [["Tirage vertical prise neutre", 3, 10, ""], ["Rowing poitrine appuyée", 3, 4, "cluster"], ["Oiseau machine", 3, 16, ""], ["Curl barre EZ", 3, 10, ""]], "rejected": 0}, {"session": "Legs", "exercises": [["Presse à cuisses", 3, 10, ""], ["Soulevé de terre roumain", 3, 9, ""], ["Step-up", 3, 8, "unilateral"], ["Leg extension", 8, 8, "emom"], ["Mollets assis", 3, 16, ""]], "rejected": 0}]);
  });

  it('n3', () => {
    expect(summary(NOTES.n3)).toEqual([{"session": "Push", "exercises": [["DC", 0, 0, "531"], ["Incliné machine", 3, 10, ""], ["élévations lat", 3, 18, "ssA"], ["extension triceps corde", 3, 14, "ssB"], ["Écartés poulie", 2, 14, "dropset"]], "rejected": 0}, {"session": "Pull", "exercises": [["Tractions assistées", 3, 8, ""], ["Rowing poulie basse", 3, 5, "cluster"], ["Face pull", 3, 18, ""], ["Curl marteau", 3, 11, ""]], "rejected": 0}, {"session": "Legs", "exercises": [["Hack squat", 3, 8, ""], ["Hip thrust", 3, 10, ""], ["Fente arrière", 3, 9, "unilateral"], ["Leg curl assis", 6, 9, "emom"], ["Mollets presse", 3, 16, ""]], "rejected": 1}]);
  });

  it('n4', () => {
    expect(summary(NOTES.n4)).toEqual([{"session": "Push", "exercises": [["Développé couché", 0, 0, "531"], ["Développé incliné haltères", 3, 10, ""], ["élévations latérales", 3, 18, "ssA"], ["extension triceps", 3, 13, "ssB"], ["Écartés machine", 2, 14, "dropset"]], "rejected": 0}, {"session": "Pull", "exercises": [["Tirage vertical", 3, 10, ""], ["Rowing haltère", 3, 4, "cluster"], ["Face pull", 3, 16, ""], ["Curl pupitre", 3, 13, ""]], "rejected": 0}, {"session": "Legs", "exercises": [["Squat avant", 3, 8, ""], ["Soulevé de terre roumain", 3, 10, ""], ["Presse une jambe", 3, 10, "unilateral"], ["Leg extension", 7, 8, "emom"], ["Mollets debout", 3, 16, ""]], "rejected": 0}]);
  });

  it('n5', () => {
    expect(summary(NOTES.n5)).toEqual([{"session": "Push", "exercises": [["Développé couché", 0, 0, "531"], ["Développé incliné", 3, 10, ""], ["élévations latérales", 3, 15, "ssA"], ["extension triceps", 3, 12, "ssB"], ["Dips assistés", 2, 10, "dropset"]], "rejected": 0}, {"session": "Pull", "exercises": [["Tirage vertical", 3, 10, ""], ["Rowing barre", 3, 4, "cluster"], ["Oiseau poulie", 3, 18, ""], ["Curl haltères", 3, 11, ""]], "rejected": 0}, {"session": "Legs", "exercises": [["Presse", 3, 10, ""], ["Soulevé de terre roumain", 3, 9, ""], ["Split squat", 3, 8, "unilateral"], ["Leg curl", 8, 7, "emom"], ["Mollets assis", 3, 16, ""]], "rejected": 0}]);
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
    expect(parseSessionNotes('Push\nGainage 3 × 30–45 s').exercises[0]).toMatchObject({ name: 'Gainage', sets: 3, reps: 38, timed: true });
    expect(parseSessionNotes('Push\nPlanche 3 x 1 min').exercises[0]).toMatchObject({ name: 'Planche', sets: 3, reps: 60, timed: true });
  });
});
