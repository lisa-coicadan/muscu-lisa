import { describe, expect, it } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type SetLog } from '@/lib/types';
import { duel, friendProgram, isComparable, monthMuscles, weightClass, strengthOf, toSpecify } from './profile';
import { levelNote, levelScore, fairScore, roughLevel, roughLoad, womenGap } from './strength';
import { buildStats, lastRecords } from './publish';
import { getLevel, LEVEL_ORDER, levelThresholds, getLevelTargets, STANDARD_MOVEMENTS } from '@/lib/strengthStandards';

const set = (exerciseName: string, weight: number, reps: number, more: Partial<SetLog> = {}): SetLog => ({ exerciseId: exerciseName, exerciseName, setNumber: 1, reps, weight, completed: true, ...more });
const session = (id: string, date: string, sets: SetLog[]) => ({ id, date, workoutTypeId: 'w', workoutTypeName: 'Full', startTime: 1, sets });
const data = (more: Partial<AppData>): AppData => ({ ...DEFAULT_APP_DATA, gender: 'F', bodyWeightLogs: [{ id: 'b', date: '2026-01-01', weight: 57.3 }], ...more } as AppData);

describe('à gabarit égal', () => {
  it('la place dans les niveaux suit exactement nos seuils, pour chaque genre et mouvement', () => {
    for (const g of ['F', 'H'] as const) for (const m of STANDARD_MOVEMENTS) LEVEL_ORDER.forEach((l, i) => {
      const t = getLevelTargets(g, m, 65)[i].kg;
      if (t === null) return;
      expect(levelScore(g, m, t, 65)).toBeCloseTo(i);
      expect(getLevel(g, m, t, 65)).toBe(l);
    });
    expect(levelScore('F', 'Squat', 12, 60)).toBeLessThan(0);
    expect(levelScore('F', 'Tractions lestées', -18, 60)).toBeLessThan(1);
    expect(levelScore('H', 'Squat', 195, 75)).toBeGreaterThan(4);
  });

  it('coefficient tiré de nos niveaux : plus grand écart en haut du corps', () => {
    // Compétiteurs du milieu, à 70 kg : une femme fait 58 % d'un homme au couché, 70 % au squat et au soulevé de terre.
    expect(womenGap('Développé couché', 70)).toBeCloseTo(0.58, 2);
    expect(womenGap('Squat', 70)).toBeCloseTo(0.7, 2);
    expect(womenGap('Soulevé de terre', 70)).toBeCloseTo(0.697, 2);
  });

  it('même place parmi les compétiteurs, même note : quels que soient le genre et le poids', () => {
    for (const m of ['Squat', 'Développé couché', 'Soulevé de terre'] as const) {
      const notes = ([['F', 50], ['F', 95], ['H', 60], ['H', 80], ['H', 120]] as const).map(([g, bw]) => fairScore(g, bw, m, levelThresholds(g, m, bw)![4]!)!);
      for (const n of notes) expect(n).toBeCloseTo(notes[0], 6);
    }
    for (const m of ['Tractions lestées', 'Dips lestés'] as const) {
      const notes = ([['F', 50], ['F', 70], ['H', 60], ['H', 80], ['H', 95]] as const).map(([g, bw]) => fairScore(g, bw, m, bw + levelThresholds(g, m, bw)![4]!)!);
      for (const n of notes) expect(n).toBeCloseTo(notes[0], 6);
    }
    // Squat à la Smith : plus facile pour les femmes, compté comme tel.
    expect(fairScore('F', 60, 'Squat', 115, undefined, 'smith')).toBeCloseTo(fairScore('F', 60, 'Squat', 100)!, 6);
  });

  it('les valeurs envoyées sont arrondies, sans jamais franchir un niveau', () => {
    expect([roughLevel(2.99), roughLevel(3), roughLevel(-0.05)]).toEqual([2.75, 3, -0.25]);
    expect([levelNote(-1), levelNote(0), levelNote(2.99), levelNote(3), levelNote(4), levelNote(9)]).toEqual([0, 10, 65, 70, 90, 100]);
    expect(roughLoad(1.5)).toBe(roughLoad(1.51));
    expect(roughLoad(1.5)).toBeLessThan(roughLoad(1.6));
  });

  it('marche autant à 100 kg qu’à 6 kg', () => {
    const f = (name: string, w: number) => fairScore('F', 57, name, w)!, h = (name: string, w: number) => fairScore('H', 80, name, w)!;
    // Équivalent homme de 80 kg : 100 kg au hip thrust → 145 kg ; 6 kg au curl → 11,3 kg.
    expect(f('Hip thrust', 100)).toBeGreaterThan(h('Hip thrust', 140));
    expect(f('Hip thrust', 100)).toBeLessThan(h('Hip thrust', 150));
    expect(f('Curl biceps', 6)).toBeGreaterThan(h('Curl biceps', 11));
    expect(f('Curl biceps', 6)).toBeLessThan(h('Curl biceps', 12));
    expect(fairScore('F', 57, 'Truc inventé', 20)).toBeNull();
  });
});

