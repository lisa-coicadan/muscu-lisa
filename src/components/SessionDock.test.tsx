import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise, SetLog } from '@/lib/types';

beforeEach(() => { localStorage.removeItem('fitness-tracker-session-dock'); localStorage.removeItem('fitness-tracker-auto-rest'); });
afterEach(() => vi.useRealTimers());

const curl: Exercise = { id: 'a', name: 'Curl pupitre', sets: 3, reps: 10 };
const press: Exercise = { id: 'b', name: 'Leg press', sets: 2, reps: 12 };
let draft: SetLog[] = [];
const start = (exercises: Exercise[] = [curl, press], extra: Partial<AppData> = {}) => {
  render(<WorkoutTab data={{ ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'w', name: 'Haut', color: '0 0% 0%', exercises }], ...extra } as AppData} onSaveSession={vi.fn()}
    onUpdateData={(p: Partial<AppData>) => { if (p.draftSession) draft = p.draftSession.sets; }} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
};
const dock = () => within(screen.getByRole('region', { name: /en cours$/ }));
const tap = (name: string | RegExp) => fireEvent.click(dock().getByRole('button', { name }));
const resting = () => dock().queryByRole('button', { name: 'Repos en cours, régler' });

describe('« Série en cours »', () => {
  it('règle poids et reps, puis valide : la carte suit, les séries d’après aussi', () => {
    start();
    tap('Plus, Poids en cours, Curl pupitre');
    tap('Moins, Répétitions en cours, Curl pupitre');
    expect((screen.getAllByLabelText(/^Poids Série \d, Curl/) as HTMLInputElement[]).map(i => i.value)).toEqual(['2.5', '2.5', '2.5']);
    tap('Valider la série 1');
    expect(draft[0]).toMatchObject({ weight: 2.5, reps: 9, completed: true });
    expect(screen.getByRole('button', { name: 'Série 1 validée' })).toBeInTheDocument();
    expect(dock().getByText('Série 2 sur 3')).toBeInTheDocument();
  });

  it('ajoute et supprime une série', () => {
    start();
    tap('Ajouter une série à l’exercice en cours');
    expect(dock().getByText('Série 1 sur 4')).toBeInTheDocument();
    tap('Supprimer la série en cours');
    expect(dock().getByText('Série 1 sur 3')).toBeInTheDocument();
  });

  it('propose l’exercice suivant, puis de terminer', () => {
    start([{ ...curl, sets: 1 }, { ...press, sets: 1 }]);
    tap('Valider la série 1');
    tap('Suivant : Leg press');
    tap('Valider la série 1');
    tap('Finir la séance');
    expect(screen.getByRole('button', { name: /enregistrer la séance/i })).toBeInTheDocument();
  });

  it('se baisse et se remonte sans rien changer à la liste, et garde ce choix', () => {
    start();
    const card = document.querySelector('[data-exercise-card="a"]')!;
    const before = card.innerHTML;
    tap('Baisser « Série en cours »');
    expect(card.innerHTML).toBe(before);
    expect(localStorage.getItem('fitness-tracker-session-dock')).toBe('off');
    fireEvent.click(screen.getByRole('button', { name: 'Remonter « Série en cours »' }));
    expect(card.innerHTML).toBe(before);
  });

  it('superset : un seul geste valide les deux exercices', () => {
    start([{ ...curl, supersetGroupId: 'g', supersetRole: 'A' }, { ...press, sets: 3, supersetGroupId: 'g', supersetRole: 'B' }]);
    tap('Valider la série 1');
    expect(draft.filter(s => s.completed).map(s => s.exerciseId)).toEqual(['a', 'b']);
  });

  it('5/3/1 : « Échec » note une rep de moins, un AMRAP vide mène à son champ', () => {
    start([{ id: 's', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentWeek: 1, currentCycle: 1 } } as Exercise]);
    tap('Échec');
    expect(draft[0]).toMatchObject({ completed: true, failed: true, reps: 4, targetReps: 5 });
    tap('Valider la série 2');
    tap('Valider la série 3');
    expect(document.activeElement).toBe(dock().getByLabelText('Répétitions en cours, Squat'));
    expect(draft[2].completed).toBe(false);
  });

  it('cluster : moins de reps que prévu compte comme raté', () => {
    start([{ id: 'c', name: 'Face pull', sets: 3, reps: 5, method: { type: 'cluster', trainingMax: 60 } } as Exercise]);
    const planned = draft[0].reps;
    tap('Moins, Répétitions en cours, Face pull');
    tap('Valider le bloc 1');
    expect(draft[0]).toMatchObject({ completed: true, failed: true, reps: planned - 1, targetReps: planned });
  });

  it('EMOM : « Minute en cours », sans repos ni chrono automatique', () => {
    start([{ id: 'e', name: 'Dips', sets: 5, reps: 3, method: { type: 'emom', trainingMax: 20 } } as Exercise]);
    expect(screen.getByRole('region', { name: 'Minute en cours' })).toBeInTheDocument();
    expect(dock().queryByRole('button', { name: /repos/i })).not.toBeInTheDocument();
    expect(dock().queryByRole('checkbox')).not.toBeInTheDocument();
    tap('Valider la minute 1');
    expect(draft[0].completed).toBe(true);
  });
});

