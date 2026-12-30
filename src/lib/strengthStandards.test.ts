import { describe, it, expect } from 'vitest';
import { getFranceRecord, getRecordMessage, getLevel, getLevelMessage, getLevelTargets, levelThresholds, levelSource, setLevelPerf, exerciseLevels, reachedLevel, myLevels, otherRecords, EXERCISE_SHARES, OLD_THRESHOLDS, LEVEL_ORDER, isForceFocusExercise, STANDARD_MOVEMENTS, FORCE_ELIGIBLE_MOVEMENTS } from './strengthStandards';
import type { SetLog } from './types';

describe('getFranceRecord', () => {
  it('picks the smallest fitting "under" category', () => {
    const r = getFranceRecord('F', 55, 'Squat');
    expect(r?.categoryLabel).toBe('-57 kg');
    expect(r?.holder).toBe('Jade Jacob');
    // The actual number is the whole point of this feature — a transcription typo in the
    // hand-copied table would slip through if only the label/holder were ever checked.
    expect(r?.recordKg).toBe(188);
  });

  it('picks the exact boundary category (inclusive)', () => {
    const r = getFranceRecord('F', 47, 'Squat');
    expect(r?.categoryLabel).toBe('-47 kg');
    expect(r?.recordKg).toBe(170.5);
  });

  it('falls back to the open "over" category above every bound', () => {
    const r = getFranceRecord('F', 75, 'Tractions lestées');
    expect(r?.categoryLabel).toBe('+70 kg');
    expect(r?.recordKg).toBe(35);
  });

  it('returns null on a genuine gap in the source data', () => {
    // Pas de catégorie homme sous 66 kg en streetlifting : -66 couvre tout le bas.
    expect(getFranceRecord('H', 60, 'Dips lestés')?.categoryLabel).toBe('-66 kg');
    expect(getFranceRecord('H', 90, 'Squat')?.categoryLabel).toBe('-93 kg');
    expect(getFranceRecord('H', 130, 'Squat')?.categoryLabel).toBe('+120 kg');
    expect(getFranceRecord('F', 90, 'Squat')?.categoryLabel).toBe('+84 kg');
  });

  it('couvre chaque mouvement pour les deux sexes, à tous les poids, muscle-up compris', () => {
    for (const g of ['F', 'H'] as const)
      for (const m of STANDARD_MOVEMENTS)
        for (let w = 40; w <= 140; w++) expect(getFranceRecord(g, w, m), `${g} ${w} ${m}`).not.toBeNull();
    expect(getFranceRecord('H', 70, 'Muscle up')?.recordKg).toBe(46.25);
  });

  it('stays in the "under 70kg" category at exactly 70kg, only crossing into "over" just past it', () => {
    const at = getFranceRecord('F', 70, 'Tractions lestées');
    expect(at?.categoryLabel).toBe('-70 kg');
    const justAbove = getFranceRecord('F', 70.1, 'Tractions lestées');
    expect(justAbove?.categoryLabel).toBe('+70 kg');
  });

  it('reports the correct men\'s record for every Force Athlétique movement (not just Squat)', () => {
    expect(getFranceRecord('H', 70, 'Développé couché')?.recordKg).toBe(210.5);
    expect(getFranceRecord('H', 70, 'Développé couché')?.holder).toBe('Adrien Poinson');
    expect(getFranceRecord('H', 70, 'Soulevé de terre')?.recordKg).toBe(335);
  });

  it('reports the correct women\'s record for Développé couché and Soulevé de terre (not just Squat)', () => {
    expect(getFranceRecord('F', 55, 'Développé couché')?.recordKg).toBe(112.5);
    expect(getFranceRecord('F', 55, 'Soulevé de terre')?.recordKg).toBe(231.5);
  });

  it('reports the correct record for Dips lestés, both genders', () => {
    expect(getFranceRecord('F', 55, 'Dips lestés')?.recordKg).toBe(82.5);
    expect(getFranceRecord('H', 70, 'Dips lestés')?.recordKg).toBe(158);
  });
});

