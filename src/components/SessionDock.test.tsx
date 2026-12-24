import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { openCard, openTestDay } from '@/test/session';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise, SetLog } from '@/lib/types';

beforeEach(() => { localStorage.removeItem('fitness-tracker-auto-rest'); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

// Un pouce normal laisse passer un instant entre deux touchers (un double toucher ne compte qu'une fois).
let later = 0;
beforeEach(() => { const now = Date.now; vi.spyOn(Date, 'now').mockImplementation(() => now.call(Date) + later); });

const curl: Exercise = { id: 'a', name: 'Curl pupitre', sets: 3, reps: 10 };
const press: Exercise = { id: 'b', name: 'Leg press', sets: 2, reps: 12 };
let draft: SetLog[] = [];
const pill = () => screen.queryByRole('button', { name: /^Remonter « .* en cours »$/ });
const startClosed = (exercises: Exercise[] = [curl, press], extra: Partial<AppData> = {}, selectedDate?: string) => {
  render(<WorkoutTab data={{ ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'w', name: 'Haut', color: '0 0% 0%', exercises }], ...extra } as AppData} onSaveSession={vi.fn()} selectedDate={selectedDate}
    onUpdateData={(p: Partial<AppData>) => { if (p.draftSession) draft = p.draftSession.sets; }} />);
  if (selectedDate) fireEvent.click(screen.getAllByRole('button', { expanded: false })[0]); // jour passé : tout est replié
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
};
// Fermée au départ : ces tests-ci la remontent d'abord.
const start = (...args: Parameters<typeof startClosed>) => { startClosed(...args); if (pill()) fireEvent.click(pill()!); };
const dock = () => within(screen.getByRole('region', { name: /en cours$/ }));
const quickTap = (name: string | RegExp) => fireEvent.click(dock().getByRole('button', { name }));
const tap = (name: string | RegExp) => { later += 600; quickTap(name); };
const resting = () => dock().queryByRole('timer', { name: 'Repos restant' });
const skip = () => tap('Passer le repos');

