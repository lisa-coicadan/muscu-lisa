// La même séance (4 squats, un EMOM de 10 minutes, un Cluster de 4 séries) affiche le même
// nombre de séries sur chaque écran. L'image et le fil Amis : voir lib/seriesCount.test.ts.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SessionSummary from './SessionSummary';
import CalendarTab from './CalendarTab';
import SessionDetailView from './SessionDetailView';
import ExerciseHistory from './ExerciseHistory';
import { AppData, DEFAULT_APP_DATA, SessionLog, SetLog, WorkoutType } from '@/lib/types';

vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

const mini = [1, 2, 3].map(() => ({ reps: 2, percentage: 0.8 }));
const types: WorkoutType[] = [{ id: 'wt', name: 'Full body', color: '262 83% 66%', exercises: [
  { id: 'a', name: 'Squat', sets: 4, reps: 5 },
  { id: 'b', name: 'Développé couché', sets: 10, reps: 3, method: { type: 'emom', trainingMax: 50 } },
  { id: 'c', name: 'Rowing barre', sets: 4, reps: 6, method: { type: 'cluster', trainingMax: 60, miniSeries: mini } },
] }];
const rows = (id: string, name: string, n: number): SetLog[] =>
  Array.from({ length: n }, (_, i) => ({ exerciseId: id, exerciseName: name, setNumber: i + 1, reps: 3, weight: 40, completed: true }));
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const session: SessionLog = {
  id: 's', date: today, workoutTypeId: 'wt', workoutTypeName: 'Full body', startTime: Date.now(), duration: 55,
  sets: [...rows('a', 'Squat', 4), ...rows('b', 'Développé couché', 10), ...rows('c', 'Rowing barre', 12)],
};
const data: AppData = { ...DEFAULT_APP_DATA, workoutTypes: types, sessions: [session] };

describe('le même nombre de séries partout', () => {
  it('écran de fin : le total et chaque exercice', () => {
    render(<SessionSummary session={session} workoutTypes={types} onSave={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByText(/kg soulevés/)).toHaveTextContent('· 9 séries ·');
    expect(screen.getByRole('button', { name: /^Squat/ })).toHaveTextContent('4 séries');
    expect(screen.getByRole('button', { name: /^Développé couché/ })).toHaveTextContent(/· 1 série(?!s)/);
    expect(screen.getByRole('button', { name: /^Rowing barre/ })).toHaveTextContent('· 4 séries');
  });

  it.each([['Développé couché', '1 série'], ['Rowing barre', '4 séries'], ['Squat', '4 séries']])('fiche de %s', (name, label) => {
    render(<ExerciseHistory exerciseName={name} data={data} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Historique' }));
    expect(screen.getByRole('list', { name: 'Séances' })).toHaveTextContent(new RegExp(`${label} ·`));
  });
  it('séance enregistrée : le chiffre « Séries »', () => {
    render(<SessionDetailView session={session} data={data} onClose={vi.fn()} onUpdate={vi.fn()} />);
    expect(screen.getByText('Séries').parentElement).toHaveTextContent('Séries9');
  });
  it('fiche : deux séances le même jour s’additionnent', () => {
    render(<ExerciseHistory exerciseName="Rowing barre" data={{ ...data, sessions: [session, { ...session, id: 's2' }] }} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Historique' }));
    expect(screen.getByRole('list', { name: 'Séances' })).toHaveTextContent(/8 séries ·/);
  });
  it('fiche en mode Simple : même compte', () => {
    render(<ExerciseHistory exerciseName="Développé couché" data={{ ...data, experienceMode: 'simple' }} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Historique' }));
    expect(screen.getByRole('list', { name: 'Séances' })).toHaveTextContent(/1 série ·/);
  });

  it('Calendrier : la liste du jour', () => {
    const props = { data, onUpdateData: vi.fn(), onUpdateSession: vi.fn(), onDeleteSession: vi.fn(), onSelectDate: vi.fn() } as unknown as Parameters<typeof CalendarTab>[0];
    render(<CalendarTab {...props} data={{ ...data, sessions: [session, { ...session, id: 's2', workoutTypeName: 'Bis' }] }} />);
    fireEvent.click(screen.getByRole('button', { name: /aujourd'hui/ }));
    expect(screen.getAllByText(/9\/9 séries/)).toHaveLength(2);
  });
});
