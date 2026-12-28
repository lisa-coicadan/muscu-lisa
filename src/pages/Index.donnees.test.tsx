import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Index from './Index';
import { todayIso } from '@/lib/today';
import { AppData, CardioSession, DEFAULT_APP_DATA, SessionLog } from '@/lib/types';
import { AUTO_SYNC_DEBOUNCE_MS } from '@/lib/cloudSync/autoSync';

// L'app entière, comme sur le téléphone : ce qui est gardé après un geste, et ce qui part vers le compte.
const sync = vi.fn();
const account = vi.hoisted(() => ({ connected: false }));
vi.mock('@/lib/cloudSync/sharedService', () => ({
  AUTH_STORAGE_KEY: 'fitness-tracker-cloud-auth',
  hasStoredAccountSession: () => account.connected,
  getSharedAccountService: () => (account.connected ? {
    getSession: async () => ({ userId: 'u1' }),
    pullAtStartup: async () => ({ kind: 'skipped', reason: 'identical' }),
    sync,
  } : null),
}));

const KEY = 'fitness-tracker-data';
const today = todayIso();
const log = (id: string, date: string, startTime: number): SessionLog => ({
  id, date, startTime, duration: 60, workoutTypeId: 'wt1', workoutTypeName: 'Push', programId: 'p1', programName: 'Mon programme',
  sets: [{ exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 1, reps: 8, weight: 40, completed: true }],
});
const run: CardioSession = { id: 'c1', date: '2026-01-06', activityType: 'Course à pied', durationMinutes: 30, distanceKm: 5 };
const OLD = [log('ancienne-1', '2026-01-05', 1), log('ancienne-2', '2026-01-07', 2)];

const start = (over: Partial<AppData> = {}) => {
  localStorage.setItem(KEY, JSON.stringify({
    ...DEFAULT_APP_DATA, setupComplete: true, rpeScaleV2: true, forceExerciseSelectionAcknowledged: true,
    programs: [{ id: 'p1', name: 'Mon programme' }], activeProgramId: 'p1',
    workoutTypes: [{ id: 'wt1', programId: 'p1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 1, reps: 8 }] }],
    sessions: OLD, cardioSessions: [run], ...over,
  }));
  render(<Index />);
};
const saved = () => JSON.parse(localStorage.getItem(KEY)!) as AppData;
const ids = () => saved().sessions.map(s => s.id);
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const openToday = () => { tap('Calendrier'); tap(/aujourd'hui/i); };
const confirmDelete = () => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Supprimer' }));

beforeEach(() => {
  localStorage.clear();
  account.connected = false;
  sync.mockReset().mockResolvedValue({
    status: 'ok', sent: { sessions: 1, cardio: 0, settings: false }, deleted: { sessions: 0, cardio: 0 }, guards: [],
    duplicates: { sessions: [], cardio: [] }, invalid: { sessions: 0, cardio: 0 },
    verification: { local: { sessions: 1, cardio: 0 }, remote: { sessions: 1, cardio: 0 }, match: true },
  });
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('les séances gardées sur le téléphone', () => {
  it('une séance terminée s’ajoute aux autres, sans en toucher aucune', async () => {
    start();
    tap(/Démarrer la séance/);
    tap('Valider Série 1');
    tap(/Terminer la séance/);
    const confirm = screen.queryByRole('button', { name: 'Enregistrer' });
    if (confirm) fireEvent.click(confirm);
    fireEvent.click(await screen.findByRole('button', { name: /Enregistrer la séance/ }));
    await waitFor(() => expect(saved().sessions).toHaveLength(3));
    expect(saved().sessions.slice(0, 2)).toEqual(OLD);
    expect(saved().sessions[2]).toMatchObject({ date: today, workoutTypeId: 'wt1' });
    expect(saved().sessions[2].sets.some(s => s.completed)).toBe(true);
    expect(saved().cardioSessions).toEqual([run]);
  });

  it('une séance modifiée garde la correction, les autres ne bougent pas', () => {
    start({ sessions: [...OLD, log('du-jour', today, 3)] });
    openToday();
    tap('Modifier la séance');
    fireEvent.change(screen.getByLabelText('Poids série 1, Développé couché'), { target: { value: '47,5' } });
    tap('Enregistrer');
    expect(ids()).toEqual(['ancienne-1', 'ancienne-2', 'du-jour']);
    expect(saved().sessions[2].sets[0].weight).toBe(47.5);
    expect(saved().sessions.slice(0, 2)).toEqual(OLD);
  });

  it('supprimer une séance n’enlève qu’elle', () => {
    start({ sessions: [...OLD, log('du-jour', today, 3)] });
    openToday();
    tap('Supprimer la séance');
    expect(ids()).toHaveLength(3);
    confirmDelete();
    expect(saved().sessions).toEqual(OLD);
    expect(saved().cardioSessions).toEqual([run]);
  });

  it('un cardio modifié garde la correction, les autres ne bougent pas', () => {
    start({ cardioSessions: [run, { ...run, id: 'du-jour', date: today }] });
    openToday();
    tap('Modifier la séance');
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '6' } });
    tap('Enregistrer');
    expect(saved().cardioSessions).toEqual([run, expect.objectContaining({ id: 'du-jour', distanceKm: 6 })]);
    expect(saved().sessions).toEqual(OLD);
  });

  it('supprimer un cardio n’enlève que lui', () => {
    start({ cardioSessions: [run, { ...run, id: 'du-jour', date: today }] });
    openToday();
    tap('Supprimer la séance');
    confirmDelete();
    expect(saved().cardioSessions).toEqual([run]);
    expect(saved().sessions).toEqual(OLD);
  });
});

describe('l’envoi automatique vers le compte', () => {
  const wait = () => act(() => vi.advanceTimersByTimeAsync(AUTO_SYNC_DEBOUNCE_MS + 100));
  const sentIds = () => (sync.mock.lastCall![0] as AppData).sessions.map(s => s.id);

  it('compte connecté : les données partent à l’ouverture, puis après chaque changement', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    account.connected = true;
    start({ sessions: [...OLD, log('du-jour', today, 3)] });
    await wait();
    expect(sync).toHaveBeenCalledTimes(1);
    expect(sentIds()).toEqual(['ancienne-1', 'ancienne-2', 'du-jour']);
    openToday();
    tap('Supprimer la séance');
    confirmDelete();
    await wait();
    expect(sync).toHaveBeenCalledTimes(2);
    expect(sentIds()).toEqual(['ancienne-1', 'ancienne-2']);
  });

  it('sans compte : rien ne part, tout reste sur le téléphone', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    start();
    await wait();
    expect(sync).not.toHaveBeenCalled();
    expect(saved().sessions).toEqual(OLD);
  });
});