describe('getRecordMessage', () => {
  it('reports the remaining gap to the record', () => {
    const record = { gender: 'F' as const, categoryLabel: '-57 kg', direction: 'under' as const, boundKg: 57, movement: 'Tractions lestées' as const, recordKg: 55, holder: 'Lylia Ammour', year: 2026, source: 'StreetLiftings.fr' };
    expect(getRecordMessage(record, 32.5)).toBe('Plus que 22.5 kg pour atteindre le record de France (55 kg, détenu par Lylia Ammour en 2026).');
  });

  it('congratulates when the record is beaten, with the exact full message', () => {
    const record = { gender: 'F' as const, categoryLabel: '-57 kg', direction: 'under' as const, boundKg: 57, movement: 'Tractions lestées' as const, recordKg: 55, holder: 'Lylia Ammour', year: 2026, source: 'StreetLiftings.fr' };
    expect(getRecordMessage(record, 60)).toBe('Tu as dépassé le record de France (55 kg, détenu par Lylia Ammour en 2026) !');
  });

  it('also congratulates on an exact tie with the record', () => {
    const record = { gender: 'F' as const, categoryLabel: '-57 kg', direction: 'under' as const, boundKg: 57, movement: 'Tractions lestées' as const, recordKg: 55, holder: 'Lylia Ammour', year: 2026, source: 'StreetLiftings.fr' };
    expect(getRecordMessage(record, 55)).toBe('Tu as dépassé le record de France (55 kg, détenu par Lylia Ammour en 2026) !');
  });
});

