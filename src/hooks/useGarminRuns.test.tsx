import { afterEach, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { DEFAULT_APP_DATA, type AppData } from '@/lib/types';
import { todayIso } from '@/lib/today';
import { useGarminRuns } from './useGarminRuns';

const runs = [{ id: 'garmin-1', date: todayIso(), durationMinutes: 30 }];
const back = () => act(() => { document.dispatchEvent(new Event('visibilitychange')); });
afterEach(() => { vi.useRealTimers(); });

it('attend que le compte soit lu, puis ajoute les courses', async () => {
  const read = vi.fn(async () => runs); const update = vi.fn();
  const { rerender } = renderHook(({ ready }) => useGarminRuns(ready, update, read), { initialProps: { ready: false } });
  expect(read).not.toHaveBeenCalled();
  rerender({ ready: true });
  await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  const next = (update.mock.calls[0][0] as (d: AppData) => AppData)(DEFAULT_APP_DATA);
  expect(next.cardioSessions).toMatchObject([{ id: 'garmin-1', source: 'garmin' }]);
});

it('retour sur l’app : relit au plus toutes les 10 minutes, même après une panne', async () => {
  vi.useFakeTimers();
  const read = vi.fn(async () => { throw new Error('hors ligne'); }); const update = vi.fn();
  renderHook(() => useGarminRuns(true, update, read));
  back();
  expect(read).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(11 * 60000);
  back();
  expect(read).toHaveBeenCalledTimes(2);
  expect(update).not.toHaveBeenCalled();
});

it('hors de la version dev : aucune lecture', async () => {
  const update = vi.fn();
  renderHook(() => useGarminRuns(true, update));
  await act(async () => {});
  expect(update).not.toHaveBeenCalled();
});
