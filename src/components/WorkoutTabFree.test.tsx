import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { openCard } from '@/test/session';
import WorkoutTab from './WorkoutTab';
import SessionSummary from './SessionSummary';
import { AppData, DEFAULT_APP_DATA, SessionLog, SetLog } from '@/lib/types';

const set = (exerciseName: string, weight: number, more: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: exerciseName, exerciseName, setNumber: 1, reps: 10, weight, completed: true, ...more });
const push: SessionLog = {
  id: 's1', date: '2026-12-17', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1,
  sets: [set('Développé couché', 24, { equipment: 'halteres' }), set('Développé couché', 22, { equipment: 'halteres', reps: 9, setNumber: 2 }), set('Gainage', 0, { reps: 45, timed: true })],
};
const program = [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'dc', name: 'Développé couché', sets: 2, reps: 10 }] }];

const setup = (more: Partial<AppData> = {}, selectedDate: string | null = null) => {
  const onSaveSession = vi.fn();
  const onUpdateData = vi.fn();
  const data: AppData = { ...DEFAULT_APP_DATA, workoutTypes: program, sessions: [push], ...more };
  render(<WorkoutTab data={data} onSaveSession={onSaveSession} onUpdateData={onUpdateData} selectedDate={selectedDate} />);
  return { onSaveSession, onUpdateData };
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const field = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;
const type = (text: string) => fireEvent.change(screen.getByPlaceholderText('Nom de l’exercice'), { target: { value: text } });
const reps = (n: number, value: string) => {
  const input = field(new RegExp(`^Répétitions Série ${n},`));
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
const start = () => click(/Séance libre/);
const finish = () => screen.getByRole('button', { name: /Terminer la séance/ }) as HTMLButtonElement;
const pickBench = () => { type('dev cou'); click(/Développé couché Haltères/); };

describe('Séance libre dans l’onglet Séance', () => {
  it('le cardio est placé avant la séance libre', () => {
    setup();
    const cardio = screen.getByRole('button', { name: /Activité cardio/ });
    expect(cardio.compareDocumentPosition(screen.getByRole('button', { name: /Séance libre/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('démarre même sans programme', () => {
    setup({ workoutTypes: [], sessions: [] });
    start();
    expect(screen.getByText('Premier exercice')).toBeInTheDocument();
    expect(finish()).toBeDisabled();
  });

  it('propose le nom, remplit la charge série par série, laisse les premières reps vides puis les recopie', () => {
    setup();
    start();
    pickBench();
    expect(screen.getByText('Dernière fois : 17 déc., Push')).toBeInTheDocument();
    expect([field(/^Poids Série 1/).value, field(/^Répétitions Série 1/).value, field(/^Répétitions Série 1/).placeholder]).toEqual(['24', '', '10']);
    reps(1, '11');
    click(/Ajouter une série/);
    expect([field(/^Poids Série 2/).value, field(/^Répétitions Série 2/).value]).toEqual(['22', '11']);
  });

  it('des reps écrites descendent sur les séries suivantes, sauf validées ou écrites à la main', () => {
    setup();
    start();
    pickBench();
    for (let i = 0; i < 3; i++) click(/Ajouter une série/);
    const all = () => [1, 2, 3, 4].map(n => field(new RegExp(`^Répétitions Série ${n},`)).value);
    expect(all()).toEqual(['', '', '', '']);
    reps(1, '10');
    expect(all()).toEqual(['10', '10', '10', '10']);
    click('Valider Série 1');
    reps(3, '6');
    reps(2, '12');
    expect(all()).toEqual(['10', '12', '6', '6']);
  });

  it('refuse une série sans reps, puis enregistre seulement les séries validées, sans toucher au programme', () => {
    const { onSaveSession, onUpdateData } = setup();
    start();
    pickBench();
    click('Valider Série 1');
    expect(screen.getByRole('alert')).toHaveTextContent('Écris d’abord tes reps');
    expect(finish()).toBeDisabled();
    reps(1, '11');
    click('Valider Série 1');
    click(/Ajouter une série/);
    fireEvent.click(finish());
    click(/Enregistrer/);
    const saved = onSaveSession.mock.calls[0][0] as SessionLog;
    expect(saved).toMatchObject({ workoutTypeId: 'libre', workoutTypeName: 'Séance libre' });
    expect(saved.isDeload).toBeUndefined();
    expect(saved.plan).toBeUndefined();
    expect(saved.sets).toHaveLength(1);
    expect(saved.sets[0]).toMatchObject({ exerciseName: 'Développé couché', equipment: 'halteres', weight: 24, reps: 11, methodUsed: 'none' });
    expect(onUpdateData.mock.calls.some(([p]) => 'workoutTypes' in p)).toBe(false);
  });

  it('bloque la fin tant qu’un exercice n’a pas de nom', () => {
    setup();
    start();
    pickBench();
    reps(1, '10');
    click('Valider Série 1');
    expect(finish()).toBeEnabled();
    click(/Ajouter un exercice/);
    expect(finish()).toBeDisabled();
    click('Supprimer cet exercice');
    expect(finish()).toBeEnabled();
  });

  it('reconnaît un exercice au temps, et demande pour un exercice inconnu', () => {
    setup();
    start();
    type('gainage');
    click(/^Gainage/);
    expect(field(/^Répétitions Série 1/).placeholder).toBe('45');
    expect(screen.getByText('sec')).toBeInTheDocument();
    click(/Ajouter un exercice/);
    type('Zumba');
    click(/Garder « Zumba »/);
    click('Secondes');
    expect(screen.getAllByText('sec')).toHaveLength(2);
  });

  it('n’a ni conseil, ni méthode, ni test 1RM, ni note, ni aperçu', () => {
    setup();
    start();
    pickBench();
    click('Options de Développé couché');
    expect(screen.queryByText(/Méthode|1RM|Aperçu|Conseil|Note|Garder pour/)).toBeNull();
    expect(screen.getByLabelText(/^Matériel de Développé couché :/)).toBeInTheDocument();
  });

  it('pendant un deload : charges allégées, journée marquée, mais aucune séance prévue consommée', () => {
    const deload = { active: { startedAt: '2026-12-20', type: 'charge', intensity: 'medium', pendingWorkoutTypeIds: ['wt1'] } } as unknown as AppData['deload'];
    const { onSaveSession, onUpdateData } = setup({ deload });
    start();
    pickBench();
    expect(Number(field(/^Poids Série 1/).value)).toBeLessThan(24);
    expect(field(/^Poids Série 1/)).toHaveClass('text-warning');
    reps(1, '10');
    click('Valider Série 1');
    fireEvent.click(finish());
    click(/Enregistrer/);
    expect(onSaveSession.mock.calls[0][0].isDeload).toBe(true);
    expect(onUpdateData.mock.calls.some(([p]) => p.deload)).toBe(false);
  });

  it('se reprend après une interruption, avec son matériel', () => {
    const draftSession = { workoutTypeId: 'libre', date: '2026-12-21', startTime: Date.now(), selectedWeeks: {}, sets: [set('Développé couché', 24, { exerciseId: 'temp-1', equipment: 'halteres', completed: false })] } as unknown as AppData['draftSession'];
    const { onUpdateData } = setup({ draftSession });
    expect(screen.getByText('Séance libre en cours')).toBeInTheDocument();
    click('Reprendre');
    expect(onUpdateData.mock.calls.some(([p]) => 'draftSession' in p && !p.draftSession)).toBe(false);
    expect(screen.getByLabelText('Matériel : Haltères, modifier')).toBeInTheDocument();
  });

  it('en superset, une série encore vide reste vide et ne se valide pas', () => {
    setup();
    start();
    pickBench();
    click(/Ajouter un exercice/);
    type('Zumba');
    click(/Garder « Zumba »/);
    click('Options de Zumba');
    click('Lier avec Développé couché');
    click(/Ajouter une série/);
    expect(screen.getAllByLabelText(/^Répétitions série/).map(i => (i as HTMLInputElement).value)).toEqual(['', '', '', '']);
    click('Valider la série 1');
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});

describe('Récap d’une séance libre', () => {
  it('compare chaque exercice à sa dernière fois et jamais la séance entière', () => {
    const now: SessionLog = {
      id: 'x', date: '2026-12-21', workoutTypeId: 'libre', workoutTypeName: 'Séance libre', startTime: 5,
      sets: [set('Développé couché', 24, { equipment: 'halteres', reps: 11 }), set('Zumba', 5), set('Gainage', 0, { reps: 45, timed: true })],
    };
    render(<SessionSummary session={now} previousSessions={[push, { ...now, id: 'y', date: '2026-12-19', sets: [set('Squat', 80)] }]} onSave={vi.fn()} onBack={vi.fn()} />);
    const row = (name: RegExp) => within(screen.getByRole('button', { name }));
    expect(row(/^Développé couché/).getByText('+1 rep vs 17 déc. (Push)')).toBeInTheDocument();
    expect(row(/^Zumba/).getByText('Première fois')).toBeInTheDocument();
    expect(row(/^Gainage/).getByText('Dernière fois : 17 déc. (Push)')).toBeInTheDocument();
    expect(screen.queryByText(/vs dernière|vs moyenne/)).toBeNull();
  });
});

describe('Séance libre : les deux textes de fin', () => {
  it('légende pour les amis et note pour soi, enregistrées à part', () => {
    const { onSaveSession } = setup();
    start();
    pickBench();
    reps(1, '11');
    click('Valider Série 1');
    fireEvent.click(finish());
    fireEvent.change(screen.getByLabelText('Légende pour les amis'), { target: { value: 'Avec Sam' } });
    fireEvent.change(screen.getByLabelText('Ma note · pour moi seulement'), { target: { value: 'épaule raide' } });
    click(/Enregistrer la séance/);
    expect(onSaveSession.mock.calls[0][0]).toMatchObject({ workoutTypeId: 'libre', friendCaption: 'Avec Sam', notes: 'épaule raide' });
  });
});

describe('Séance libre : corrections après relecture', () => {
  const draftOf = (workoutTypeId: string, more = {}) => ({ workoutTypeId, startTime: Date.now(), selectedWeeks: {}, sets: [set('Développé couché', 24, { exerciseId: 'temp-1', equipment: 'halteres', completed: true })], ...more }) as unknown as AppData['draftSession'];

  it('un exercice encore sans nom ne se propose pas pour un superset', () => {
    setup();
    start();
    pickBench();
    click(/Ajouter un exercice/);
    openCard('Développé couché');
    click('Options de Développé couché');
    expect(screen.queryByRole('button', { name: /Lier avec Nouvel exercice/ })).toBeNull();
  });

  it('un nom tapé sans accents reprend l’exercice connu, sans proposer de le garder tel quel', () => {
    setup();
    start();
    type('developpe couche');
    expect(screen.queryByRole('button', { name: /Garder/ })).toBeNull();
    fireEvent.keyDown(screen.getByPlaceholderText('Nom de l’exercice'), { key: 'Enter' });
    expect(screen.getByText('Développé couché')).toBeInTheDocument();
    expect(screen.queryByText('developpe couche')).toBeNull();
    expect(field(/^Poids Série 1/).value).toBe('24');
  });

  it('pour un jour passé, rien de ce qui a été fait après ce jour', () => {
    setup({}, '2026-12-10');
    start();
    type('dev cou');
    expect(screen.queryByRole('button', { name: /Développé couché Haltères/ })).toBeNull();
    click(/Garder/);
    expect(screen.queryByText(/Dernière fois/)).toBeNull();
    expect(field(/^Poids Série 1/).value).toBe('');
  });

  it('demander avant de supprimer une séance en cours ; Annuler ne touche à rien', () => {
    const { onUpdateData } = setup({ draftSession: draftOf('wt1') });
    start();
    expect(screen.getByRole('dialog', { name: 'Supprimer la séance en cours ?' })).toHaveTextContent('« Push » est en cours');
    click('Annuler');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Push en cours')).toBeInTheDocument();
    start();
    click('Oui, supprimer et démarrer');
    expect(screen.getByText('Premier exercice')).toBeInTheDocument();
    pickBench();
    expect(onUpdateData.mock.calls.some(([p]) => p.draftSession?.workoutTypeId === 'libre')).toBe(true);
  });

  it('la même question avant une séance du programme, qui peut aussi reprendre la séance en cours', () => {
    setup({ draftSession: draftOf('libre') });
    click(/Démarrer la séance/);
    click('Reprendre la séance en cours');
    expect(screen.getByText('Hors programme')).toBeInTheDocument();
    expect(field(/^Poids Série 1/).value).toBe('24');
  });

  it('une séance d’un jour passé, reprise, reste à ce jour', () => {
    const { onSaveSession } = setup({ draftSession: draftOf('libre', { selectedDate: '2026-12-10' }) });
    click('Reprendre');
    fireEvent.click(finish());
    click(/Enregistrer/);
    expect(onSaveSession.mock.calls[0][0].date).toBe('2026-12-10');
  });

  it('en deload, une charge venant déjà d’un deload n’est pas allégée une deuxième fois', () => {
    const deload = { active: { startedAt: '2026-12-20', type: 'charge', intensity: 'medium', pendingWorkoutTypeIds: ['wt1'] } } as unknown as AppData['deload'];
    const curl: SessionLog = { id: 'd', date: '2026-12-20', workoutTypeId: 'libre', workoutTypeName: 'Séance libre', startTime: 2, isDeload: true, sets: [set('Curl', 18)] };
    setup({ deload, sessions: [push, curl] });
    start();
    type('Curl');
    click(/^Curl/);
    expect(field(/^Poids Série 1/).value).toBe('18');
  });
});