describe('getLevel / getLevelMessage', () => {
  it('classifies a ratio into the highest tier reached', () => {
    expect(getLevel('H', 'Squat', 72, 75)).toBe('debutant');
    expect(getLevel('H', 'Squat', 105, 75)).toBe('intermediaire');
    expect(getLevel('H', 'Squat', 145, 75)).toBe('avance');
    expect(getLevel('H', 'Squat', 180, 75)).toBe('elite');
    expect(getLevel('H', 'Squat', 20, 75)).toBe('novice');
    expect(getLevel('H', 'Leg press', 300, 75)).toBeNull();
  });

  it('assisté = Novice, poids du corps = Débutant, aux tractions et aux dips', () => {
    for (const g of ['F', 'H'] as const)
      for (const m of ['Tractions lestées', 'Dips lestés'] as const) {
        expect(getLevel(g, m, -10, 60)).toBe('novice');
        expect(getLevel(g, m, 0, 60)).toBe('debutant');
      }
  });

  it('muscle-up : la première répétition sans aide est déjà Avancé, Élite commence à le lester', () => {
    for (const g of ['F', 'H'] as const) {
      expect(getLevel(g, 'Muscle up', 0, 60)).toBe('avance');
      expect(getLevel(g, 'Muscle up', -10, 60)).toBe('intermediaire');
      expect(getLevel(g, 'Muscle up', -20, 60)).toBe('debutant');
      expect(getLevel(g, 'Muscle up', -30, 60)).toBe('novice');
    }
    expect(getLevelTargets('F', 'Muscle up', 50).map(t => t.kg)).toEqual([null, -20, -10, 0, 5]);
    expect(getLevelMessage('avance', 'body', 'Muscle up')).toBe('Le muscle-up est débloqué');
  });

  it('le repère affiché décide du niveau : 23,8 kg aux dips ne donne pas un niveau annoncé à 24 kg', () => {
    const avance = getLevelTargets('F', 'Dips lestés', 51.3)[3].kg!;
    expect(avance).toBe(23.5);
    expect(getLevel('F', 'Dips lestés', 23.8, 51.3)).toBe('avance');
    // Partout : le repère atteint son niveau, un dixième de moins ne l'atteint pas.
    for (const g of ['F', 'H'] as const) for (const m of [...STANDARD_MOVEMENTS, ...Object.keys(EXERCISE_SHARES)]) for (const e of ['barre', 'halteres', 'smith'] as const)
      for (let bw = 40; bw <= 120; bw += 0.7) getLevelTargets(g, m, bw, e).forEach((t, i, all) => {
        if (t.kg === null || all[i + 1]?.kg === t.kg) return;
        expect(getLevel(g, m, t.kg, bw, e), `${g} ${m} ${e} ${bw}`).toBe(t.level);
        if (all[i - 1].kg !== t.kg) expect(getLevel(g, m, t.kg - 0.1, bw, e), `${g} ${m} ${e} ${bw}`).toBe(LEVEL_ORDER[i - 1]);
      });
  });

  it('applique les seuils validés', () => {
    const targets = (g: 'F' | 'H', m: string, bw: number) => getLevelTargets(g, m, bw).map(t => t.kg);
    expect(targets('F', 'Squat', 60)).toEqual([null, 41, 60, 83, 105]);
    expect(targets('F', 'Développé couché', 60)).toEqual([null, 22.5, 32.5, 45, 58]);
    expect(targets('F', 'Soulevé de terre', 60)).toEqual([null, 53, 77, 105, 127.5]);
    expect(targets('H', 'Squat', 75)).toEqual([null, 72, 105, 142.5, 175]);
    expect(targets('H', 'Développé couché', 75)).toEqual([null, 47, 69, 93, 115]);
    expect(targets('H', 'Soulevé de terre', 75)).toEqual([null, 89, 130, 175, 207.5]);
    expect(targets('H', 'Soulevé de terre', 110)).toEqual([null, 107.5, 157.5, 207.5, 247.5]);
    // Tractions et dips : mesurés sur les compétiteurs de streetlifting.
    const added = (g: 'F' | 'H', m: string, bw: number) => levelThresholds(g, m, bw)!.slice(1).map(k => Math.round(k!));
    expect(added('F', 'Tractions lestées', 60)).toEqual([0, 3, 17, 27]);
    expect(added('F', 'Dips lestés', 60)).toEqual([0, 9, 26, 41]);
    expect(added('H', 'Tractions lestées', 75)).toEqual([0, 15, 45, 61]);
    expect(added('H', 'Dips lestés', 75)).toEqual([0, 23, 67, 91]);
    expect(added('F', 'Tractions lestées', 50)).toEqual([0, 3, 16, 24]);
  });

  it('à tout poids : cinq niveaux dans l’ordre, et peser plus ne fait jamais baisser un repère à la barre', () => {
    for (const g of ['F', 'H'] as const) for (const m of [...STANDARD_MOVEMENTS, ...Object.keys(EXERCISE_SHARES)]) {
      const at = (bw: number) => levelThresholds(g, m, bw, levelSource(m) ? 'barre' : 'halteres')!;
      for (let bw = 35; bw <= 180; bw++) {
        const t = at(bw);
        expect(t).toHaveLength(5);
        expect(t[0]).toBeNull();
        for (let i = 2; i < 5; i++) expect(t[i]!, `${g} ${m} ${bw}`).toBeGreaterThanOrEqual(t[i - 1]!);
        if (levelSource(m) !== 'body') for (let i = 1; i < 5; i++) expect(at(bw + 1)[i]!, `${g} ${m} ${bw}`).toBeGreaterThanOrEqual(t[i]! - 1e-9);
      }
    }
  });

  it('formats a level message for every tier, not just "avancé"', () => {
    expect(getLevelMessage('novice', 'measured')).toBe('Tout commence ici');
    expect(getLevelMessage('debutant', 'measured')).toBe('Les bases sont là');
    expect(getLevelMessage('intermediaire', 'measured')).toBe('Ça se voit que tu ne commences pas');
    expect(getLevelMessage('avance', 'measured')).toBe('Le fruit de plusieurs années');
    expect(getLevelMessage('elite', 'measured')).toBe('Pense à t’inscrire à une compétition !');
    // Rien de mesuré en compétition : on ne parle pas de compétiteurs.
    for (const l of LEVEL_ORDER) expect(getLevelMessage(l, 'estimated')).not.toMatch(/compét/);
  });
});

