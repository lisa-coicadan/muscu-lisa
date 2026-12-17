import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import StatsTab from '../StatsTab';
import { DEFAULT_APP_DATA, type AppData, type SetLog } from '@/lib/types';

const set = (exerciseName: string): SetLog => ({ exerciseId: exerciseName, exerciseName, setNumber: 1, reps: 8, weight: 50, completed: true });
const data = (sets: SetLog[], extra: Partial<AppData> = {}): AppData => ({
  ...DEFAULT_APP_DATA, weeklyGoal: 3, ...extra,
  sessions: [{ id: '1', date: '2026-12-15', workoutTypeId: 't', workoutTypeName: 'T', sets, startTime: 0 }],
});
const show = (d: AppData) => {
  render(<StatsTab data={d} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Volume' }));
};

beforeEach(() => {
  window.scrollTo = () => {};
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-17T12:00:00'));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Muscles à l’écran', () => {
  it('Complet : corps, jauges, détail du muscle touché, période 7 jours par défaut', () => {
    show(data([set('Curl biceps'), set('Curl biceps'), set('Crunch')]));
    expect(within(screen.getByRole('group', { name: 'Période des muscles' })).getByRole('button', { pressed: true })).toHaveTextContent('7 jours');
    const detail = screen.getByRole('region', { name: 'Détail du muscle' });
    expect(detail).toHaveTextContent(/Biceps2 \/ 8–12/);
    fireEvent.click(document.querySelector('[data-muscle="Abdos"]')!);
    expect(detail).toHaveTextContent(/Abdos1 \/ 8–12.*Crunch1 série/);
    expect(screen.getByRole('button', { name: /^Mollets\s*0 \/ 4–6/ })).toBeInTheDocument();
    expect(screen.queryByText('Muscle le plus travaillé')).not.toBeInTheDocument();
  });

  it('Simple : une case, et une fenêtre avec les corps non touchables et les noms', () => {
    show(data([set('Crunch'), set('Curl marteau')], { experienceMode: 'simple' }));
    expect(screen.queryByRole('group', { name: 'Période des muscles' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Muscle le plus travaillé\s*3 muscles/ }));
    const popup = screen.getByRole('dialog');
    expect(popup).toHaveTextContent('Les plus travaillésBiceps, Avant-bras, Abdos');
    expect(popup).not.toHaveTextContent('/ 8–12');
    expect(popup.querySelector('.cursor-pointer')).toBeNull();
  });
});
