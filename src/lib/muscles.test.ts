import { describe, expect, it } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type SetLog } from './types';
import { MOVEMENT_NAMES } from './exerciseNormalize';
import { MOVEMENT_MUSCLES, lastActiveWeek, MUSCLES, MUSCLE_GOALS, mostWorked, muscleGoal, plannedVolume, muscleVolume, musclesOf, unknownExercises } from './muscles';

const set = (exerciseName: string, extra: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: exerciseName, exerciseName, setNumber: 1, reps: 8, weight: 50, completed: true, ...extra });
const data = (sessions: [string, SetLog[]][], workoutTypes: AppData['workoutTypes'] = []): AppData => ({
  ...DEFAULT_APP_DATA, workoutTypes,
  sessions: sessions.map(([date, sets], i) => ({ id: String(i), date, workoutTypeId: 't', workoutTypeName: 'T', sets, startTime: 0 })),
});

describe('musclesOf', () => {
  it('classe chaque mouvement reconnu par l’app', () => {
    expect(MOVEMENT_NAMES.filter(n => !MOVEMENT_MUSCLES[n])).toEqual([]);
  });
  it('reconnaît les variantes et les noms ajoutés, pas les inconnus', () => {
    expect(musclesOf('dev couché haltères')?.[0]).toEqual(['Pectoraux']);
    expect(musclesOf('Curl poignets')?.[0]).toEqual(['Avant-bras']);
    expect(musclesOf('Machin bizarre')).toBeNull();
  });
});

describe('muscleVolume', () => {
  it('compte 1 pour le principal, une demie pour le secondaire', () => {
    const v = muscleVolume(data([['2026-12-17', [set('Développé couché'), set('Développé couché')]]]), '2026-12-17', 7);
    expect(v.sets.Pectoraux).toBe(2);
    expect(v.sets.Triceps).toBe(1);
  });
  it('ignore échauffement, paliers, séries non faites et ratées très tôt, et signale les inconnus', () => {
    const v = muscleVolume(data([['2026-12-17', [
      set('Crunch'), set('Crunch', { isWarmup: true }), set('Crunch', { dropSetStage: 1 }),
      set('Crunch', { completed: false }), set('Crunch', { failed: true, reps: 2, targetReps: 10 }),
      set('Machin bizarre'),
    ]]]), '2026-12-17', 7);
    expect(v.sets.Abdos).toBe(1);
    expect(v.unknown).toEqual(['Machin bizarre']);
  });
  it('prend 7 jours glissants, et une moyenne par semaine au-delà', () => {
    const d = data([
      ['2026-09-01', [set('Crunch')]],
      ['2026-12-10', [set('Crunch')]],
      ['2026-12-11', [set('Crunch')]],
    ]);
    expect(muscleVolume(d, '2026-12-17', 7).sets.Abdos).toBe(1);
    // Sur 1 mois : 2 séries réparties sur les 2 semaines entraînées.
    expect(muscleVolume(d, '2026-12-17', 30).sets.Abdos).toBe(1);
  });
  it('ne compte que les semaines d’entraînement : ni les pauses, ni l’avant-première séance', () => {
    const crunches = [set('Crunch'), set('Crunch'), set('Crunch')];
    // Compte tout neuf : une seule semaine existe.
    const fresh = muscleVolume(data([['2026-12-16', crunches]]), '2026-12-17', 90);
    expect(fresh).toMatchObject({ weeks: 1 });
    expect(fresh.sets.Abdos).toBe(3);
    // Deux semaines entraînées séparées par une pause : la moyenne porte sur 2.
    const paused = muscleVolume(data([['2026-12-16', crunches], ['2026-11-25', [set('Crunch')]]]), '2026-12-17', 30);
    expect(paused).toMatchObject({ weeks: 2 });
    expect(paused.sets.Abdos).toBe(2);
  });
  it('compte une série Cluster pour une, et deux minutes EMOM de moins de 4 répétitions pour une', () => {
    const types: AppData['workoutTypes'] = [{ id: 't', name: 'T', color: '', exercises: [
      { id: 'Squat', name: 'Squat', sets: 1, reps: 1, method: { type: 'cluster', trainingMax: 100, miniSeries: [{ reps: 2, percentage: 0.9 }, { reps: 2, percentage: 0.9 }] } },
      { id: 'Crunch', name: 'Crunch', sets: 1, reps: 1, method: { type: 'emom', trainingMax: 0 } },
    ] } as AppData['workoutTypes'][number]];
    const v = muscleVolume(data([['2026-12-17', [set('Squat'), set('Squat'), set('Crunch', { reps: 3 }), set('Crunch', { reps: 3 })]]], types), '2026-12-17', 7);
    expect(v.sets.Quadriceps).toBe(1);
    expect(v.sets.Abdos).toBe(1);
    const long = muscleVolume(data([['2026-12-17', [set('Crunch', { reps: 4 }), set('Crunch', { reps: 8 })]]], types), '2026-12-17', 7);
    expect(long.sets.Abdos).toBe(2);
  });
});