describe('niveaux estimés', () => {
  const s = (exerciseName: string, weight: number, reps: number, more: Partial<SetLog> = {}): SetLog => ({ exerciseId: 'e', exerciseName, setNumber: 1, weight, reps, completed: true, ...more });

  it('part du mouvement de référence, par haltère', () => {
    const bench = levelThresholds('H', 'Développé couché', 80)!;
    expect(levelThresholds('H', 'Développé couché', 80, 'halteres')![4]).toBeCloseTo(bench[4]! * 0.41);
    expect(levelThresholds('H', 'Hip thrust', 80)![3]).toBeCloseTo(levelThresholds('H', 'Squat', 80)![3]! * 1.4);
    // Au-delà du couché ou du squat, l'écart propre aux femmes ; à la Smith, seul le squat des femmes est plus lourd.
    expect(levelThresholds('F', 'Hip thrust', 60)![3]).toBeCloseTo(levelThresholds('F', 'Squat', 60)![3]! * 1.75);
    expect(levelThresholds('F', 'Squat', 60, 'smith')![3]).toBeCloseTo(levelThresholds('F', 'Squat', 60)![3]! * 1.15);
    expect(levelThresholds('H', 'Squat', 60, 'smith')![3]).toBeCloseTo(levelThresholds('H', 'Squat', 60)![3]!);
    expect(levelSource('Rowing', 'smith')).toBe('estimated');
    expect(levelSource('Développé couché')).toBe('measured');
    expect(levelSource('Développé couché', 'smith')).toBe('estimated');
    expect(levelSource('Hip thrust', 'halteres')).toBeNull();
  });

  it('reconnaît le matériel, coché ou écrit dans le nom', () => {
    expect(setLevelPerf(s('Développé militaire', 20, 1, { equipment: 'halteres' }), 60)).toEqual({ movement: 'Développé militaire', equipment: 'halteres', value: 20 });
    expect(setLevelPerf(s('Développé couché haltères', 20, 1), 60)?.equipment).toBe('halteres');
    expect(setLevelPerf(s('Squat smith', 60, 1), 60)?.equipment).toBe('smith');
    expect(setLevelPerf(s('Squat', 60, 1), 60)?.equipment).toBe('barre');
    expect(setLevelPerf(s('Fentes bulgares', 20, 1, { equipment: 'smith', unilateral: true }), 60)?.equipment).toBe('smith');
    expect(setLevelPerf(s('Curl biceps', 10, 1, { equipment: 'halteres', unilateral: true }), 60)?.equipment).toBe('halteres');
  });

  it('pas de niveau : poulie, machine, autre machine, matériel inconnu, ratée, échauffement, une seule jambe', () => {
    for (const x of [
      s('Élévations latérales', 10, 5, { equipment: 'poulie' }), s('Développé militaire', 30, 5, { equipment: 'machine' }),
      s('Squat smith', 60, 5, { otherMachine: true }), s('Hip thrust', 80, 5), s('Squat', 80, 1, { failed: true }), s('Squat', 80, 1, { isWarmup: true }),
      s('Squat', 40, 5, { unilateral: true }), s('RDL', 20, 5, { equipment: 'halteres', unilateral: true }), s('Tractions élastique', 0, 5), s('Leg press', 200, 5),
    ]) expect(setLevelPerf(x, 60), x.exerciseName).toBeNull();
  });

  it('au-delà de 12 répétitions, une série légère ne gonfle plus le niveau estimé', () => {
    const perf = (reps: number) => setLevelPerf(s('Élévations latérales', 6, reps, { equipment: 'halteres' }), 60)!.value;
    expect(perf(25)).toBe(perf(12));
    expect(perf(12)).toBeGreaterThan(perf(8));
  });

  it('muscle-up : seul le geste réussi compte, pas les répétitions aidées ni sans lest', () => {
    const logs = [{ date: '2026-01-01', weight: 52 }];
    const level = (weight: number, reps: number, date = '2027-06-01') =>
      exerciseLevels({ gender: 'F', bodyWeightLogs: logs }, [{ date, sets: [s('Muscle up', weight, reps)] }], 'Muscle up')[0].reached;
    expect(level(-5, 5)?.level).toBe('intermediaire');
    expect(level(0, 10)?.level).toBe('avance');
    expect(level(5, 2)?.level).toBe('elite');
    // Avant le changement, dix répétitions valaient Élite : ce rang reste.
    expect(level(0, 10, '2026-12-01')).toEqual({ level: 'elite', kept: true });
  });

  it('un niveau par matériel, le mesuré d’abord', () => {
    const data = { gender: 'F' as const, bodyWeightLogs: [{ date: '2026-01-01', weight: 60 }] };
    const sets = [s('Développé couché', 16, 1, { equipment: 'halteres' }), s('Développé couché', 17, 1, { equipment: 'halteres' }), s('Développé couché', 46, 1), s('Squat', 100, 1)];
    expect(exerciseLevels(data, [{ date: '2027-06-01', sets }], 'Développé couché')).toEqual([
      { movement: 'Développé couché', equipment: 'barre', source: 'measured', reached: { level: 'avance', kept: false } },
      { movement: 'Développé couché', equipment: 'halteres', source: 'estimated', reached: { level: 'intermediaire', kept: false } },
    ]);
    // Écrit « unilatéral » dans le nom : une fiche à part, sans le niveau gagné à la barre.
    const oneArm = [...sets, s('Développé couché unilatéral', 15, 5, { equipment: 'halteres' })];
    expect(exerciseLevels(data, [{ date: '2027-06-01', sets: oneArm }], 'Développé couché unilatéral').map(l => l.equipment)).toEqual(['halteres']);
    expect(exerciseLevels(data, [{ date: '2027-06-01', sets }], 'Squat unilatéral')).toEqual([]);
    expect(exerciseLevels({ ...data, gender: null }, [{ date: '2027-06-01', sets }], 'Squat')[0].reached).toBeNull();
  });
});

