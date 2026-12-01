import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import FeelingPicker from './FeelingPicker';
import SessionSummary from './SessionSummary';
import SessionDetailView from './SessionDetailView';
import CalendarTab from './CalendarTab';
import ExerciseHistory from './ExerciseHistory';
import WorkoutTab from './WorkoutTab';
import { FeelingRecord } from '@/lib/feeling';
import { AppData, CardioSession, DEFAULT_APP_DATA, SessionLog } from '@/lib/types';

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const today = new Date().toISOString().split('T')[0];
const base: SessionLog = {
  id: 's1', date: today, workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: Date.now(), duration: 60,
  sets: [{ exerciseId: 'a', exerciseName: 'Curl pupitre', setNumber: 1, reps: 10, weight: 10, completed: true }],
};

const Picker = ({ spy }: { spy: (v: FeelingRecord) => void }) => {
  const [value, setValue] = useState<FeelingRecord>({});
  return <FeelingPicker value={value} onChange={v => { setValue(v); spy(v); }} />;
};

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => vi.unstubAllGlobals());

describe('saisie de la forme', () => {
  it('propose cinq visages sans rien présélectionner, et un second toucher efface', () => {
    const spy = vi.fn();
    render(<Picker spy={spy} />);
    const faces = ['À plat', 'En dessous', 'Normal', 'En forme', 'Au top'];
    faces.forEach(name => expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false'));
    expect(screen.queryByText(/Pourquoi/)).not.toBeInTheDocument();
    click('En forme');
    expect(spy).toHaveBeenLastCalledWith({ feeling: 4, feelingReasons: undefined });
    click('En forme');
    expect(spy).toHaveBeenLastCalledWith({ feeling: undefined, feelingReasons: undefined });
  });

  it('montre les raisons qui vont avec le niveau, cumulables', () => {
    const spy = vi.fn();
    render(<Picker spy={spy} />);
    click('En dessous');
    click(/^Douleur/);
    click(/^Récupération/);
    expect(spy).toHaveBeenLastCalledWith({ feeling: 2, feelingReasons: ['douleur', 'recuperation'] });
    click('Au top');
    expect(spy).toHaveBeenLastCalledWith({ feeling: 5, feelingReasons: ['recuperation'] });
    expect(screen.queryByRole('button', { name: /^Douleur/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Moral/ })).toHaveTextContent('motivation');
  });

  it('garde les raisons repliées sur « Normal »', () => {
    render(<Picker spy={vi.fn()} />);
    click('Normal');
    expect(screen.queryByRole('button', { name: /^Douleur/ })).not.toBeInTheDocument();
    click(/ajouter une raison/i);
    expect(screen.getByRole('button', { name: /^Douleur/ })).toBeInTheDocument();
  });
});

describe('enregistrement et relecture', () => {
  it('récap : n’invente aucune note quand rien n’est touché', () => {
    const onSave = vi.fn();
    render(<SessionSummary session={base} onSave={onSave} onBack={vi.fn()} />);
    click(/enregistrer la séance/i);
    expect(onSave.mock.calls[0][0].feeling).toBeUndefined();
    expect(onSave.mock.calls[0][0].difficulty).toBeUndefined();
  });

  it('récap : enregistre la forme et sa raison', () => {
    const onSave = vi.fn();
    render(<SessionSummary session={base} onSave={onSave} onBack={vi.fn()} />);
    click('À plat');
    click(/^Contretemps/);
    click(/enregistrer la séance/i);
    expect(onSave.mock.calls[0][0]).toMatchObject({ feeling: 1, feelingReasons: ['contretemps'] });
  });

  it('séance passée : une ancienne note reste affichée et conservée', () => {
    const onUpdate = vi.fn();
    render(<SessionDetailView session={{ ...base, difficulty: 7 }} data={{ ...DEFAULT_APP_DATA }} onClose={vi.fn()} onUpdate={onUpdate} />);
    expect(screen.getByText('Difficulté 7/10')).toBeInTheDocument();
    click(/modifier/i);
    expect(screen.getByText(/ancienne note conservée/i)).toBeInTheDocument();
    click(/enregistrer/i);
    expect(onUpdate.mock.calls[0][0].difficulty).toBe(7);
    expect(onUpdate.mock.calls[0][0].feeling).toBeUndefined();
  });

  it('calendrier : la raison s’affiche à côté de la séance faible et du cardio', () => {
    const cardio: CardioSession = { id: 'c1', date: today, activityType: 'Vélo', durationMinutes: 30, feeling: 4 };
    const data = { ...DEFAULT_APP_DATA, sessions: [{ ...base, feeling: 2, feelingReasons: ['douleur'] }], cardioSessions: [cardio] } as AppData;
    render(<CalendarTab data={data} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    click(/aujourd'hui/i);
    expect(screen.getByText('En dessous · Douleur')).toHaveClass('text-warning');
    expect(screen.getByText('En forme')).not.toHaveClass('text-warning');
  });

  it('historique d’un exercice : la forme est rappelée à côté de la date', () => {
    const data = { ...DEFAULT_APP_DATA, sessions: [{ ...base, feeling: 1, feelingReasons: ['recuperation'] }] } as AppData;
    render(<ExerciseHistory data={data} exerciseName="Curl pupitre" onClose={vi.fn()} onUpdateData={vi.fn()} />);
    expect(screen.getByText('À plat · Récupération')).toBeInTheDocument();
  });
});

describe('écran Séance', () => {
  const show = (data: Partial<AppData>) => {
    const full = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Bras', color: '189 94% 55%', exercises: [{ id: 'a', name: 'Curl pupitre', sets: 1, reps: 10 }] }], ...data } as AppData;
    const onUpdateData = vi.fn();
    render(<WorkoutTab data={full} onSaveSession={vi.fn()} onUpdateData={onUpdateData} selectedDate={today} />);
    return onUpdateData;
  };
  const pain = (id: string): SessionLog => ({ ...base, id, feeling: 2, feelingReasons: ['douleur'] });

  it('cardio : enregistre la forme au lieu de l’ancienne note', () => {
    const onUpdateData = show({});
    click(/activité cardio/i);
    fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '30' } });
    click('Au top');
    click(/voir le récap/i);
    expect(screen.getByText('Au top')).toBeInTheDocument();
    click(/valider/i);
    const saved = onUpdateData.mock.calls[0][0].cardioSessions[0];
    expect(saved.feeling).toBe(5);
    expect(saved.difficulty).toBeUndefined();
  });

  it('prévient au lancement après 3 douleurs en 2 semaines', () => {
    show({ sessions: [pain('1'), pain('2'), pain('3')] });
    click(/démarrer la séance/i);
    const dialog = screen.getByRole('dialog', { name: 'Douleur notée 3 fois' });
    expect(within(dialog).getByText(/professionnel de santé/)).toBeInTheDocument();
    click('Compris');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ne dit rien avec deux douleurs seulement', () => {
    show({ sessions: [pain('1'), pain('2')] });
    click(/démarrer la séance/i);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Training Max après un échec expliqué', () => {
  const squat = { id: 'a', name: 'Squat', sets: 3, reps: 5, method: { type: '531' as const, trainingMax: 80, currentWeek: 3, currentCycle: 5 } };
  const failThenSave = () => {
    const onUpdateData = vi.fn();
    const data = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Force', color: '0 0% 0%', exercises: [squat] }] } as AppData;
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdateData} />);
    click(/démarrer la séance/i);
    click(/^Série 2 échouée/);
    click(/terminer la séance/i);
    click('En dessous');
    click(/^Récupération/);
    click(/enregistrer la séance/i);
    return onUpdateData;
  };
  const savedMax = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.map(c => c[0].workoutTypes).filter(Boolean).pop()[0].exercises[0].method.trainingMax;

  it('met en avant « Garder » et donne la raison notée', () => {
    const spy = failThenSave();
    const dialog = screen.getByRole('dialog', { name: 'Training Max conservé' });
    expect(dialog).toHaveTextContent('Tu as raté une série de Squat, et noté Récupération');
    const keep = screen.getByRole('button', { name: 'Garder 80 kg' });
    expect(keep).toHaveClass('btn-neon');
    const before = spy.mock.calls.length;
    fireEvent.click(keep);
    expect(spy.mock.calls.length).toBe(before);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('laisse quand même la possibilité de baisser', () => {
    const spy = failThenSave();
    click('Baisser quand même');
    expect(savedMax(spy)).toBeLessThan(80);
  });
});