describe('mes meilleures charges', () => {
  const d = data({ sessions: [session('a', '2026-12-01', [
    set('Squat', 70, 5), set('Squat', 80, 2), set('Squat', 90, 1, { failed: true }), set('Squat', 95, 1, { isWarmup: true }),
    set('Hip thrust', 110, 8, { equipment: 'barre' }), set('Hip thrust', 150, 8, { equipment: 'barre', otherMachine: true }), set('Gainage', 10, 60, { timed: true }), set('Tractions lestées', -20, 6),
  ])] });

  it('garde la plus lourde réussie, sans ratée, échauffement, autre machine, ni chrono ; une traction aidée garde son aide', () => {
    const { lifts, scores } = strengthOf(d);
    expect(lifts.map((l) => [l.key, l.w, l.r])).toEqual([['Squat', 80, 2], ['Tractions lestées', -20, 6], ['Hip thrust Barre', 110, 8]]);
    expect(Object.keys(scores)).toEqual(['Squat', 'Tractions lestées', 'Hip thrust Barre']);
  });

  it('sans poids ou sans genre : seulement la charge', () => {
    for (const x of [{ ...d, gender: null }, { ...d, bodyWeightLogs: [] }]) {
      const { lifts, scores } = strengthOf(x);
      expect(lifts[0]).toEqual({ key: 'Squat', w: 80, r: 2 });
      expect(scores).toEqual({});
    }
  });

  it('mon poids et ma place à gabarit égal ne partent jamais dans ce que lisent les amis', () => {
    const text = JSON.stringify(buildStats(d));
    expect(text).not.toContain('57.3');
    expect(text).not.toContain('scores');
  });
  it('mon genre part chez mes amis s’il est renseigné ; mon poids, jamais, seulement sa tranche de 10 kg dans ma table privée', () => {
    expect(buildStats(d).gender).toBe('F');
    expect(buildStats({ ...d, gender: null })).not.toHaveProperty('gender');
    expect(JSON.stringify(buildStats(d))).not.toContain('_poids');
    expect(weightClass(57.3)).toEqual({ _poids: 50 });
    expect(weightClass(60)).toEqual({ _poids: 60 });
    expect(weightClass(undefined)).toEqual({});
  });
});

describe('ma meilleure série par rapport à la charge affichée', () => {
  it('la série qui compte part avec la plus lourde, seulement si elle est différente', () => {
    const lift = (...sets: SetLog[]) => strengthOf(data({ sessions: [session('a', '2026-12-01', sets)] })).lifts[0];
    expect(lift(set('Squat', 70, 1), set('Squat', 60, 12))).toEqual({ key: 'Squat', w: 70, r: 1, top: { w: 60, r: 12 } });
    expect(lift(set('Squat', 60, 12), set('Squat', 70, 1))).toEqual({ key: 'Squat', w: 70, r: 1, top: { w: 60, r: 12 } });
    expect(lift(set('Squat', 70, 5), set('Squat', 60, 5))).toEqual({ key: 'Squat', w: 70, r: 5 });
  });
  it('60 kg × 12 vaut mieux que 70 kg × 1 ; égal à 1 quand c’est la même série', () => {
    const { lifts, boost } = strengthOf(data({ sessions: [session('a', '2026-12-01', [set('Squat', 70, 1), set('Squat', 60, 12), set('Développé couché', 40, 5)])] }));
    expect(lifts.find((l) => l.key === 'Squat')).toEqual({ key: 'Squat', w: 70, r: 1, top: { w: 60, r: 12 } });
    expect(boost.Squat).toBeGreaterThan(1.1);
    expect(boost['Développé couché']).toBe(1);
  });
});

