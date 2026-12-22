import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { openCard } from '@/test/session';
import WorkoutTab from './WorkoutTab';
import SessionSummary from './SessionSummary';
import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { AppData, DEFAULT_APP_DATA, Exercise, SessionLog, SetLog } from '@/lib/types';

const curl: Exercise = { id: 'a', name: 'Curl pupitre', sets: 2, reps: 10 };
const start = (exercises: Exercise[], sessions: SessionLog[] = []) => {
  // Les mouvements Force sont cochés « à suivre » : seuls ceux-là sont notés série par série.
  const data = { ...DEFAULT_APP_DATA, forceExercises: [...FORCE_ELIGIBLE_MOVEMENTS], sessions, workoutTypes: [{ id: 'wt1', name: 'Bras', color: '189 94% 55%', exercises }] } as AppData;
  const onSaveSession = vi.fn();
  render(<WorkoutTab data={data} onSaveSession={onSaveSession} onUpdateData={vi.fn()} selectedDate="2026-11-30" />);
  screen.getAllByRole('button', { expanded: false }).slice(0, 1).forEach(row => fireEvent.click(row)); // date passée : tout est replié
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
  return onSaveSession;
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const question = () => screen.queryByText('Tout l’exercice');
const slider = (name = 'Curl pupitre') => screen.getByLabelText(`RPE, ${name}`) as HTMLInputElement;
// Comme au doigt : on déplace puis on relâche (le relâché note aussi la position de repos).
const rate = (value: number, name?: string) => {
  fireEvent.change(slider(name), { target: { value: String(value) } });
  fireEvent.pointerUp(slider(name));
};
const weight = (n: number, value: string) => {
  const field = screen.getByLabelText(`Poids Série ${n}, Curl pupitre (kg)`);
  fireEvent.change(field, { target: { value } });
  fireEvent.blur(field, { target: { value } });
};
const validateAll = () => { click('Valider Série 1'); click('Valider Série 2'); };

describe('effort en fin d’exercice', () => {
  it('apparaît seulement quand toutes les séries sont validées, rien de prérempli', () => {
    start([curl]);
    expect(question()).not.toBeInTheDocument();
    click('Valider Série 1');
    expect(question()).not.toBeInTheDocument();
    click('Valider Série 2');
    expect(question()).toBeInTheDocument();
    expect(slider()).toHaveAttribute('aria-valuetext', 'Pas encore noté');
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('est encadrée sur fond gris, avec un contour tant qu’elle attend une réponse', () => {
    start([curl]);
    validateAll();
    const box = () => slider().closest('[data-effort-question]')!;
    expect(box()).toHaveClass('bg-secondary', 'border', 'border-accent-blue/70');
    rate(8);
    expect(box()).toHaveClass('bg-secondary', 'border-border');
    expect(box()).not.toHaveClass('border-accent-blue/70');
  });

  it('enregistre aussi un toucher sur la position grisée', () => {
    start([curl]);
    validateAll();
    fireEvent.pointerUp(slider());
    expect(slider()).toHaveAttribute('aria-valuetext', '8 sur 10');
  });

  it('va de « ≤6 » à 10 : plus de notes de 1 à 5', () => {
    const onSave = start([curl]);
    validateAll();
    expect([slider().min, slider().max]).toEqual(['6', '10']);
    ['≤6', '7', '8', '9', '10'].forEach(step => expect(screen.getByText(step)).toBeInTheDocument());
    rate(3);
    expect(slider()).toHaveAttribute('aria-valuetext', '6 ou moins sur 10');
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    expect(onSave.mock.calls[0][0].exerciseDifficulty).toEqual({ a: 6 });
  });

  it('est le même curseur pour un exercice et pour une série', () => {
    start([curl, { id: 'b', name: 'Tractions', sets: 1, reps: 5 }]);
    screen.getAllByRole('button', { name: /^Valider/ }).forEach(b => fireEvent.click(b));
    const exercise = slider();
    openCard('Tractions');
    click(/^Valider/);
    const serie = screen.getByLabelText('RPE Série 1, Tractions') as HTMLInputElement;
    expect([serie.min, serie.max, serie.step, serie.className]).toEqual([exercise.min, exercise.max, exercise.step, exercise.className]);
    expect([serie.min, serie.max]).toEqual(['6', '10']);
  });

  it('enregistre un toucher sur la série la plus lourde et comme note de l’exercice', () => {
    const onSave = start([curl]);
    weight(1, '12');
    weight(2, '14');
    validateAll();
    rate(8);
    click(/terminer la séance/i);
    expect(screen.queryByText(/sans note/)).not.toBeInTheDocument();
    click(/enregistrer la séance/i);
    const saved: SessionLog = onSave.mock.calls[0][0];
    expect(saved.exerciseDifficulty).toEqual({ a: 8 });
    expect(saved.sets.map((s: SetLog) => [s.weight, s.rpe])).toEqual([[12, undefined], [14, 8]]);
  });

  it('reste modifiable après la note', () => {
    start([curl]);
    validateAll();
    rate(8);
    rate(9);
    expect(slider().value).toBe('9');
  });

  it('disparaît dès qu’une série est décochée, et la note est gardée', () => {
    start([curl]);
    validateAll();
    rate(8);
    click('Série 2 validée');
    expect(question()).not.toBeInTheDocument();
    expect(screen.queryByLabelText('RPE, Curl pupitre')).not.toBeInTheDocument();
    click('Valider Série 2');
    expect(slider()).toHaveAttribute('aria-valuetext', '8 sur 10');
  });

  it('ne compare pas quand les reps diffèrent', () => {
    const past: SessionLog = {
      id: 'p', date: '2026-11-09', workoutTypeId: 'wt1', workoutTypeName: 'Bras', startTime: 1,
      sets: [{ exerciseId: 'a', exerciseName: 'Curl pupitre', setNumber: 1, reps: 6, weight: 14, completed: true }],
      exerciseDifficulty: { a: 9 },
    };
    start([curl], [past]);
    weight(1, '14');
    validateAll();
    rate(8);
    expect(screen.queryByText(/il y a 21 j/)).not.toBeInTheDocument();
  });

  it('compare après le choix seulement, à charge et reps égales', () => {
    const past: SessionLog = {
      id: 'p', date: '2026-11-09', workoutTypeId: 'wt1', workoutTypeName: 'Bras', startTime: 1,
      sets: [{ exerciseId: 'a', exerciseName: 'Curl pupitre', setNumber: 1, reps: 10, weight: 14, completed: true }],
      exerciseDifficulty: { a: 9 },
    };
    start([curl], [past]);
    weight(1, '14');
    validateAll();
    expect(screen.queryByText(/il y a 21 j/)).not.toBeInTheDocument(); // pas d’influence
    rate(8);
    expect(screen.getByText("Plus facile qu'il y a 21 j (9 → 8)")).toBeInTheDocument();
  });

  it('laisse les mouvements Force notés série par série, comme avant', () => {
    start([{ id: 'a', name: 'Tractions', sets: 1, reps: 5 }]);
    expect(screen.queryByLabelText('RPE Série 1, Tractions')).not.toBeInTheDocument();
    click('Valider Série 1');
    expect(question()).not.toBeInTheDocument();
    expect(screen.getByLabelText('RPE Série 1, Tractions')).toBeInTheDocument();
  });

  it('s’affiche aussi sur une carte EMOM une fois toutes les minutes faites', () => {
    start([{ id: 'a', name: 'Face pull', sets: 3, reps: 5, method: { type: 'emom', trainingMax: 30, durationMinutes: 2 } } as Exercise]);
    click(/^Min 1 ·/);
    expect(question()).not.toBeInTheDocument();
    click(/^Min 2 ·/);
    expect(question()).toBeInTheDocument();
  });
});

describe('effort — Cluster et superset', () => {
  it('s’affiche sur une carte Cluster une fois toutes les mini-séries faites', () => {
    start([{ id: 'a', name: 'Face pull', sets: 3, reps: 5, method: { type: 'cluster', trainingMax: 30 } } as Exercise]);
    const tiles = screen.getAllByRole('button', { name: /^\d+(\.\d+)?kg × \d+$/ });
    tiles.slice(0, -1).forEach(t => fireEvent.click(t));
    expect(question()).not.toBeInTheDocument();
    fireEvent.click(tiles[tiles.length - 1]);
    expect(question()).toBeInTheDocument();
  });

  it('pose une question nommée par exercice dans un superset', () => {
    const rowing: Exercise = { id: 'b', name: 'Rowing poulie', sets: 2, reps: 10 };
    const onSave = start([curl, rowing]);
    click('Options de Curl pupitre');
    click('Lier avec Rowing poulie');
    screen.getAllByRole('button', { name: /^Valider/ }).forEach(b => fireEvent.click(b));
    rate(7);
    rate(9, 'Rowing poulie');
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    expect(onSave.mock.calls[0][0].exerciseDifficulty).toEqual({ a: 7, b: 9 });
  });
});

describe('effort — superset : chaque exercice sur sa propre série la plus lourde', () => {
  it('pose chaque note sur la série la plus lourde de son exercice, à des tours différents', () => {
    const rowing: Exercise = { id: 'b', name: 'Rowing poulie', sets: 2, reps: 10 };
    const onSave = start([curl, rowing]);
    click('Options de Curl pupitre');
    click('Lier avec Rowing poulie');
    const load = (n: number, name: string, value: string) => {
      const field = screen.getByLabelText(`Poids série ${n}, ${name} (kg)`);
      fireEvent.change(field, { target: { value } });
      fireEvent.blur(field, { target: { value } });
    };
    load(1, 'Curl pupitre', '16');
    load(2, 'Curl pupitre', '12');
    load(1, 'Rowing poulie', '30');
    load(2, 'Rowing poulie', '40');
    screen.getAllByRole('button', { name: /^Valider/ }).forEach(b => fireEvent.click(b));
    expect(screen.getByText(/sur 16 kg × 10/)).toBeInTheDocument();
    expect(screen.getByText(/sur 40 kg × 10/)).toBeInTheDocument();
    rate(7);
    expect(slider('Rowing poulie')).toHaveAttribute('aria-valuetext', 'Pas encore noté');
    rate(9, 'Rowing poulie');
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    const rated = onSave.mock.calls[0][0].sets.filter((s: SetLog) => s.rpe !== undefined);
    expect(rated.map((s: SetLog) => [s.exerciseName, s.weight, s.rpe])).toEqual([['Curl pupitre', 16, 7], ['Rowing poulie', 40, 9]]);
  });
});

describe('effort — mouvements Force en superset, Cluster et EMOM', () => {
  const squat = (method?: Exercise['method']): Exercise => ({ id: 's', name: 'Squat', sets: 2, reps: 5, method });
  const serie = (n: number) => screen.queryByLabelText(`RPE Série ${n}, Squat`);

  it('en Cluster : une note par série, dès que ses mini-séries sont faites', () => {
    const onSave = start([squat({ type: 'cluster', trainingMax: 100, numSeries: 2 })]);
    const tiles = screen.getAllByRole('button', { name: /^\d+(\.\d+)?kg × \d+$/ });
    tiles.slice(0, 2).forEach(t => fireEvent.click(t));
    expect(serie(1)).not.toBeInTheDocument();
    fireEvent.click(tiles[2]);
    expect(serie(1)).toBeInTheDocument(); // sans attendre la série 2
    expect(serie(2)).not.toBeInTheDocument();
    tiles.slice(3).forEach(t => fireEvent.click(t));
    expect(question()).not.toBeInTheDocument(); // pas de note globale en plus
    [[1, '7'], [2, '9']].forEach(([n, v]) => fireEvent.change(serie(n as number)!, { target: { value: v } }));
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    expect(onSave.mock.calls[0][0].exerciseDifficulty).toEqual({ s: 8 });
  });

  it('en séries simples : le curseur suit la validation de sa série, échec compris', () => {
    start([squat()]);
    expect(serie(1)).not.toBeInTheDocument();
    click('Valider Série 1');
    expect(serie(1)).toBeInTheDocument();
    expect(serie(2)).not.toBeInTheDocument();
    click('Série 1 validée');
    expect(serie(1)).not.toBeInTheDocument();
  });

  it('ne compte pas la note d’une série finalement décochée', () => {
    const onSave = start([squat()]);
    click('Valider Série 1');
    click('Valider Série 2');
    fireEvent.change(serie(1)!, { target: { value: '9' } });
    fireEvent.change(serie(2)!, { target: { value: '7' } });
    click('Série 2 validée');
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    expect(onSave.mock.calls[0][0].exerciseDifficulty).toEqual({ s: 9 });
  });

  it('en EMOM : une seule note pour tout le bloc', () => {
    const onSave = start([squat({ type: 'emom', trainingMax: 100, durationMinutes: 2 })]);
    click(/^Min 1 ·/);
    expect(question()).not.toBeInTheDocument();
    click(/^Min 2 ·/);
    expect(screen.getAllByLabelText(/^RPE/)).toHaveLength(1);
    rate(9, 'Squat');
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    expect(onSave.mock.calls[0][0].exerciseDifficulty).toEqual({ s: 9 });
  });

  it('en superset : un curseur par mouvement Force dès que le tour est validé', () => {
    start([squat(), { id: 'b', name: 'Soulevé de terre', sets: 2, reps: 5 }]);
    click('Options de Squat');
    click('Lier avec Soulevé de terre');
    expect(screen.queryByLabelText(/^RPE/)).not.toBeInTheDocument();
    click('Valider la série 1');
    expect(screen.getAllByLabelText(/^RPE Série 1, /)).toHaveLength(2);
    expect(screen.queryByLabelText(/^RPE Série 2, /)).not.toBeInTheDocument();
    fireEvent.change(serie(1)!, { target: { value: '9' } });
    expect(screen.getByLabelText('RPE Série 1, Soulevé de terre')).toHaveAttribute('aria-valuetext', 'Pas encore noté');
    click('Valider la série 2');
    expect(screen.queryByLabelText('RPE, Squat')).not.toBeInTheDocument(); // pas de seconde question
  });
});

describe('effort — depuis « ⋯ » quand les séries ne sont pas toutes validées', () => {
  const menu = () => click('Options de Curl pupitre');

  it('n’est pas proposé avant la première série validée', () => {
    start([curl]);
    menu();
    expect(screen.queryByLabelText('RPE, Curl pupitre')).not.toBeInTheDocument();
  });

  it('se note dans « ⋯ » après une série sur deux, et s’enregistre', () => {
    const onSave = start([curl]);
    click('Valider Série 1');
    expect(screen.queryByLabelText('RPE, Curl pupitre')).not.toBeInTheDocument(); // pas sur la carte
    menu();
    rate(9);
    expect(slider()).toHaveAttribute('aria-valuetext', '9 sur 10');
    fireEvent.keyDown(slider(), { key: 'Escape' }); // referme « ⋯ »
    click(/terminer la séance/i);
    expect(screen.queryByText(/sans note/)).not.toBeInTheDocument();
    click(/enregistrer la séance/i);
    expect(onSave.mock.calls[0][0].exerciseDifficulty).toEqual({ a: 9 });
  });

  it('quitte « ⋯ » pour la carte quand tout est validé, sans doublon', () => {
    start([curl]);
    validateAll();
    menu();
    expect(screen.getAllByLabelText('RPE, Curl pupitre')).toHaveLength(1);
  });
});

describe('récap — rattrapage des oublis', () => {
  const session: SessionLog = {
    id: 's', date: '2026-11-30', workoutTypeId: 'wt1', workoutTypeName: 'Bras', startTime: 1,
    sets: [
      { exerciseId: 'a', exerciseName: 'Curl pupitre', setNumber: 1, reps: 10, weight: 14, completed: true },
      { exerciseId: 'b', exerciseName: 'Rowing', setNumber: 1, reps: 10, weight: 30, completed: true },
      { exerciseId: 'c', exerciseName: 'Mollets', setNumber: 1, reps: 10, weight: 60, completed: false },
    ],
    exerciseDifficulty: { b: 7 },
  };

  it('liste seulement les exercices faits sans note, et enregistre le toucher', () => {
    const onSave = vi.fn();
    render(<SessionSummary session={session} onSave={onSave} onBack={vi.fn()} />);
    expect(screen.getByText('1 exercice sans note (facultatif)')).toBeInTheDocument();
    expect(slider()).toBeInTheDocument();
    expect(screen.queryByLabelText('RPE, Mollets')).not.toBeInTheDocument();
    rate(9);
    click(/enregistrer la séance/i);
    expect(onSave.mock.calls[0][0].exerciseDifficulty).toEqual({ a: 9, b: 7 });
    expect(onSave.mock.calls[0][0].sets[0].rpe).toBe(9);
  });

  it('reste facultatif : sans toucher, aucune note inventée', () => {
    const onSave = vi.fn();
    render(<SessionSummary session={session} onSave={onSave} onBack={vi.fn()} />);
    click(/enregistrer la séance/i);
    expect(onSave.mock.calls[0][0].exerciseDifficulty).toEqual({ b: 7 });
  });

  it('demande la forme de la séance, sans la mélanger au RPE', () => {
    render(<SessionSummary session={session} onSave={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByText('Comment tu t’es senti·e ?')).toBeInTheDocument();
    expect(screen.queryByText(/RPE de la séance/)).not.toBeInTheDocument();
  });
});

describe('exercice Force non coché « à suivre »', () => {
  it('se note une seule fois, comme les autres', () => {
    const data = { ...DEFAULT_APP_DATA, forceExercises: [], sessions: [], workoutTypes: [{ id: 'wt1', name: 'Jambes', color: '189 94% 55%', exercises: [{ id: 's', name: 'Squat', sets: 1, reps: 5 }] }] } as AppData;
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} selectedDate="2026-11-30" />);
    screen.getAllByRole('button', { expanded: false }).slice(0, 1).forEach(row => fireEvent.click(row)); // date passée : tout est replié
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    click('Valider Série 1');
    expect(screen.queryByLabelText(/RPE série/i)).not.toBeInTheDocument();
    expect(question()).toBeInTheDocument();
  });
});

describe('test 1RM réservé aux exercices cochés', () => {
  const ouvre = (forceExercises: string[]) => {
    const data = { ...DEFAULT_APP_DATA, forceExercises, workoutTypes: [{ id: 'wt1', name: 'Jambes', color: '189 94% 55%', exercises: [{ id: 's', name: 'Squat', sets: 1, reps: 5 }] }] } as AppData;
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} selectedDate="2026-11-30" />);
    screen.getAllByRole('button', { expanded: false }).slice(0, 1).forEach(row => fireEvent.click(row)); // date passée : tout est replié
    click(/démarrer la séance/i);
    click('Options de la séance');
  };
  it('Squat décoché : pas de « Tester un 1RM »', () => {
    ouvre([]);
    expect(screen.queryByRole('button', { name: /tester un 1RM/i })).not.toBeInTheDocument();
  });
  it('Squat coché : le lien est là', () => {
    ouvre(['Squat']);
    expect(screen.getByRole('button', { name: /tester un 1RM/i })).toBeInTheDocument();
  });
});