describe('personne ne perd un rang déjà atteint', () => {
  const logs = [{ date: '2026-01-01', weight: 60 }];
  // 82 kg au squat à 60 kg : Avancé avec les anciens seuils (81), Intermédiaire avec les nouveaux (85).
  it('une performance d’avant garde son rang, une performance d’après suit les nouveaux seuils', () => {
    expect(reachedLevel('F', 'Squat', [{ value: 82, date: '2026-12-01' }], logs)).toEqual({ level: 'avance', kept: true });
    expect(reachedLevel('F', 'Squat', [{ value: 82, date: '2027-06-01' }], logs)).toEqual({ level: 'intermediaire', kept: false });
    expect(reachedLevel('F', 'Squat', [{ value: 82, date: '2026-12-01' }, { value: 86, date: '2027-06-01' }], logs)).toEqual({ level: 'avance', kept: false });
  });

  it('prendre du poids ensuite ne fait pas perdre le rang gardé', () => {
    expect(reachedLevel('F', 'Squat', [{ value: 82, date: '2026-12-01' }], [...logs, { date: '2027-06-01', weight: 75 }])).toEqual({ level: 'avance', kept: true });
  });

  it('toutes les charges et tous les poids : jamais sous l’ancien rang', () => {
    for (const g of ['F', 'H'] as const) for (const m of STANDARD_MOVEMENTS) for (let bw = 45; bw <= 120; bw += 5) for (let kg = 0; kg <= 250; kg += 2.5) {
      const old = OLD_THRESHOLDS[g][m].filter(t => kg / bw >= t).length - 1;
      const now = reachedLevel(g, m, [{ value: kg, date: '2026-12-01' }], [{ date: '2026-01-01', weight: bw }])!;
      if (LEVEL_ORDER.indexOf(now.level) < old) throw new Error(`${g} ${m} ${bw} ${kg}`);
    }
  });
});

