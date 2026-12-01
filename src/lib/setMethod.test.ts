import { describe, it, expect } from 'vitest';
import { buildSetMethodResolver } from './setMethod';
import { ExerciseMethod, WorkoutType } from './types';

const types: WorkoutType[] = [
  { id: 't1', name: 'A', color: '0 0% 0%', exercises: [{ id: 'emom', name: 'Tractions lestées', sets: 8, reps: 2, method: { type: 'emom', trainingMax: 15 } }] },
  { id: 't2', name: 'B', color: '0 0% 0%', exercises: [{ id: 'libre', name: 'Tractions lestées', sets: 3, reps: 5 }] },
];

describe('buildSetMethodResolver', () => {
  const methode = buildSetMethodResolver(types);
  const de = (exerciseId: string, exerciseName = 'Tractions lestées') => methode({ exerciseId, exerciseName })?.type;

  it('suit l’identifiant de l’exercice, même si un homonyme a une méthode', () => {
    expect(de('emom')).toBe('emom');
    expect(de('libre')).toBeUndefined();
  });

  it('se rabat sur le nom pour un exercice qui n’existe plus', () => {
    expect(de('ancien')).toBe('emom');
    expect(de('ancien', 'Curl')).toBeUndefined();
  });

  it('ne donne aucune méthode à un exercice ajouté à la volée', () => {
    expect(de('temp-123')).toBeUndefined();
  });
});

describe('buildSetMethodResolver — la méthode enregistrée avec la série', () => {
  const emom: ExerciseMethod = { type: 'emom', trainingMax: 15 };
  const types: WorkoutType[] = [{ id: 't', name: 'A', color: '0 0% 0%', exercises: [{ id: 'e', name: 'Tractions lestées', sets: 4, reps: 5, method: emom }] }];
  const serie = (more: object) => ({ exerciseId: 'e', exerciseName: 'Tractions lestées', ...more });

  it('une série faite en « Normal » n’a aucune méthode, même si l’exercice est un EMOM aujourd’hui', () => {
    expect(buildSetMethodResolver(types)(serie({ methodUsed: 'none' }))).toBeUndefined();
  });

  it('une série faite en Cluster est un Cluster, même si l’exercice est un EMOM aujourd’hui', () => {
    expect(buildSetMethodResolver(types)(serie({ methodUsed: 'cluster' }))?.type).toBe('cluster');
  });

  it('une série qui suit la méthode des Réglages reprend sa configuration', () => {
    expect(buildSetMethodResolver(types)(serie({ methodUsed: 'emom' }))).toBe(emom);
  });

  it('une ancienne série sans méthode enregistrée suit les Réglages, comme avant', () => {
    expect(buildSetMethodResolver(types)(serie({}))).toBe(emom);
  });

  it('un palier de test 1RM n’a jamais de méthode', () => {
    expect(buildSetMethodResolver(types)(serie({ isTestMax: true, methodUsed: 'emom' }))).toBeUndefined();
    expect(buildSetMethodResolver(types)(serie({ isTestMax: true }))).toBeUndefined();
  });
});