describe('dernière semaine active', () => {
  it('garde les 7 derniers jours, sinon remonte à la dernière séance', () => {
    const d = data([['2026-12-01', [set('Rowing bûcheron')]]]);
    const v = lastActiveWeek(d, '2026-12-18');
    expect(v.until).toBe('2026-12-01');
    expect(v.sets).toMatchObject({ Dos: 1, Biceps: 0.5 });
    expect(lastActiveWeek(d, '2026-12-03').until).toBe('2026-12-03');
    expect(lastActiveWeek(data([]), '2026-12-18').until).toBe('2026-12-18');
  });
});

describe('prévu par le programme', () => {
  const type = (id: string, programId: string, exercises: unknown[]) =>
    ({ id, name: id, color: '', programId, exercises }) as AppData['workoutTypes'][number];
  it('répartit les séances du programme en cours sur l’objectif de la semaine', () => {
    const d: AppData = { ...data([], [
      type('a', 'p', [{ id: '1', name: 'Curl biceps', sets: 3, reps: 10 }]),
      type('b', 'p', [{ id: '2', name: 'Squat', sets: 1, reps: 5, method: { type: '531', trainingMax: 100, currentWeek: 1 } }]),
      type('z', 'autre', [{ id: '3', name: 'Crunch', sets: 9, reps: 10 }]),
    ]), activeProgramId: 'p', weeklyGoal: 4 };
    // Deux séances, quatre par semaine : chacune deux fois.
    expect(plannedVolume(d)).toMatchObject({ Biceps: 6, Quadriceps: 6, Ischios: 3, Abdos: 0 });
    expect(plannedVolume(data([]))).toBeNull();
  });
});

describe('noms d’un même exercice', () => {
  it('« squat » et « Squat » ne font qu’une ligne', () => {
    const v = muscleVolume(data([['2026-12-17', [set('squat'), set('Squat')]]]), '2026-12-17', 7);
    expect(v.exercises.Quadriceps).toEqual([{ name: 'Squat', sets: 2 }]);
  });
});

describe('période Tout', () => {
  it('prend tout l’historique, moyenné sur les semaines entraînées', () => {
    const v = muscleVolume(data([['2025-01-06', [set('Crunch')]], ['2026-12-17', [set('Crunch'), set('Crunch'), set('Crunch')]]]), '2026-12-18', 'all');
    expect(v).toMatchObject({ weeks: 2 });
    expect(v.sets.Abdos).toBe(2);
  });
});

describe('repères', () => {
  it('trois buts, sans trou entre eux : 4,5 reste dans Maintenir, 10,5 dans Progresser', () => {
    expect(MUSCLE_GOALS.maintain).toMatchObject({ range: [3, 4.5], advice: 'environ 4' });
    expect(MUSCLE_GOALS.grow).toMatchObject({ range: [5, 10.5], advice: '5–10' });
    expect(MUSCLE_GOALS.priority).toMatchObject({ range: [11, 18.5], advice: '11–18' });
  });
  it('Maintenir pour tous les muscles, petits compris, tant que rien n’est choisi', () => {
    expect(MUSCLES.map(m => muscleGoal(m))).toEqual(MUSCLES.map(() => 'maintain'));
    expect(muscleGoal('Dos', { Dos: 'priority' })).toBe('priority');
    expect(muscleGoal('Mollets', { Dos: 'priority' })).toBe('maintain');
    expect(muscleGoal('Dos', { Dos: 'toString' })).toBe('maintain');
  });
  it('rend tous les ex æquo, et rien sans série', () => {
    const empty = muscleVolume(data([]), '2026-12-17', 7).sets;
    expect(mostWorked(empty)).toEqual([]);
    expect(mostWorked({ ...empty, Dos: 4, Fessiers: 4 })).toEqual(['Dos', 'Fessiers']);
  });
});