describe('duel', () => {
  it('exercices en commun, force d’abord ; plus de kilos gagne, puis plus de répétitions', () => {
    const rows = duel([{ key: 'Curl biceps Haltères', w: 6, r: 10 }, { key: 'Squat', w: 70, r: 5 }, { key: 'Seul', w: 1, r: 1 }], [{ key: 'Curl biceps Haltères', w: 6, r: 12 }, { key: 'Squat', w: 60, r: 9 }], { Squat: -1 });
    expect(rows.map((r) => [r.key, r.load, r.fair])).toEqual([['Squat', 'me', 'them'], ['Curl biceps Haltères', 'them', undefined]]);
    expect(duel(undefined, undefined)).toEqual([]);
  });
});

describe('exercices comparés entre amis', () => {
  const keys = (...sets: SetLog[]) => strengthOf(data({ sessions: [session('a', '2026-12-01', sets)] })).lifts.map((l) => l.key);

  it('barre, haltères et poids du corps, lesté ou non', () => {
    for (const k of ['Squat', 'Développé couché', 'Développé couché Haltères', 'Développé couché aux haltères', 'Hip thrust Barre', 'Curl barre EZ Barre', 'Extension triceps Haltères', 'Goblet Squat', 'Tractions lestées', 'Dips lestés', 'Muscle up', 'Pompes']) expect([k, isComparable(k)]).toEqual([k, true]);
  });

  it('Smith : comparée, à part de la barre', () => {
    for (const k of ['Squat Smith', 'Développé couché Smith', 'Hip thrust Smith']) expect([k, isComparable(k)]).toEqual([k, true]);
    expect(keys(set('Squat', 60, 5, { equipment: 'smith' }), set('Squat', 50, 5)).sort()).toEqual(['Squat', 'Squat Smith']);
  });

  it('jamais machine, poulie, autre Smith ni élastique', () => {
    for (const k of ['Leg press', 'Leg curl', 'Développé couché Machine', 'Squat Autre Smith', 'Curl biceps Poulie', 'Curl barre EZ Poulie', 'Tirage vertical', 'Tirage vertical Barre', 'Face pull', 'Élévations latérales Élastique', 'Tractions lestées assisté', 'Dips lestés Machine']) expect([k, isComparable(k)]).toEqual([k, false]);
  });

  it('matériel non précisé : écarté, on ne devine pas', () => {
    for (const k of ['Hip thrust', 'Curl biceps', 'Développé militaire', 'Truc inventé']) expect([k, isComparable(k)]).toEqual([k, false]);
  });

  it('un ami dont l’app n’est pas à jour envoie encore ses machines : elles ne sortent pas', () => {
    const l = [{ key: 'Leg press', w: 100, r: 8 }, { key: 'Squat', w: 60, r: 5 }];
    expect(duel(l, l).map((r) => r.key)).toEqual(['Squat']);
  });

  it('unilatéral et bilatéral : jamais ensemble, que ce soit coché ou écrit dans le nom', () => {
    expect(keys(set('Curl biceps', 12, 10, { equipment: 'halteres' }))).toEqual(['Curl biceps Haltères']);
    for (const s of [
      set('Curl biceps', 14, 10, { equipment: 'halteres', unilateral: true }), set('Curl uni', 14, 10, { equipment: 'halteres' }),
      set('Curl un bras', 14, 10, { equipment: 'halteres' }), set('Curl 1 bras', 14, 10, { equipment: 'halteres', unilateral: false }),
    ]) {
      expect(keys(s)).toHaveLength(1);
      expect(keys(s)[0]).toContain('unilatéral');
    }
    expect(keys(set('Rowing', 30, 8, { equipment: 'halteres' }))).not.toEqual(keys(set('Rowing un bras', 30, 8, { equipment: 'halteres' })));
  });
});

