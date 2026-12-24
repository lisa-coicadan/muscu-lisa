import { beforeEach, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { DEFAULT_APP_DATA, type AppData } from '@/lib/types';

const publish = vi.fn(async () => {});
vi.mock('@/lib/social/service', () => ({ createSocialService: () => ({ signedIn: async () => true, publish }) }));
vi.mock('@/lib/cloudSync/client', () => ({ cloudAccountsAvailable: () => true, getSupabase: vi.fn() }));
vi.mock('@/lib/cloudSync/sharedService', () => ({ hasStoredAccountSession: () => true }));
import { useAutoPublish } from './useAutoPublish';

beforeEach(() => { localStorage.clear(); publish.mockClear(); });

it('séance validée depuis l’onglet Séance : publiée avec mes épingles, sans ouvrir Amis', async () => {
  localStorage.setItem('friends-pins', '["Total SBD"]');
  const { rerender } = renderHook(({ data }) => useAutoPublish(data, false), { initialProps: { data: DEFAULT_APP_DATA as AppData } });
  const session = { id: 'x', date: '2026-12-21', sets: [], workoutTypeId: 'w', workoutTypeName: 'Dos' } as unknown as AppData['sessions'][number];
  const data = { ...DEFAULT_APP_DATA, sessions: [session] };
  rerender({ data });
  await waitFor(() => expect(publish).toHaveBeenCalledWith(data, ['Total SBD'], []));
  await waitFor(() => expect(localStorage.getItem('friends-publish-pending')).toBeNull());
});

it('épingles reçues du compte : ce sont elles qui sont publiées, pas celles du téléphone', async () => {
  localStorage.setItem('friends-pins', '["Total SBD"]');
  const data: AppData = { ...DEFAULT_APP_DATA, profilePins: ['Dernier record'] };
  const { rerender } = renderHook(({ d }) => useAutoPublish(d, false), { initialProps: { d: data } });
  const session = { id: 'x', date: '2026-12-21', sets: [], workoutTypeId: 'w', workoutTypeName: 'Dos' } as unknown as AppData['sessions'][number];
  const after = { ...data, sessions: [session] };
  rerender({ d: after });
  await waitFor(() => expect(publish).toHaveBeenCalledWith(after, ['Dernier record'], []));
});