describe('« Série en cours »', () => {
  it('règle poids et reps, puis valide : la carte suit, les séries d’après aussi', () => {
    start();
    tap('Plus, Poids en cours, Curl pupitre');
    tap('Moins, Répétitions en cours, Curl pupitre');
    expect((screen.getAllByLabelText(/^Poids Série \d, Curl/) as HTMLInputElement[]).map(i => i.value)).toEqual(['2.5', '2.5', '2.5']);
    tap('Valider la série 1');
    expect(draft[0]).toMatchObject({ weight: 2.5, reps: 9, completed: true });
    expect(screen.getByRole('button', { name: 'Série 1 validée' })).toBeInTheDocument();
    expect(dock().getByText('Repos, puis série 2 sur 3')).toBeInTheDocument();
    skip();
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
    skip();
    tap('Valider la série 1');
    tap('Finir la séance');
    expect(screen.getByRole('button', { name: /enregistrer la séance/i })).toBeInTheDocument();
  });

  it('est fermée quand on ouvre une séance ; un toucher ou un glissement vers le haut l’ouvre', () => {
    startClosed();
    const at = (clientY: number) => ({ touches: [{ clientX: 100, clientY }] });
    fireEvent.touchStart(pill()!, at(600));
    fireEvent.touchMove(pill()!, at(590)); // trop petit
    expect(pill()).toBeInTheDocument();
    fireEvent.touchMove(pill()!, at(560));
    expect(dock().getByText('Série 1 sur 3')).toBeInTheDocument();
    tap('Baisser « Série en cours »');
    fireEvent.click(pill()!);
    expect(pill()).not.toBeInTheDocument();
  });

  it('se baisse et se remonte sans rien changer à la liste', () => {
    start();
    const card = document.querySelector('[data-exercise-card="a"]')!;
    const before = card.innerHTML;
    tap('Baisser « Série en cours »');
    expect(card.innerHTML).toBe(before);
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
    skip();
    tap('Valider la série 2');
    skip();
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

  it('en bleu tant qu’il n’est pas noté, seulement là où il est demandé', () => {
    start([squat], { forceExercises: ['Squat'] });
    tap('Valider la série 1');
    const colour = (el: HTMLElement) => el.style.getPropertyValue('--rpe-color');
    expect(colour(dock().getByRole('slider'))).toContain('--accent-blue');
    expect(colour(screen.getByLabelText('RPE Série 1, Squat'))).toBe('');
    fireEvent.change(dock().getByRole('slider'), { target: { value: '9' } });
    expect(colour(dock().getByRole('slider'))).not.toContain('--accent-blue');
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

  it('coupé dans les données du compte : il l’est ici, même si ce téléphone disait le contraire', () => {
    localStorage.setItem('fitness-tracker-auto-rest', 'on');
    start([curl], { autoRest: false });
    expect(dock().getByRole('checkbox', { name: 'Chrono automatique' })).not.toBeChecked();
    tap('Valider la série 1');
    expect(resting()).toBeNull();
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
    expect(document.body.textContent).not.toContain('1:30');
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

describe('corrections après relecture', () => {
  const squat: Exercise = { id: 's', name: 'Squat', sets: 2, reps: 5 };
  const pair = (first: Exercise, second: Exercise): Exercise[] =>
    [{ ...first, sets: 2, supersetGroupId: 'g', supersetRole: 'A' }, { ...second, sets: 2, supersetGroupId: 'g', supersetRole: 'B' }];

  it.each([['en premier', pair(squat, press)], ['en second', pair(press, squat)]])('test 1RM sur un exercice en superset, %s : l’autre garde ses séries, et annuler les relie', (_, exercises) => {
    start(exercises, { forceExercises: ['Squat'] });
    openTestDay();
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: /lancer le test/i }));
    expect(dock().getByText('Squat')).toBeInTheDocument();
    expect(dock().getByRole('button', { name: 'Réussie' })).toBeInTheDocument();
    openCard('Leg press');
    expect(dock().getByText('Série 1 sur 2')).toBeInTheDocument();
    openCard('Squat');
    fireEvent.click(screen.getByRole('button', { name: /Annuler le test/ }));
    expect(screen.getByRole('button', { name: /^Délier le superset/ })).toBeInTheDocument();
  });

  it('un double toucher ne valide qu’une série', () => {
    start();
    tap('Valider la série 1');
    quickTap('Passer le repos');
    expect(resting()).not.toBeNull();
    expect(draft.filter(s => s.completed)).toHaveLength(1);
    skip();
    tap('Valider la série 2');
    expect(draft.filter(s => s.completed)).toHaveLength(2);
  });

  it('un double toucher sur la dernière série ne termine pas la séance', () => {
    start([{ ...curl, sets: 1 }]);
    tap('Valider la série 1');
    quickTap('Finir la séance');
    expect(screen.queryByRole('button', { name: /enregistrer la séance/i })).not.toBeInTheDocument();
  });

  it('des échauffements sautés ne reviennent pas une fois l’exercice fini, ni le repos', () => {
    start([{ ...curl, sets: 1 }]);
    fireEvent.click(screen.getByRole('button', { name: /échauffement/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Valider Série 1' }));
    expect(dock().getByRole('button', { name: 'Finir la séance' })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('1:30');
  });

  it('dévalider une autre série laisse le repos, dévalider la sienne l’arrête', () => {
    start();
    tap('Valider la série 1');
    skip();
    tap('Valider la série 2');
    fireEvent.click(screen.getByRole('button', { name: 'Série 1 validée' }));
    expect(resting()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Série 2 validée' }));
    expect(resting()).toBeNull();
  });

  it('un exercice ajouté sans nom n’est pas proposé ensuite', () => {
    start([{ ...curl, sets: 1 }]);
    fireEvent.click(screen.getByRole('button', { name: /Ajouter un exercice/ }));
    openCard('Curl pupitre');
    tap('Valider la série 1');
    expect(dock().getByRole('button', { name: 'Finir la séance' })).toBeInTheDocument();
  });

  it('un poids tapé puis validé aussitôt descend sur les séries suivantes', () => {
    start();
    const field = dock().getByLabelText('Poids en cours, Curl pupitre');
    act(() => field.focus());
    fireEvent.change(field, { target: { value: '60' } });
    tap('Valider la série 1');
    expect(draft.slice(0, 3).map(s => s.weight)).toEqual([60, 60, 60]);
  });

  it('une séance remplie pour un jour passé ne lance pas de repos', () => {
    start([curl], {}, '2026-01-05');
    tap('Valider la série 1');
    expect(resting()).toBeNull();
  });

  it('« Chrono automatique » est le même réglage pour un Cluster', () => {
    localStorage.setItem('fitness-tracker-auto-rest', 'off');
    start([{ id: 'c', name: 'Face pull', sets: 3, reps: 5, method: { type: 'cluster', trainingMax: 60 } } as Exercise]);
    expect(dock().getByRole('checkbox', { name: 'Chrono automatique' })).not.toBeChecked();
    tap('Valider le bloc 1');
    expect(resting()).toBeNull();
  });

  it('le nouveau repos par défaut s’applique au repos suivant', () => {
    start();
    tap('Valider la série 1');
    fireEvent.click(screen.getByRole('button', { name: 'Options de la séance' }));
    fireEvent.click(screen.getByRole('button', { name: '15 secondes de repos en plus' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Série 1 validée' }));
    expect(dock().getByRole('button', { name: /^Lancer le repos/ })).toHaveTextContent('1:45');
    tap('Baisser « Série en cours »');
    fireEvent.click(screen.getByRole('button', { name: /minuteur/i }));
    expect(document.querySelector('[data-timer-panel]')!.textContent).toContain('1:45');
  });
});

describe('le repos en grand', () => {
  const squat: Exercise = { id: 's', name: 'Squat', sets: 3, reps: 5 };
  // Le chrono avance avec l'horloge simulée.
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  it('prend la place de la série, avec le RPE en force, puis passe seul à la série d’après', () => {
    vi.useFakeTimers();
    start([squat], { forceExercises: ['Squat'], forceRestDuration: 60 });
    tap('Valider la série 1');
    expect(resting()).toHaveTextContent('1:00');
    expect(dock().queryByLabelText('Poids en cours, Squat')).not.toBeInTheDocument();
    fireEvent.change(dock().getByRole('slider'), { target: { value: '9' } });
    expect(draft[0].rpe).toBe(9);
    wait(61_000);
    expect(resting()).toBeNull();
    expect(dock().getByRole('button', { name: 'Valider la série 2' })).toBeInTheDocument();
    expect(dock().queryByRole('slider')).not.toBeInTheDocument();
  });

  it('un RPE pas encore noté quand le chrono sonne reste demandé, et ne part pas au premier geste', () => {
    vi.useFakeTimers();
    start([squat], { forceExercises: ['Squat'], forceRestDuration: 60 });
    tap('Valider la série 1');
    wait(61_000);
    fireEvent.change(dock().getByRole('slider'), { target: { value: '9' } });
    expect(draft[0].rpe).toBe(9);
    expect(dock().getByRole('slider')).toBeInTheDocument();
  });

  it('sans chrono automatique, le RPE se note avec la série d’après', () => {
    localStorage.setItem('fitness-tracker-auto-rest', 'off');
    start([squat], { forceExercises: ['Squat'] });
    tap('Valider la série 1');
    expect(resting()).toBeNull();
    fireEvent.change(dock().getByRole('slider'), { target: { value: '7' } });
    expect(draft[0].rpe).toBe(7);
    expect(dock().getByRole('button', { name: 'Valider la série 2' })).toBeInTheDocument();
  });

  it('se rallonge et se raccourcit de 15 secondes, pour ce repos seulement', () => {
    start();
    tap('Valider la série 1');
    tap('15 secondes de plus');
    expect(resting()).toHaveTextContent('1:45');
    tap('15 secondes de moins');
    tap('15 secondes de moins');
    expect(resting()).toHaveTextContent('1:15');
    skip();
    expect(dock().getByRole('button', { name: /^Lancer le repos/ })).toHaveTextContent('1:30');
  });

  it('un seul chrono : la bulle n’existe que « Série en cours » baissée', () => {
    start();
    expect(screen.queryByRole('button', { name: 'Ouvrir le minuteur de repos' })).not.toBeInTheDocument();
    tap('Valider la série 1');
    expect(document.body.textContent!.match(/1:30/g)).toHaveLength(1);
    tap('Baisser « Série en cours »');
    expect(document.body.textContent!.match(/1:30/g)).toHaveLength(1);
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });

  it('EMOM : pas de bulle non plus tant que « Minute en cours » est remontée', () => {
    start([{ id: 'e', name: 'Dips', sets: 5, reps: 3, method: { type: 'emom', trainingMax: 20 } } as Exercise]);
    expect(screen.queryByRole('button', { name: 'Ouvrir le minuteur de repos' })).not.toBeInTheDocument();
  });

  it('dit où se règle le repos par défaut', () => {
    start();
    expect(dock().getByRole('checkbox', { name: 'Chrono automatique' })).toHaveAccessibleDescription('Repos par défaut à régler en haut dans les réglages de la séance');
  });
});

describe('glisser vers le bas', () => {
  const drag = (target: Element, dy: number, dx = 0) => {
    const at = (x: number, y: number) => ({ touches: [{ clientX: x, clientY: y }] });
    fireEvent.touchStart(target, at(100, 100));
    for (let i = 1; i <= 5; i++) fireEvent.touchMove(target, at(100 + (dx * i) / 5, 100 + (dy * i) / 5));
    fireEvent.touchEnd(target, { touches: [] });
    act(() => { vi.advanceTimersByTime(400); });
  };
  const lowered = () => screen.queryByRole('button', { name: 'Remonter « Série en cours »' });

  it('baisse « Série en cours »', () => {
    vi.useFakeTimers();
    start();
    drag(dock().getByText('Série 1 sur 3'), 120);
    expect(lowered()).toBeInTheDocument();
  });

  it('pas pour un petit geste, ni de côté, ni sur le curseur du RPE', () => {
    vi.useFakeTimers();
    start([{ id: 's', name: 'Squat', sets: 2, reps: 5 }], { forceExercises: ['Squat'] });
    drag(dock().getByText('Série 1 sur 2'), 15);
    drag(dock().getByText('Série 1 sur 2'), 30, 200);
    tap('Valider la série 1');
    drag(dock().getByRole('slider'), 120);
    expect(lowered()).not.toBeInTheDocument();
  });
});