describe('un même exercice noté de deux façons', () => {
  const key = (n: string, more: Partial<SetLog> = {}) => strengthOf(data({ sessions: [session('a', '2026-12-01', [set(n, 20, 5, more)])] })).lifts[0]?.key;

  it('une seule clé, que le matériel et le côté soient cochés ou écrits', () => {
    expect(key('Curl biceps haltères')).toBe(key('Curl biceps', { equipment: 'halteres' }));
    expect(key('Goblet squat')).toBe(key('Goblet squat', { equipment: 'halteres' }));
    expect(key('Curl unilatéral', { equipment: 'halteres', unilateral: true })).toBe(key('Curl un bras', { equipment: 'halteres', unilateral: true }));
    expect(key('Rowing un bras', { equipment: 'halteres', unilateral: true })).toBe(key('Rowing un bras', { equipment: 'halteres' }));
    expect(key('Développé couché haltères', { unilateral: false })).toBe('Développé couché Haltères');
  });

  it('squat à une jambe : jamais comparé au squat', () => {
    for (const n of ['Pistol squat', 'Squat unijambiste', 'Soulevé de terre unijambiste']) for (const e of [undefined, 'barre', 'halteres'] as const) {
      expect(['Squat', 'Soulevé de terre', 'Squat Haltères', 'Soulevé de terre Haltères']).not.toContain(key(n, { equipment: e }));
    }
  });

  it('barre guidée et multipower : une Smith ; belt squat, trap bar… : écartés', () => {
    for (const n of ['Belt squat', 'Développé couché convergent', 'Trap bar deadlift', 'Squat kettlebell', 'Squat TRX']) expect([n, key(n)]).toEqual([n, undefined]);
    for (const n of ['Squat barre guidée', 'Squat multipower', 'Squat smith']) expect(key(n, { unilateral: false })).toBe('Squat Smith');
  });
});

describe('calcul à gabarit et genre égaux', () => {
  /** Avance de a sur b, en %. */
  type Who = ['F' | 'H', number, string, SetLog['weight'], number, Partial<SetLog>?];
  const score = ([gender, weight, n, w, reps, more]: Who) => Object.values(strengthOf(data({ gender, bodyWeightLogs: [{ date: '2026-01-01', weight }], sessions: [session('a', '2026-12-01', [set(n, w, reps, more)])] })).scores)[0];
  const lead = (a: Who, b: Who) => Math.round((score(a) / score(b) - 1) * 100);

  it('même personne, même charge : égalité ; 20 % de charge en plus : environ 20 % d’avance', () => {
    expect(lead(['H', 80, 'Squat', 100, 5], ['H', 80, 'Squat', 100, 5])).toBe(0);
    expect(Math.abs(lead(['H', 80, 'Squat', 120, 5], ['H', 80, 'Squat', 100, 5]) - 20)).toBeLessThanOrEqual(5);
  });
  it('à charge égale, le plus léger est devant ; mais pas juste parce qu’il est léger', () => {
    expect(lead(['H', 60, 'Squat', 100, 1], ['H', 90, 'Squat', 100, 1])).toBeGreaterThan(20);
    // Compétiteurs du milieu : 213 kg à 100 kg de poids de corps, 140 kg à 60 kg. 1,8 fois son poids à 100 kg vaut donc 2 fois à 60 kg.
    expect(lead(['H', 100, 'Squat', 180, 1], ['H', 60, 'Squat', 120, 1])).toBe(0);
    expect(lead(['H', 100, 'Squat', 195, 1], ['H', 60, 'Squat', 120, 1])).toBeGreaterThan(0);
  });
  it('à gabarit égal et charge égale, la femme est devant', () => {
    for (const n of ['Squat', 'Développé couché', 'Tractions lestées', 'Pompes']) expect(lead(['F', 65, n, 20, 5], ['H', 65, n, 20, 5])).toBeGreaterThan(0);
  });
  it('tractions : aide < sans rien < lest, et plus de répétitions vaut plus', () => {
    const of = (w: number, reps: number, more = {}) => score(['F', 60, 'Tractions', w, reps, more]);
    const order = [of(-30, 5), of(-15, 5), of(0, 5), of(0, 10), of(20, 5)];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(5);
    // Même aide, notée en négatif ou en positif sur la machine assistée.
    expect(of(15, 5, { equipment: 'machine' })).toBe(of(-15, 5));
  });
  it('aide non chiffrée : pas de comparaison', () => {
    expect(score(['F', 60, 'Tractions', 0, 5, { equipment: 'elastique' }])).toBeUndefined();
  });
  it('pompes à l’élastique ou à la machine, tractions australiennes : pas de comparaison', () => {
    for (const equipment of ['elastique', 'machine'] as const) expect(score(['F', 60, 'Pompes', 20, 5, { equipment }])).toBeUndefined();
    expect(score(['F', 60, 'Tractions australiennes', 0, 10])).toBeUndefined();
  });
  it('au-delà de 12 répétitions, une charge ne gagne plus rien', () => {
    expect(score(['H', 80, 'Squat', 60, 25])).toBe(score(['H', 80, 'Squat', 60, 12]));
  });
});