describe('le RPE', () => {
  const squat: Exercise = { id: 's', name: 'Squat', sets: 2, reps: 5 };
  it('force : demandé en bas après chaque série, et noté aussi sur la carte', () => {
    start([squat], { forceExercises: ['Squat'] });
    expect(dock().queryByRole('slider')).not.toBeInTheDocument();
    tap('Valider la série 1');
    fireEvent.change(dock().getByRole('slider'), { target: { value: '9' } });
    expect(draft[0].rpe).toBe(9);
    expect((screen.getByLabelText('RPE Série 1, Squat') as HTMLInputElement).value).toBe('9');
  });

  it('baissée, il se note sur la carte comme avant', () => {
    start([squat], { forceExercises: ['Squat'] });
    tap('Baisser « Série en cours »');
    fireEvent.click(screen.getByRole('button', { name: 'Valider Série 1' }));
    fireEvent.change(screen.getByLabelText('RPE Série 1, Squat'), { target: { value: '7' } });
    expect(draft[0].rpe).toBe(7);
  });
});

describe('le repos automatique', () => {
  it('part à la validation, sans ouvrir de fenêtre, et s’arrête si on dévalide', () => {
    start();
    expect(resting()).toBeNull();
    tap('Valider la série 1');
    expect(resting()).toHaveTextContent('1:30');
    expect(screen.queryByText('Minuteur de repos')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Série 1 validée' }));
    expect(resting()).toBeNull();
  });

  it('part aussi depuis la carte, baissée', () => {
    vi.useFakeTimers();
    start();
    tap('Baisser « Série en cours »');
    fireEvent.click(screen.getByRole('button', { name: 'Valider Série 1' }));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(document.body.textContent).toContain('1:25');
  });

  it('se coupe avec « Chrono automatique », gardé pour la suite', () => {
    start();
    fireEvent.click(dock().getByRole('checkbox', { name: 'Chrono automatique' }));
    tap('Valider la série 1');
    expect(resting()).toBeNull();
    expect(localStorage.getItem('fitness-tracker-auto-rest')).toBe('off');
    tap(/^Lancer le repos/);
    expect(resting()).not.toBeNull();
  });

  it('ne part ni pour un échauffement ni pour la toute dernière série', () => {
    start([{ ...curl, sets: 1 }]);
    fireEvent.click(screen.getByRole('button', { name: /échauffement/i }));
    tap('Valider l’échauffement 1');
    expect(draft[0]).toMatchObject({ isWarmup: true, completed: true });
    expect(resting()).toBeNull();
    while (dock().queryByRole('button', { name: /Valider l’échauffement/ })) tap(/Valider l’échauffement/);
    tap('Valider la série 1');
    expect(draft.every(s => s.completed)).toBe(true);
    expect(document.querySelector('[data-timer-bubble]')?.textContent ?? '').not.toContain('1:30');
  });

  it('régler le repos par défaut ne coupe pas celui en cours', () => {
    start();
    tap('Valider la série 1');
    fireEvent.click(screen.getByRole('button', { name: 'Options de la séance' }));
    fireEvent.click(screen.getByRole('button', { name: '15 secondes de repos en plus' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(resting()).not.toBeNull();
  });

  it('continue pendant qu’on regarde l’historique', () => {
    start();
    tap('Valider la série 1');
    fireEvent.click(screen.getByRole('button', { name: 'Historique de Curl pupitre' }));
    fireEvent.click(screen.getAllByRole('button', { name: /retour/i })[0]);
    expect(resting()).not.toBeNull();
  });
});
