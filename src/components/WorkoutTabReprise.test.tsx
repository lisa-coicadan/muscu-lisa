import { useCallback, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { openTestDay } from '@/test/session';
import WorkoutTab from './WorkoutTab';
import { todayIso } from '@/lib/today';
import { AppData, DEFAULT_APP_DATA, SessionLog, SetLog } from '@/lib/types';

const serie = (more: Partial<SetLog> = {}): SetLog => ({ exerciseId: 'sq', exerciseName: 'Squat', setNumber: 1, reps: 1, weight: 100, completed: true, ...more });
const programme = [{ id: 'wt1', name: 'Jambes', color: '189 94% 55%', exercises: [{ id: 'sq', name: 'Squat', sets: 1, reps: 1 }] }];
const saved: SessionLog[] = [];
let current: AppData;

const App = ({ initial }: { initial: Partial<AppData> }) => {
  const [data, setData] = useState<AppData>({ ...DEFAULT_APP_DATA, setupComplete: true, workoutTypes: programme, ...initial });
  current = data;
  const update = useCallback((p: Partial<AppData>) => setData(d => ({ ...d, ...p })), []);
  return <WorkoutTab data={data} onUpdateData={update} onSaveSession={s => { saved.push(s); setData(d => ({ ...d, sessions: [...d.sessions, s] })); }} />;
};
const click = (name: string | RegExp) => fireEvent.click(screen.getAllByRole('button', { name })[0]);
const enregistrer = () => { click(/Terminer la séance/); click(/^Enregistrer/); };

beforeEach(() => { saved.length = 0; vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('séance reprise', () => {
  it('son jour ne reste pas après l’enregistrement', () => {
    render(<App initial={{ draftSession: { workoutTypeId: 'wt1', startTime: Date.now(), sets: [serie()], selectedDate: '2026-12-01' } }} />);
    click(/Reprendre/);
    enregistrer();
    expect(saved[0].date).toBe('2026-12-01');
    expect(screen.queryByText(/Séance pour le/)).not.toBeInTheDocument();
  });

  it('un Cluster repassé en Normal pour cette séance le reste, avec son matériel', () => {
    const cluster = [{ ...programme[0], exercises: [{ ...programme[0].exercises[0], method: { type: 'cluster' as const, trainingMax: 100 } }] }];
    render(<App initial={{ workoutTypes: cluster, draftSession: { workoutTypeId: 'wt1', startTime: Date.now(), sets: [serie({ equipment: 'smith' as never })], methodOverrides: { sq: 'none' }, tagOverrides: { sq: { equipment: 'smith' as never } } } }} />);
    click(/Reprendre/);
    expect(current.draftSession).toMatchObject({ methodOverrides: { sq: 'none' }, tagOverrides: { sq: { equipment: 'smith' } } });
    enregistrer();
    expect(saved[0].sets).toHaveLength(1);
    expect(saved[0].sets[0].methodUsed ?? 'none').toBe('none');
  });
});

describe('vrai 1RM', () => {
  const draft = { workoutTypeId: 'wt1', startTime: Date.now(), sets: [serie({ trueMax: true, weight: 105 })] };
  it('confirmé puis test lancé et annulé : une seule fois dans l’historique', () => {
    render(<App initial={{ forceExercises: ['Squat'], workoutTypes: [{ ...programme[0], exercises: [{ ...programme[0].exercises[0], equipment: 'barre' as const }] }], draftSession: { ...draft, sets: [serie({ weight: 105, completed: false, equipment: 'barre' })] } }} />);
    click(/Reprendre/);
    click(/Valider cette série comme vrai 1RM/);
    fireEvent.click(screen.getByRole('checkbox', { name: /RPE 9-10/ }));
    click('Confirmer');
    expect(current.draftSession?.sets[0]).toMatchObject({ trueMax: true, completed: true });
    openTestDay();
    click('🎯 Lancer le test');
    click(/Annuler le test/);
    enregistrer();
    expect(current.trueOneRepMaxes).toMatchObject([{ exerciseName: 'Squat', weight: 105 }]);
    expect(current.trueOneRepMaxes).toHaveLength(1);
  });
  it('ne se perd pas si un autre test remplace ses séries', () => {
    render(<App initial={{ draftSession: { ...draft, trueMaxes: [{ exerciseName: 'Squat', weight: 100 }], sets: [serie({ weight: 90 })] } }} />);
    click(/Reprendre/);
    expect(current.draftSession?.trueMaxes).toHaveLength(1);
    enregistrer();
    expect(current.trueOneRepMaxes).toMatchObject([{ exerciseName: 'Squat', weight: 100 }]);
  });
  it('entre dans l’historique à l’enregistrement, avec la charge finale', () => {
    render(<App initial={{ draftSession: draft }} />);
    click(/Reprendre/);
    expect(current.trueOneRepMaxes).toEqual([]);
    enregistrer();
    expect(current.trueOneRepMaxes).toMatchObject([{ exerciseName: 'Squat', weight: 105, date: todayIso() }]);
    expect(saved[0].sets[0]).not.toHaveProperty('trueMax');
  });
});

describe('récap d’une séance allégée', () => {
  it('le message deload s’affiche dès la fin de la séance, sans baisse', () => {
    const avant: SessionLog = { id: 's0', date: '2026-12-01', workoutTypeId: 'wt1', workoutTypeName: 'Jambes', startTime: 1, sets: [serie({ weight: 200 })] };
    render(<App initial={{ sessions: [avant], deload: { active: { type: 'volume', intensity: 'leger', pendingWorkoutTypeIds: ['wt1'], acceptedAt: todayIso() } } as never, draftSession: { workoutTypeId: 'wt1', startTime: Date.now(), sets: [serie()] } }} />);
    click(/Reprendre/);
    click(/Terminer la séance/);
    expect(screen.getByText(/Séance deload/)).toBeInTheDocument();
  });
});