describe('matériel à préciser', () => {
  it('seulement les exercices que mon ami fait aussi, avec un matériel comparable', () => {
    const l = (key: string) => ({ key, w: 50, r: 5 });
    expect(toSpecify(['Hip thrust', 'Curl biceps', 'Rowing'], [], [l('Hip thrust Barre'), l('Curl biceps Poulie'), l('Squat')])).toEqual(['Hip thrust']);
    expect(toSpecify(['Curl biceps unilatéral'], [], [l('Curl biceps Haltères · unilatéral')])).toEqual(['Curl biceps']);
    expect(toSpecify(undefined, undefined)).toEqual([]);
    // Déjà comparé, ou compté à la barre d'office : rien à préciser.
    expect(toSpecify(['Hip thrust', 'Squat'], [l('Hip thrust Barre')], [l('Hip thrust Barre'), l('Squat Smith')])).toEqual([]);
  });
});

describe('programme, muscles et records', () => {
  it('le programme en cours, sans aucune charge ni note, sans les séances cachées', () => {
    const p = friendProgram(data({
      programs: [{ id: 'p', name: 'Force hiver', startedAt: '2026-11-18' }], activeProgramId: 'p',
      workoutTypes: [
        { id: 'w', name: 'Haut', color: 'x', programId: 'p', exercises: [{ id: '1', name: 'Rowing', sets: 4, reps: 10, weight: 33, reminderNote: 'secret' }, { id: '2', name: 'Gainage', sets: 3, reps: 30, timed: true }] },
        { id: 'v', name: 'Cachée', color: 'x', programId: 'p', hidden: true, exercises: [{ id: '3', name: 'Squat', sets: 1, reps: 1 }] },
        { id: 'z', name: 'Autre programme', color: 'x', programId: 'q', exercises: [{ id: '4', name: 'Squat', sets: 1, reps: 1 }] },
      ],
    }), '2026-12-25');
    expect(p).toEqual({ name: 'Force hiver', week: 6, sessions: [{ name: 'Haut', exercises: [{ name: 'Rowing', plan: '4 × 10' }, { name: 'Gainage', plan: '3 × 30 sec' }] }] });
  });

  it('méthodes, supersets, dropset, matériel et unilatéral, toujours sans charge', () => {
    const p = friendProgram(data({
      programs: [{ id: 'p', name: 'Force' }], activeProgramId: 'p',
      workoutTypes: [{ id: 'w', name: 'Haut', color: 'x', programId: 'p', exercises: [
        { id: '1', name: 'Squat', sets: 3, reps: 5, equipment: 'barre', method: { type: '531', trainingMax: 987, currentCycle: 1, currentWeek: 3 } },
        // Le partenaire B est rangé avant A : on les remet dans l'ordre, côte à côte.
        { id: '2', name: 'Triceps', sets: 3, reps: 15, weight: 987, supersetGroupId: 'g', supersetRole: 'B', dropSet: {} },
        { id: '3', name: 'Rowing', sets: 4, reps: 10, unilateral: true },
        { id: '4', name: 'Biceps', sets: 3, reps: 12, supersetGroupId: 'g', supersetRole: 'A' },
        { id: '5', name: 'Couché', sets: 1, reps: 1, method: { type: 'cluster', trainingMax: 987, numSeries: 5, miniSeries: [{ reps: 2, percentage: 0.8 }, { reps: 1, percentage: 0.9 }] } },
        { id: '6', name: 'Tractions', sets: 1, reps: 1, method: { type: 'emom', trainingMax: 987, durationMinutes: 12, repsPerMinute: 3 } },
        { id: '7', name: 'Dips', sets: 1, reps: 1, method: { type: 'emom', trainingMax: 987, parametrizeAtSession: true } },
      ] }],
    }), '2026-12-25')!;
    expect(p.sessions[0].exercises).toEqual([
      { name: 'Squat', plan: '5 / 3 / 1+', method: '5/3/1', equipment: 'Barre' },
      { name: 'Biceps', plan: '3 × 12', superset: 1 },
      { name: 'Triceps', plan: '3 × 15', superset: 1, dropset: true },
      { name: 'Rowing', plan: '4 × 10', unilateral: true },
      { name: 'Couché', plan: '5 × (2+1)', method: 'Cluster' },
      { name: 'Tractions', plan: '12 min × 3 reps', method: 'EMOM' },
      { name: 'Dips', plan: 'réglé en séance', method: 'EMOM' },
    ]);
    expect(JSON.stringify(p)).not.toContain('987');
  });

  it('record sur un palier de dropset : la vraie série, jamais « Dropset : »', () => {
    const sessions = [session('a', '2026-12-01', [set('Squat', 50, 5)]), session('b', '2026-12-02', [set('Squat', 60, 5), set('Squat', 55, 15, { dropSetStage: 1 })])];
    expect(lastRecords(data({ sessions }))[0].line).toBe('15 reps à 55 kg');
  });

  it('plus d’aide sur un exercice assisté n’est pas un record', () => {
    const helped = (w: number) => [set('Tractions lestées', w, 6, { equipment: 'elastique' })];
    expect(lastRecords(data({ sessions: [session('a', '2026-12-01', helped(20)), session('b', '2026-12-02', helped(30))] }))).toEqual([]);
  });

  it('30 jours pile, aujourd’hui compris', () => {
    const at = (date: string) => monthMuscles(data({ sessions: [session('a', date, [set('Hip thrust', 100, 8)])] }), '2026-12-25');
    expect(at('2026-11-26')).toMatchObject({ Fessiers: 1 });
    expect(at('2026-11-25')).toBeUndefined();
  });

  it('record égalé : la date devient celle de la dernière fois, sans pouvoir être félicité deux fois', () => {
    const day = (id: string, date: string, name: string, w: number) => session(id, date, [set(name, w, 5)]);
    const sessions = [day('a', '2026-11-01', 'Squat', 50), day('b', '2026-11-02', 'Squat', 60), day('c', '2026-11-03', 'Rowing', 30),
      day('d', '2026-11-04', 'Rowing', 35), day('e', '2026-12-10', 'Squat', 60), day('f', '2026-12-12', 'Squat', 55)];
    expect(lastRecords(data({ sessions })).map((r) => [r.id, r.date])).toEqual([['b:Squat', '2026-12-10'], ['d:Rowing', '2026-11-04']]);
  });

  it('record vieux de plus de 30 séances, égalé hier : il remonte dans les derniers records', () => {
    const at = (i: number) => new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10);
    const sessions = [session('a', at(0), [set('Squat', 50, 5)]), session('b', at(1), [set('Squat', 60, 5)]),
      ...Array.from({ length: 40 }, (_, i) => session(`r${i}`, at(i + 2), [set('Rowing', 30, 5)])), session('z', at(42), [set('Squat', 60, 5)])];
    expect(lastRecords(data({ sessions })).map((r) => [r.id, r.date])).toEqual([['b:Squat', at(42)]]);
  });

  it('les trois derniers records, avec la série du record', () => {
    const sessions = [50, 55, 60, 65, 70].map((w, i) => session(`s${i}`, `2026-12-0${i + 1}`, [set('Squat', 40, 5), set('Squat', w, 5)]));
    expect(lastRecords(data({ sessions })).map((r) => [r.id, r.line, r.date])).toEqual([
      ['s4:Squat', '5 reps à 70 kg', '2026-12-05'], ['s3:Squat', '5 reps à 65 kg', '2026-12-04'], ['s2:Squat', '5 reps à 60 kg', '2026-12-03']]);
  });
});