// La liste de Lisa (17/12) : « principaux > secondaires : noms ».
const LISTE = `
Pectoraux > Triceps, Épaules : Développé couché; Développé incliné; Développé décliné; Chest press; Développé convergent; Presse à pectoraux; Machine inclinée; Pompes; Pompes inclinées; Pompes lestées; Poulie vis-à-vis
Pectoraux > : Pec deck
Pectoraux > Épaules : Écartés
Pectoraux, Triceps > : Dips lestés
Triceps, Pectoraux > Épaules : Pompes diamant
Triceps > : Barre au front; Dips entre deux bancs; Extension triceps à la poulie; Extension triceps à la machine; Extension triceps au-dessus de la tête; Extension triceps avec barre; Extension triceps corde
Dos > Biceps : Tractions lestées; Tirage vertical; Tirage nuque; Tirage horizontal; Rowing; Rowing un bras; Rowing T-bar; Rowing assis à la machine; Rowing poitrine appuyée; Machine dorsaux; Tirage bras tendus à la poulie
Dos > : Shrugs; Pull-over; Pull-over à la poulie; Pull-over à la machine
Dos, Abdos > : Front lever
Dos, Triceps > Pectoraux, Biceps : Muscle-up
Épaules > Triceps : Développé militaire; Arnold press; Pike push-up; Développé épaules à la machine
Épaules > Triceps, Abdos : Handstand push-up
Épaules > : Élévations latérales; Élévations latérales à la poulie; Élévations latérales penchées; Élévations frontales; Oiseau; Oiseau à la machine
Épaules, Dos > : Face pull; Tirage menton
Biceps > Avant-bras : Curl biceps; Curl barre EZ; Curl à la poulie; Curl à la machine; Curl câble derrière le corps
Biceps > : Curl pupitre; Curl incliné; Curl concentration
Biceps, Avant-bras > : Curl marteau
Avant-bras > : Curl poignets
Avant-bras > Dos, Abdos : Farmer walk
Abdos > : Crunch; Sit-up; Reverse crunch; Relevé de jambes; Relevé de genoux; Planche; Planche latérale; Hollow hold; Dead bug; Russian twist; Roue abdominale; L-sit; Pallof press; Woodchop; Crunch à la poulie; Crunch à la machine; Rotation du buste à la machine
Quadriceps, Fessiers > Ischios, Adducteurs : Squat; Squat avant; Goblet squat; Hack squat; Pendulum squat; Belt squat; Sissy squat
Quadriceps, Fessiers > Mollets : Squat sauté
Quadriceps, Fessiers > : Fentes; Fentes bulgares; Split squat; Step-up
Quadriceps > Fessiers : Leg press; Leg press unilatéral
Quadriceps > : Extension de jambes; Extension de jambes unilatérale; Chaise
Quadriceps, Fessiers, Épaules > Triceps : Thruster
Fessiers, Ischios > Lombaires, Quadriceps : Soulevé de terre
Fessiers, Quadriceps, Adducteurs > Ischios, Lombaires, Dos : Soulevé de terre sumo
Ischios, Fessiers > Lombaires : RDL; Soulevé de terre jambes tendues
Ischios, Lombaires > Fessiers : Good morning
Ischios > : Leg curl; Leg curl assis; Leg curl allongé; Leg curl debout; Leg curl assisté; Nordic curl; Nordic curl assisté
Fessiers > Ischios : Hip thrust; Hip thrust au sol; Hip thrust à la machine; Extension de hanches; Glute bridge
Fessiers, Ischios > : Pull-through
Fessiers > : Kickback à la poulie; Kickback à la machine; Abduction à la machine; Abduction à la poulie
Adducteurs > : Adduction à la machine; Adduction à la poulie
Mollets > : Mollets debout; Mollets assis; Mollets à la presse; Mollets à la machine debout; Mollets à la machine assis
Lombaires > Fessiers, Ischios : Banc lombaire; Extension lombaire à 45°; Extension lombaire à la machine
 > : Arraché; Épaulé-jeté; Burpees; Mountain climber; Kettlebell swing; Box jump
`;

describe('liste des exercices', () => {
  const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean).sort().join(', ');
  it('classe chaque nom comme dans la liste', () => {
    const wrong = LISTE.trim().split('\n').flatMap(line => {
      const [muscles, names] = line.split(':');
      const [p, s] = muscles.split('>');
      return names.split(';').map(n => n.trim()).flatMap(name => {
        const w = musclesOf(name);
        const got = w ? `${[...w[0]].sort().join(', ')} > ${[...(w[1] ?? [])].sort().join(', ')}` : 'inconnu';
        const want = `${list(p)} > ${list(s)}`;
        return got === want ? [] : [`${name} : ${got} au lieu de ${want}`];
      });
    });
    expect(wrong).toEqual([]);
  });
});

describe('noms inconnus', () => {
  it('lit les muscles écrits dans le nom, en mots entiers', () => {
    expect(musclesOf('Machine pecs et triceps')).toEqual([['Pectoraux', 'Triceps']]);
    expect(musclesOf('Truc bas du dos')).toEqual([['Lombaires']]);
    expect(musclesOf('Circuit avant-bras')).toEqual([['Avant-bras']]);
    expect(musclesOf('Corde ondulatoire')).toBeNull();
    expect(musclesOf('Encore un dossier')).toBeNull();
  });
  it('applique le choix fait à la main et retire le nom de la liste à classer', () => {
    const d = data([['2026-12-17', [set('Truc maison')]]]);
    expect(unknownExercises(d)).toEqual(['Truc maison']);
    const chosen: AppData = { ...d, muscleChoices: { 'truc maison': { p: ['Dos'], s: ['Biceps'] } } };
    expect(unknownExercises(chosen)).toEqual([]);
    expect(muscleVolume(chosen, '2026-12-17', 7).sets).toMatchObject({ Dos: 1, Biceps: 0.5 });
  });
});
