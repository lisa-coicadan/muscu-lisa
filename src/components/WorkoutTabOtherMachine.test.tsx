import { beforeEach, describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import ExerciseHistory from './ExerciseHistory';
import SessionDetailView from './SessionDetailView';
import SessionSummary from './SessionSummary';
import { AppData, DEFAULT_APP_DATA, ExerciseEquipment, SessionLog } from '@/lib/types';

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));

const past = (date: string, weight: number, otherMachine?: boolean, equipment: ExerciseEquipment = 'machine'): SessionLog => ({
  id: date, date, workoutTypeId: 'w', workoutTypeName: 'Jambes', startTime: 0,
  sets: [1, 2].map(n => ({ exerciseId: 'a', exerciseName: 'Leg press', setNumber: n, reps: 10, weight, completed: true, equipment, otherMachine })),
});
const setup = (sessions: SessionLog[], more: Partial<AppData> = {}, equipment: ExerciseEquipment = 'machine') => {
  const data: AppData = {
    ...DEFAULT_APP_DATA, sessions, ...more,
    workoutTypes: [{ id: 'w', name: 'Jambes', color: '189 94% 55%', exercises: [{ id: 'a', name: 'Leg press', sets: 2, reps: 10, equipment }] }],
  };
  const onUpdateData = vi.fn();
  const onSaveSession = vi.fn();
  render(<WorkoutTab data={data} onSaveSession={onSaveSession} onUpdateData={onUpdateData} />);
  return { onUpdateData, onSaveSession };
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const weights = () => screen.getAllByLabelText(/^Poids Série/) as HTMLInputElement[];
const lift = (kg: string) => {
  fireEvent.change(weights()[0], { target: { value: kg } });
  fireEvent.blur(weights()[0]);
  click('Valider Série 1');
};
const start = () => click(/démarrer la séance/i);
const prompt = () => screen.queryByRole('group', { name: /^Autre / });
const save = () => {
  click(/Terminer la séance/);
  click(/Enregistrer/);
};
const flags = (spy: ReturnType<typeof vi.fn>) => (spy.mock.calls[0][0] as SessionLog).sets.map(s => s.otherMachine);

describe('autre machine, dans la séance', () => {
  it('rien à choisir avant, rien d’affiché au poids habituel', () => {
    setup([past('2026-12-01', 40)]);
    start();
    lift('42.5');
    expect(prompt()).toBeNull();
  });

  it('55 au lieu de 40 : la ligne apparaît ; sans réponse, la séance est quand même mise à part', () => {
    const { onSaveSession } = setup([past('2026-12-01', 40)]);
    start();
    lift('55');
    expect(prompt()).toHaveTextContent('55 kg au lieu de 40 : compté à part.');
    expect(screen.getByRole('button', { name: 'Matériel : Autre machine, modifier' })).toBeInTheDocument();
    expect(screen.queryByText(/Max:/)).toBeNull();
    save();
    expect(flags(onSaveSession)).toEqual([true, true]);
  });

  it('« OK, autre machine » ferme la ligne et garde la séance à part', () => {
    const { onSaveSession } = setup([past('2026-12-01', 40)]);
    start();
    lift('55');
    click('OK, autre machine');
    expect(prompt()).toBeNull();
    save();
    expect(flags(onSaveSession)).toEqual([true, true]);
  });

  it('« Même machine » : tout compte comme avant', () => {
    const { onSaveSession } = setup([past('2026-12-01', 40)]);
    start();
    lift('55');
    click('Même machine');
    expect(prompt()).toBeNull();
    expect(screen.getByRole('button', { name: 'Matériel : Machine, modifier' })).toBeInTheDocument();
    save();
    expect(flags(onSaveSession)).toEqual([undefined, undefined]);
  });

  it('parle de poulie pour une poulie, et jamais pour des haltères', () => {
    setup([past('2026-12-01', 40, undefined, 'poulie')], {}, 'poulie');
    start();
    lift('55');
    expect(screen.getByRole('button', { name: 'OK, autre poulie' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Même poulie' })).toBeInTheDocument();
  });

  it('rien pour des haltères', () => {
    setup([past('2026-12-01', 40, undefined, 'halteres')], {}, 'halteres');
    start();
    lift('55');
    expect(prompt()).toBeNull();
  });

  it('rien pendant une semaine de deload', () => {
    setup([past('2026-12-01', 40)], { deload: { active: { type: 'charges', intensity: 'medium', pendingWorkoutTypeIds: ['w'], acceptedAt: '2026-12-02' } } });
    start();
    lift('20');
    expect(prompt()).toBeNull();
  });

  it('la réponse survit à une fermeture de l’app', () => {
    const { onUpdateData } = setup([past('2026-12-01', 40)]);
    start();
    lift('55');
    click('Même machine');
    const drafts = onUpdateData.mock.calls.map(c => c[0].draftSession).filter(Boolean);
    expect(drafts[drafts.length - 1].machineChoices).toEqual({ a: false });
  });

  it('la 3e fois de suite, propose d’en faire la machine habituelle', () => {
    const { onUpdateData, onSaveSession } = setup([past('2026-12-01', 40), past('2026-12-08', 55, true), past('2026-12-15', 55, true)]);
    start();
    expect(weights()[0].value).toBe('40');
    lift('55');
    expect(prompt()).toHaveTextContent('C’est ta nouvelle machine habituelle ?');
    click('Oui, c’est la nouvelle');
    const sessions = onUpdateData.mock.calls.map(c => c[0].sessions).filter(Boolean).pop() as SessionLog[];
    expect(sessions.map(s => !!s.sets[0].otherMachine)).toEqual([true, false, false]);
    save();
    expect(flags(onSaveSession)).toEqual([undefined, undefined]);
  });
});

describe('cas rares trouvés à la relecture', () => {
  it('en superset, la ligne rappelle aussi la dernière fois à ce poids', () => {
    const data: AppData = {
      ...DEFAULT_APP_DATA, sessions: [past('2026-12-01', 55, true), past('2026-12-08', 40)],
      workoutTypes: [{ id: 'w', name: 'Jambes', color: '189 94% 55%', exercises: [
        { id: 'a', name: 'Leg press', sets: 2, reps: 10, equipment: 'machine', supersetGroupId: 'g' },
        { id: 'b', name: 'Leg curl', sets: 2, reps: 10, equipment: 'machine', supersetGroupId: 'g' },
      ] }],
    };
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    start();
    const weight = screen.getAllByLabelText(/^Poids.*Leg press/)[0];
    fireEvent.change(weight, { target: { value: '55' } });
    fireEvent.blur(weight);
    fireEvent.click(screen.getAllByRole('button', { name: /^Valider la série 1/ })[0]);
    expect(prompt()).toHaveTextContent('Leg press : 55 kg au lieu de 40 : compté à part. Dernière fois : 55 kg × 10.');
  });

  it('« Annuler » après « Oui, c’est la nouvelle » remet tout comme avant', () => {
    const { onUpdateData } = setup([past('2026-12-01', 40), past('2026-12-08', 55, true), past('2026-12-15', 55, true)]);
    start();
    lift('55');
    click('Oui, c’est la nouvelle');
    expect(screen.getByText('Machine habituelle changée')).toBeInTheDocument();
    click('Annuler');
    const sessions = onUpdateData.mock.calls.map(c => c[0].sessions).filter(Boolean).pop() as SessionLog[];
    expect(sessions.map(s => !!s.sets[0].otherMachine)).toEqual([false, true, true]);
    expect(prompt()).toHaveTextContent('C’est ta nouvelle machine habituelle ?');
  });

  const chip = () => fireEvent.click(screen.getByRole('button', { name: /^Matériel : / }));

  it('coché avant la première série : la dernière fois sur l’autre machine s’affiche', () => {
    setup([past('2026-12-01', 55, true), past('2026-12-08', 40)]);
    start();
    chip();
    fireEvent.click(screen.getByRole('checkbox', { name: /Autre machine que d’habitude/ }));
    expect(screen.getByText('55kg × 10')).toBeInTheDocument();
  });

  it('passer aux haltères en cours d’exercice ne met pas leurs séries à part', () => {
    const { onSaveSession } = setup([past('2026-12-01', 40)]);
    start();
    lift('55');
    chip();
    fireEvent.click(screen.getByRole('button', { name: 'Haltères' }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Matériel : Haltères, modifier' })).toBeInTheDocument();
    save();
    expect(flags(onSaveSession)).toEqual([true, undefined]);
  });

  it('un jour passé rempli après coup ne propose pas de changer de machine habituelle', () => {
    const data: AppData = {
      ...DEFAULT_APP_DATA, sessions: [past('2026-11-01', 40), past('2026-11-03', 55, true), past('2026-11-06', 55, true), past('2026-12-15', 40)],
      workoutTypes: [{ id: 'w', name: 'Jambes', color: '189 94% 55%', exercises: [{ id: 'a', name: 'Leg press', sets: 2, reps: 10, equipment: 'machine' }] }],
    };
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} selectedDate="2026-11-10" />);
    fireEvent.click(screen.getAllByRole('button', { expanded: false })[0]); // date passée : tout est replié
    start();
    lift('55');
    expect(prompt()).toHaveTextContent('compté à part');
  });

  it('séance libre : changer d’exercice oublie la réponse', () => {
    const squat: SessionLog = { ...past('2026-12-02', 80), sets: past('2026-12-02', 80).sets.map(s => ({ ...s, exerciseId: 'b', exerciseName: 'Squat', equipment: 'barre' as const })) };
    const { onUpdateData } = setup([past('2026-12-01', 40), squat]);
    click(/Séance libre/);
    const pick = (text: string, name: RegExp) => {
      fireEvent.change(screen.getByPlaceholderText('Nom de l’exercice'), { target: { value: text } });
      click(name);
    };
    pick('leg pr', /^Leg press/);
    chip();
    fireEvent.click(screen.getByRole('checkbox', { name: /Autre machine que d’habitude/ }));
    const last = () => onUpdateData.mock.calls.map(c => c[0].draftSession).filter(Boolean).pop();
    expect(Object.values(last().machineChoices)).toEqual([true]);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    chip();
    fireEvent.click(screen.getByRole('button', { name: 'Barre' }));
    expect(last().machineChoices).toBeUndefined();
  });

  it('une série ajoutée après coup reste sur l’autre machine', () => {
    const session = past('2026-12-08', 55, true);
    const onUpdateSession = vi.fn();
    render(<SessionDetailView session={session} data={{ ...DEFAULT_APP_DATA, sessions: [past('2026-12-01', 40), session] }} onClose={vi.fn()} onUpdate={onUpdateSession} />);
    expect(screen.queryByText(/Similaire à la précédente/)).toBeNull();
    click(/Modifier/);
    click('Ajouter une série');
    click(/Enregistrer/);
    expect((onUpdateSession.mock.calls[0][0] as SessionLog).sets.map(s => s.otherMachine)).toEqual([true, true, true]);
  });

  it('la moyenne du récap ignore les fois sur l’autre machine', () => {
    const all = [past('2026-12-01', 40), past('2026-12-05', 80, true), past('2026-12-08', 80, true)];
    const now = past('2026-12-15', 40);
    render(<SessionSummary session={now} previousSessions={all} onSave={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByText('vs moyenne').previousElementSibling).toHaveTextContent(/^0%$/);
  });
});

describe('autre machine, dans la fiche', () => {
  const data = (sessions: SessionLog[]): AppData => ({ ...DEFAULT_APP_DATA, sessions });
  it('le record ignore l’autre machine, qui garde sa propre courbe', () => {
    render(<ExerciseHistory exerciseName="Leg press" data={data([past('2026-12-01', 40), past('2026-12-08', 55, true)])} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('region', { name: 'Record' })).toHaveTextContent('10 × 40 kg');
    expect(screen.getByRole('button', { name: /^Machine/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^Autre machine/ })).toBeInTheDocument();
  });

  it('une ancienne séance se marque à la main', () => {
    const onUpdateData = vi.fn();
    render(<ExerciseHistory exerciseName="Leg press" data={data([past('2026-12-01', 40), past('2026-12-08', 55)])} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Historique' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Équipement : Machine, modifier' })[0]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Autre machine que d’habitude' }));
    const last = onUpdateData.mock.calls[onUpdateData.mock.calls.length - 1][0].sessions as SessionLog[];
    expect(last.map(s => s.sets.map(x => x.otherMachine))).toEqual([[undefined, undefined], [true, true]]);
  });

  it('corriger le matériel d’une séance à part la fait recompter', () => {
    const onUpdateData = vi.fn();
    render(<ExerciseHistory exerciseName="Leg press" data={data([past('2026-12-08', 55, true)])} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Historique' }));
    fireEvent.click(screen.getByRole('button', { name: 'Équipement : Autre machine, modifier' }));
    fireEvent.click(screen.getByRole('button', { name: 'Haltères' }));
    expect(onUpdateData.mock.calls[0][0].sessions[0].sets[0]).toMatchObject({ equipment: 'halteres', otherMachine: undefined });
  });

  it('ne marque ni les haltères du même jour, ni une seule des deux séances du jour', () => {
    const onUpdateData = vi.fn();
    const mixed = past('2026-12-08', 55);
    mixed.sets[1].equipment = 'halteres';
    const second = { ...past('2026-12-08', 55), id: 'second' };
    render(<ExerciseHistory exerciseName="Leg press" data={data([mixed, second])} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Historique' }));
    fireEvent.click(screen.getByRole('button', { name: /^Équipement : / }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Autre machine que d’habitude' }));
    expect(onUpdateData).toHaveBeenCalledTimes(1);
    expect((onUpdateData.mock.calls[0][0].sessions as SessionLog[]).map(s => s.sets.map(x => x.otherMachine))).toEqual([[true, undefined], [true, true]]);
  });
});
