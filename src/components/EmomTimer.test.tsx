import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import EmomTimer, { type EmomParked } from './EmomTimer';

const start = () => fireEvent.click(screen.getByRole('button', { name: /Démarrer/ }));
describe('chrono EMOM', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('fini pendant qu’on est hors de l’app : toutes les minutes manquées sont cochées, une seule fois', () => {
    const done = vi.fn();
    render(<EmomTimer totalMinutes={5} onMinuteComplete={done} />);
    start();
    act(() => { vi.advanceTimersByTime(121_000); });
    expect(done.mock.calls.flat()).toEqual([1, 2]);
    // iPhone en veille : l'horloge avance sans que l'app tourne.
    act(() => { vi.setSystemTime(Date.now() + 600_000); document.dispatchEvent(new Event('visibilitychange')); });
    expect(done.mock.calls.flat()).toEqual([1, 2, 3, 4, 5]);
  });

  it('écran quitté pour l’historique puis rouvert : le chrono a continué', () => {
    const spots: Record<string, EmomParked> = {};
    const done = vi.fn();
    const first = render(<EmomTimer totalMinutes={5} parking={() => ({ current: spots, key: 'dc' })} />);
    start();
    act(() => { vi.advanceTimersByTime(30_000); });
    first.unmount();
    act(() => { vi.advanceTimersByTime(60_000); });
    render(<EmomTimer totalMinutes={5} parked={spots.dc} onMinuteComplete={done} />);
    expect(screen.getByText('3:30')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pause/ })).toBeInTheDocument();
    expect(done.mock.calls.flat()).toEqual([1]);
  });
});