describe('isForceFocusExercise', () => {
  // Unconditional on the 6 eligible movements now — no more manual Force/Hypertrophie
  // toggle (removed: too easy to forget when creating an exercise). trainingFocus/method
  // are no longer read at all, whatever their value.
  it('is true for a standard movement with no trainingFocus and no method', () => {
    expect(isForceFocusExercise({ name: 'Squat' })).toBe(true);
  });

  it('is true for a standard movement even with trainingFocus explicitly set to hypertrophie', () => {
    expect(isForceFocusExercise({ name: 'Squat', trainingFocus: 'hypertrophie' })).toBe(true);
  });

  it('is true for a standard movement with a method', () => {
    expect(isForceFocusExercise({ name: 'Squat', method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1 } })).toBe(true);
  });

  it('is false for a non-standard movement even with a method', () => {
    expect(isForceFocusExercise({ name: 'Développé militaire', method: { type: '531', trainingMax: 50, currentCycle: 1, currentWeek: 1 } })).toBe(false);
  });

  it('matches an equipment variant of a standard movement', () => {
    expect(isForceFocusExercise({ name: 'Développé couché haltères' })).toBe(true);
  });

  it('is true for Muscle up (avec niveaux et records)', () => {
    expect(isForceFocusExercise({ name: 'Muscle up' })).toBe(true);
    expect(STANDARD_MOVEMENTS).toContain('Muscle up');
    expect(FORCE_ELIGIBLE_MOVEMENTS).toContain('Muscle up');
  });
});

describe('getLevelTargets', () => {
  it('arrondit au palier de salle (plus large quand c\'est lourd), au plus proche', () => {
    expect(getLevelTargets('F', 'Squat', 50).map(t => t.kg)).toEqual([null, 35, 51, 71, 92]);
    expect(getLevelTargets('H', 'Soulevé de terre', 90).map(t => t.kg)).toEqual([null, 102.5, 147.5, 197.5, 230]);
    for (const t of getLevelTargets('F', 'Squat', 51)) expect(getLevel('F', 'Squat', t.kg ?? 0, 51)).toBe(t.level);
  });
});

