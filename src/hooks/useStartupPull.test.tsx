import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useStartupPull } from './useStartupPull';
import { DEFAULT_APP_DATA, type AppData } from '@/lib/types';

const local: AppData = { ...DEFAULT_APP_DATA, setupComplete: true };
const next: AppData = { ...local, sessions: [] };
const service = (commit = vi.fn(() => true)) => ({ pullAtStartup: vi.fn(async () => ({ kind: 'update' as const, data: next, commit })) });

describe('lecture du compte à l’ouverture', () => {
  it('applique une seule fois et le signale', async () => {
    const s = service(); const apply = vi.fn();
    const { result, rerender } = renderHook(() => useStartupPull(local, false, apply, () => s));
    await waitFor(() => expect(result.current).toBe(true));
    rerender();
    expect(apply).toHaveBeenCalledTimes(1);
    expect(s.pullAtStartup).toHaveBeenCalledTimes(1);
  });
  it('démo, premier démarrage ou séance en cours : le compte n’est pas interrogé', () => {
    for (const [d, demo] of [[local, true], [{ ...local, setupComplete: false }, false], [{ ...local, draftSession: {} }, false]] as [AppData, boolean][]) {
      const s = service();
      renderHook(() => useStartupPull(d, demo, vi.fn(), () => s));
      expect(s.pullAtStartup).not.toHaveBeenCalled();
    }
  });
  it('les données ont changé pendant la lecture : rien n’est appliqué ni noté', async () => {
    const commit = vi.fn(() => true); const s = service(commit); const apply = vi.fn();
    const { rerender } = renderHook(({ d }) => useStartupPull(d, false, apply, () => s), { initialProps: { d: local } });
    rerender({ d: { ...local } });
    await new Promise((r) => setTimeout(r, 10));
    expect(apply).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
  });
});

it('prévient quand la lecture est finie, aussi quand elle est inutile', async () => {
  const s = service(); const apply = vi.fn(); const settled = vi.fn(() => expect(apply).toHaveBeenCalled());
  renderHook(() => useStartupPull(local, false, apply, () => s, settled));
  await waitFor(() => expect(settled).toHaveBeenCalledTimes(1));
  const none = vi.fn();
  renderHook(() => useStartupPull(local, false, vi.fn(), () => null, none));
  expect(none).toHaveBeenCalledTimes(1);
});
