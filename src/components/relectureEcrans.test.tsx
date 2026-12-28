import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import CalendarTab from './CalendarTab';
import SessionDetailView from './SessionDetailView';
import SessionList from './SessionList';
import ExerciseHistory from './ExerciseHistory';
import { bucketByDayOrWeek } from '@/lib/statsPage';
import { latestBodyWeightLog } from '@/lib/tonnage';
import { todayIso } from '@/lib/today';
import { AppData, CardioSession, DEFAULT_APP_DATA, SessionLog, WorkoutType } from '@/lib/types';

const click = (name: string | RegExp) => fireEvent.click(screen.getAllByRole('button', { name })[0]);
beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Calendrier : modifier un cardio', () => {
  const ouvrir = (c: Partial<CardioSession>) => {
    const save = vi.fn();
    render(<CalendarTab data={{ ...DEFAULT_APP_DATA, cardioSessions: [{ id: 'c', date: todayIso(), activityType: 'Course à pied', durationMinutes: 50, distanceKm: 10, ...c }] }} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateCardioSession={save} onUpdateData={vi.fn()} />);
    click(/aujourd'hui/i);
    click('Modifier la séance');
    return save;
  };
  it('la date ne peut pas être vidée', () => {
    const save = ouvrir({});
    fireEvent.change(document.querySelector('input[type=date]')!, { target: { value: '' } });
    click('Enregistrer');
    expect(save.mock.calls[0][0].date).toBe(todayIso());
  });
  it.each([['Course à pied', 'Natation', 10], ['Natation', 'Course à pied', 1.5]] as const)('%s vers %s : la distance reste la même', (de, vers, km) => {
    const save = ouvrir({ activityType: de, distanceKm: km });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: vers } });
    click('Enregistrer');
    expect(save.mock.calls[0][0]).toMatchObject({ activityType: vers, distanceKm: km });
  });
});

it('Stats : une activité sans date ne fait plus planter « Tout »', () => {
  expect(() => bucketByDayOrWeek([{ date: '' }, { date: '2026-12-20' }], () => 1, 'all' as never, '2026-12-22')).not.toThrow();
});

it('deux pesées le même jour : la dernière saisie compte', () => {
  expect(latestBodyWeightLog([{ date: '2026-12-22', weight: 62 }, { date: '2026-12-22', weight: 60 }, { date: '2026-12-01', weight: 70 }])!.weight).toBe(60);
});

it('séance passée : « Curl marteau » ne se mélange pas à « Curl » pendant la saisie, ni deux ajouts entre eux', () => {
  const s: SessionLog = { id: 's', date: '2026-12-01', workoutTypeId: 'w', workoutTypeName: 'Pull', startTime: 1, sets: [{ exerciseId: 'c', exerciseName: 'Curl', setNumber: 1, reps: 8, weight: 10, completed: true }] };
  render(<SessionDetailView session={s} data={{ ...DEFAULT_APP_DATA, sessions: [s] }} onClose={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
  click(/Modifier/);
  click(/Ajouter un exercice/);
  const champ = () => screen.getByLabelText('Exercice');
  fireEvent.change(champ(), { target: { value: 'Curl' } });
  fireEvent.change(champ(), { target: { value: 'Curl marteau' } });
  expect(champ()).toHaveValue('Curl marteau');
  click(/Garder « Curl marteau »/);
  expect(screen.getByRole('button', { name: 'Ouvrir Curl' })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Curl marteau' })).toBeInTheDocument();
});

it('fiche d’un exercice : la progression du record ne compare pas haltères et machine', () => {
  const jour = (n: number) => todayIso(new Date(Date.now() - n * 86400000));
  const s = (id: string, date: string, weight: number, equipment: string): SessionLog => ({ id, date, workoutTypeId: 'w', workoutTypeName: 'Push', startTime: 1, sets: [{ exerciseId: 'd', exerciseName: 'Développé couché', setNumber: 1, reps: 1, weight, completed: true, equipment: equipment as never }] });
  render(<ExerciseHistory exerciseName="Développé couché" data={{ ...DEFAULT_APP_DATA, sessions: [s('a', jour(150), 30, 'halteres'), s('b', jour(5), 100, 'machine')] } as AppData} onUpdateData={vi.fn()} onClose={vi.fn()} />);
  expect(screen.getByLabelText('Record')).toHaveTextContent('100');
  expect(screen.getByLabelText('Record')).not.toHaveTextContent('+70');
});

it('programme : annuler une suppression garde ce qui a été changé juste après', () => {
  let types: WorkoutType[] = [];
  const Page = () => {
    const [t, setT] = useState<WorkoutType[]>([{ id: 'a', name: 'Push', color: '1 1% 1%', exercises: [] }, { id: 'b', name: 'Pull', color: '1 1% 1%', exercises: [] }]);
    types = t;
    (globalThis as { change?: () => void }).change = () => setT(x => x.map(y => ({ ...y, name: 'Pull lourd' })));
    return <SessionList types={t} onChange={setT} simple={false} />;
  };
  render(<Page />);
  const menu = screen.getByRole('button', { name: 'Réglages de la séance Push' });
  fireEvent.click(menu);
  click('Supprimer la séance');
  act(() => (globalThis as { change?: () => void }).change!());
  click('Annuler');
  expect(types.map(t => t.name)).toEqual(['Push', 'Pull lourd']);
});