describe('mes niveaux', () => {
  const s = (exerciseName: string, weight: number, reps: number, more: Partial<SetLog> = {}): SetLog => ({ exerciseId: 'e', exerciseName, setNumber: 1, weight, reps, completed: true, ...more });
  const sets = [s('Développé couché', 46, 1), s('Développé couché', 40, 1), s('Développé couché', 16, 1, { equipment: 'halteres' }), s('Squat', 110, 1), s('Tractions lestées', 0, 1), s('Leg press', 200, 5)];
  const data = { gender: 'F' as const, bodyWeightLogs: [{ date: '2026-01-01', weight: 60 }], sessions: [{ id: 'a', date: '2027-06-01', workoutTypeId: 'w', workoutTypeName: 'W', sets }] as never };

  it('d’Élite à Novice, une ligne par matériel, avec la meilleure série et le niveau suivant ; jamais une machine', () => {
    expect(myLevels(data)!.map(l => [l.name, l.equipment, l.level, l.best.weight, l.next?.kg ?? null])).toEqual([
      ['Squat', 'barre', 'elite', 110, null],
      ['Développé couché', 'barre', 'avance', 46, 58],
      ['Développé couché', 'halteres', 'intermediaire', 16, 18],
      ['Tractions lestées', 'barre', 'debutant', 0, 3],
    ]);
  });

  it('dit la même chose que la fiche de chaque exercice', () => {
    for (const l of myLevels(data)!) expect(exerciseLevels(data, (data as { sessions: never[] }).sessions, l.name).find(x => x.equipment === l.equipment)?.reached?.level).toBe(l.level);
  });

  it('un record égalé prend la date de la dernière fois, même avec un poids de corps un peu plus bas', () => {
    const day = (date: string) => ({ id: date, date, workoutTypeId: 'w', workoutTypeName: 'W', sets: [s('Tractions lestées', 10, 5)] });
    const logs = [{ date: '2027-01-01', weight: 60 }, { date: '2027-05-01', weight: 59 }];
    expect(myLevels({ gender: 'F', bodyWeightLogs: logs, sessions: [day('2027-01-02'), day('2027-06-01')] as never })![0].best.date).toBe('2027-06-01');
  });

  it('autres records : ce qui n’a pas de niveau, machines et poulies comprises, la meilleure série de chacun', () => {
    const day = (date: string, more: SetLog[]) => ({ date, sets: [...sets, ...more] });
    const press = s('Shrugs', 30, 8, { equipment: 'halteres' });
    const sessions = [
      day('2027-06-01', [s('Arraché', 30, 3), press, s('Leg curl', 40, 8), s('Tirage vertical', 45, 8), s('Squat pendule', 60, 8), s('Triceps', 20, 8, { equipment: 'poulie' })]),
      day('2027-06-08', [s('Arraché', 25, 3), press, s('Squat', 90, 3, { otherMachine: true } as never)]),
    ];
    expect(otherRecords({ ...data, sessions } as never, myLevels(data)!).map(r => [r.name, r.tag, r.best.weight, r.best.date])).toEqual([
      ['Leg press', 'Machine', 200, '2027-06-08'], ['Shrugs', 'Haltères', 30, '2027-06-08'], ['Arraché', null, 30, '2027-06-01'], ['Leg curl', 'Machine', 40, '2027-06-01'],
      ['Squat pendule', null, 60, '2027-06-01'], ['Tirage vertical', null, 45, '2027-06-01'], ['Triceps', 'Poulie', 20, '2027-06-01'],
    ]);
  });

  it('autres records : assistés compris, l’aide la plus faible en négatif, puis le plus de répétitions', () => {
    const sessions = [{ date: '2027-06-01', sets: [
      s('Tractions', 30, 8, { equipment: 'elastique' }), s('Tractions', 20, 6, { equipment: 'elastique' }), s('Tractions', 20, 8, { equipment: 'elastique' }),
      s('dips assistée', 35, 8), s('Dips', -12.5, 5), s('Pompes assistées', 20, 8, { equipment: 'machine' }), s('Tractions', 10, 3), s('Dips', 5, 3), s('Pompes lestées', -10, 8),
    ] }];
    const own = { ...data, sessions } as never;
    expect(otherRecords(own, myLevels(own)!).map(r => [r.name, r.tag, r.best.reps, r.best.weight])).toEqual([
      ['Dips', 'Assisté', 5, -12.5], ['Pompes', 'Machine', 8, -20], ['Pompes lestées', 'Assisté', 8, -10], ['Tractions', 'Élastique', 8, -20],
    ]);
  });

  it('des dips aidés qui ont déjà leur niveau ne sont pas montrés deux fois', () => {
    const own = { ...data, sessions: [{ date: '2027-06-01', sets: [s('Dips', -12.5, 5)] }] } as never;
    expect(myLevels(own)!.map(l => l.name)).toEqual(['Dips lestés']);
    expect(otherRecords(own, myLevels(own)!)).toEqual([]);
  });

  it('autres records : le poids du corps compte pour les pompes lestées', () => {
    const sessions = [{ date: '2027-06-01', sets: [s('Pompes lestées', 10, 1), s('Pompes lestées', 5, 20)] }];
    expect(otherRecords({ ...data, sessions } as never, []).map(r => [r.best.reps, r.best.weight])).toEqual([[20, 5]]);
  });

  it('« overhead press » sans matériel : le développé militaire à la barre ; haltères précisés : aux haltères', () => {
    const own = (more: Partial<SetLog>) => myLevels({ ...data, sessions: [{ id: 'a', date: '2027-06-01', sets: [s('Overhead press', 25, 5, more)] }] as never })!.map(l => [l.name, l.equipment]);
    expect(own({})).toEqual([['Développé militaire', 'barre']]);
    expect(own({ equipment: 'halteres' })).toEqual([['Développé militaire', 'halteres']]);
  });

  it('sans sexe ou sans poids : à renseigner ; sans exercice à niveau : rien', () => {
    expect(myLevels({ ...data, gender: null })).toBeNull();
    expect(myLevels({ ...data, bodyWeightLogs: [] })).toBeNull();
    expect(myLevels({ ...data, gender: null, sessions: [] })).toEqual([]);
  });
});
