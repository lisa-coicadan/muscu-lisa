import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useCallback, useState } from 'react';
import WorkoutTab from './WorkoutTab';
import SessionDetailView from './SessionDetailView';
import CalendarTab from './CalendarTab';
import CardioSection from './stats/CardioSection';
import { AppData, DEFAULT_APP_DATA, SessionLog } from '@/lib/types';
import { buildPosts, buildStats } from '@/lib/social/publish';
import { buildShareCard } from '@/lib/shareCard';
import SessionCardioTimer from './SessionCardioTimer';
import * as beep from '@/lib/beep';

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const NOW = new Date('2026-12-16T17:00:00');
const past = (id: string, date: string, minutes: number): SessionLog => ({
  id, date, workoutTypeId: 'wt', workoutTypeName: 'Jambes', startTime: Date.parse(`${date}T10:00:00`), duration: 50 + minutes,
  sets: [{ exerciseId: 'a', exerciseName: 'Leg press', setNumber: 1, reps: 10, weight: 100, completed: true }],
  cardio: [{ id: 'k', machine: 'Escaliers', durationMinutes: minutes, level: 6 }],
});
const base: AppData = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [{ id: 'wt', name: 'Jambes', color: '0 0% 50%', exercises: [{ id: 'a', name: 'Leg press', sets: 1, reps: 10, weight: 100 }] }],
  sessions: [past('s1', '2026-12-09', 8)],
};

let live: AppData;
const saved = vi.fn();
const App = ({ start }: { start: AppData }) => {
  const [data, setData] = useState(start);
  live = data;
  const update = useCallback((p: Partial<AppData>) => setData(d => ({ ...d, ...p })), []);
  return <WorkoutTab data={data} onSaveSession={saved} onUpdateData={update} selectedDate={null} onClearSelectedDate={vi.fn()} />;
};
const endSession = () => {
  click('Valider Série 1');
  click(/terminer la séance/i);
  if (screen.queryByRole('button', { name: /terminer quand même/i })) click(/terminer quand même/i);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(NOW);
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  window.scrollTo = () => {};
  saved.mockClear();
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('cardio en fin de séance', () => {
  it('s’ajoute, se retrouve au bilan et dans la séance enregistrée, et se propose la fois suivante', () => {
    render(<App start={base} />);
    click('Démarrer la séance');
    click('Finir par du cardio');
    const sheet = within(screen.getByRole('dialog', { name: 'Cardio en fin de séance' }));
    // Reprend la machine et la durée de la dernière fois.
    expect(sheet.getByRole('button', { name: 'Escaliers' })).toHaveAttribute('aria-pressed', 'true');
    expect(sheet.getByText('La dernière fois : 8 min · Niveau 6')).toBeInTheDocument();
    fireEvent.change(sheet.getByLabelText('Minutes'), { target: { value: '10' } });
    fireEvent.change(sheet.getByLabelText(/Niveau/), { target: { value: '7' } });
    fireEvent.click(sheet.getByRole('switch', { name: 'Proposer à chaque séance Jambes' }));
    click('Ajouter à la séance');
    expect(screen.getByText('10 min · Niveau 7 · dernière : 8 min')).toBeInTheDocument();
    expect(live.draftSession?.cardio).toHaveLength(1); // rien de perdu si l'app se ferme
    click('C’est fait');
    endSession();
    expect(screen.getByText(/10 min d’escaliers/)).toBeInTheDocument();
    expect(screen.getByText('+2 min vs dernière')).toBeInTheDocument();
    click(/enregistrer la séance/i);
    expect(saved.mock.calls[0][0].cardio).toEqual([{ id: expect.any(String), machine: 'Escaliers', durationMinutes: 10, level: 7 }]);
    expect(live.workoutTypes[0].cardio).toEqual([{ id: 'Escaliers', machine: 'Escaliers', durationMinutes: 10, level: 7 }]);
    act(() => { vi.advanceTimersByTime(3000); });
    click('Démarrer la séance');
    expect(screen.getByRole('region', { name: 'Cardio : Escaliers' })).toBeInTheDocument();
  }, 20000);

  it('demande avant de terminer s’il n’est pas coché, et « Non » ne l’enregistre pas', () => {
    const template = [{ id: 'Escaliers', machine: 'Escaliers' as const, durationMinutes: 10 }];
    render(<App start={{ ...base, workoutTypes: [{ ...base.workoutTypes[0], cardio: template }] }} />);
    click('Démarrer la séance');
    endSession();
    expect(screen.getByRole('dialog', { name: 'Et ton cardio ?' })).toHaveTextContent('10 min d’escaliers : tu l’as fait ?');
    click('Non, pas cette fois');
    click(/enregistrer la séance/i);
    expect(saved.mock.calls[0][0]).not.toHaveProperty('cardio');
    expect(live.workoutTypes[0].cardio).toEqual(template); // reste proposé la prochaine fois
  }, 20000);

  it('le chrono se termine tout seul, et arrêté avant la fin garde le temps passé', () => {
    render(<App start={{ ...base, workoutTypes: [{ ...base.workoutTypes[0], cardio: [{ id: 'e', machine: 'Escaliers', durationMinutes: 10 }] }] }} />);
    click('Démarrer la séance');
    click('Démarrer');
    act(() => { vi.advanceTimersByTime(3 * 60_000); });
    expect(screen.getByRole('timer', { name: 'Temps restant' })).toHaveTextContent('7:00');
    act(() => { vi.advanceTimersByTime(7 * 60_000 + 1000); });
    expect(screen.queryByRole('timer', { name: 'Temps restant' })).toBeNull();
    expect(live.draftSession?.cardio?.[0]).toMatchObject({ done: true, durationMinutes: 10 });
    click('Fait');
    click('Démarrer');
    act(() => { vi.advanceTimersByTime(4 * 60_000); });
    click('C’est fait');
    expect(live.draftSession?.cardio?.[0]).toMatchObject({ done: true, durationMinutes: 4 });
  }, 20000);

  it('modifié pendant le chrono, il continue ; corrigé une fois fait, la proposition ne change pas', () => {
    const template = [{ id: 'Escaliers', machine: 'Escaliers' as const, durationMinutes: 10 }];
    render(<App start={{ ...base, workoutTypes: [{ ...base.workoutTypes[0], cardio: template }] }} />);
    click('Démarrer la séance');
    click('Démarrer');
    act(() => { vi.advanceTimersByTime(4 * 60_000); });
    click('Modifier Escaliers');
    fireEvent.change(screen.getByLabelText(/Niveau/), { target: { value: '7' } });
    click('Enregistrer');
    expect(screen.getByRole('timer', { name: 'Temps restant' })).toHaveTextContent('6:00');
    click('C’est fait');
    click('Modifier Escaliers');
    fireEvent.change(screen.getByLabelText(/Niveau/), { target: { value: '8' } });
    click('Enregistrer');
    expect(live.draftSession?.cardio?.[0]).toMatchObject({ done: true, durationMinutes: 4, level: 8 });
    expect(live.workoutTypes[0].cardio?.[0]).toMatchObject({ durationMinutes: 10 });
  }, 20000);

  it('bip programmé dans le toucher « Démarrer », comme le chrono de repos, et gardé sous l\'historique', () => {
    const ctx = { currentTime: 100, state: 'running' } as AudioContext;
    vi.spyOn(beep, 'getSharedAudioContext').mockReturnValue(ctx);
    const tap = vi.spyOn(beep, 'wakeAudioForTap').mockReturnValue(ctx);
    const scheduled = [{ stop: vi.fn() }] as unknown as OscillatorNode[];
    const ring = vi.spyOn(beep, 'scheduleBeep').mockReturnValue(scheduled);
    const cancel = vi.spyOn(beep, 'cancelBeep');
    render(<App start={{ ...base, workoutTypes: [{ ...base.workoutTypes[0], cardio: [{ id: 'e', machine: 'Escaliers', durationMinutes: 1 }] }] }} />);
    click('Démarrer la séance');
    // Rien d'autre ne doit avoir programmé de bip avant le toucher.
    ring.mockClear();
    const button = screen.getByRole('button', { name: 'Démarrer' });
    let inTap = 0;
    const after = () => { inTap = ring.mock.calls.length; };
    document.addEventListener('click', after); // après React, toujours dans le même toucher
    fireEvent.click(button);
    document.removeEventListener('click', after);
    expect(tap).toHaveBeenCalled();
    expect(inTap).toBe(1); // programmé pendant le toucher lui-même
    expect(ring.mock.calls).toEqual([[160]]);
    fireEvent.click(screen.getAllByRole('button', { name: /historique/i })[0]);
    expect(screen.queryByRole('region', { name: 'Cardio : Escaliers' })).toBeNull();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(ring.mock.calls).toEqual([[160]]); // ni reprogrammé…
    expect(cancel.mock.calls.some(([b]) => b === scheduled)).toBe(false); // …ni coupé
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(ring).toHaveBeenCalledTimes(1);
    click(/retour/i);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(live.draftSession?.cardio?.[0]).toMatchObject({ done: true, durationMinutes: 1 });
    vi.restoreAllMocks();
  }, 20000);

  it('bip : programmé pour la fin, rejoué si on revient après, et écran gardé allumé', async () => {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    vi.spyOn(beep, 'getSharedAudioContext').mockReturnValue({ currentTime: 100, state: 'running' } as AudioContext);
    const ring = vi.spyOn(beep, 'scheduleBeep').mockReturnValue([]);
    const again = vi.spyOn(beep, 'ringMissedBeep').mockReturnValue();
    const change = vi.fn();
    const run = { id: 'e', machine: 'Escaliers' as const, durationMinutes: 1, startedAt: Date.now() };
    const { unmount } = render(<SessionCardioTimer cardio={run} onChange={change} />);
    await act(async () => {});
    expect(request).toHaveBeenCalledWith('screen');
    expect(ring.mock.calls).toEqual([[160]]);
    vi.setSystemTime(Date.now() + 5 * 60_000); // téléphone verrouillé pendant toute la fin
    fireEvent(document, new Event('visibilitychange'));
    expect(ring.mock.calls).toEqual([[160]]);
    expect(again).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledTimes(1);
    unmount();
    expect(release).toHaveBeenCalled();
    delete (navigator as unknown as { wakeLock?: unknown }).wakeLock;
    vi.restoreAllMocks();
  });

  it('se corrige dans une séance passée', () => {
    const onUpdate = vi.fn();
    render(<SessionDetailView session={base.sessions[0]} data={base} onClose={vi.fn()} onUpdate={onUpdate} />);
    expect(screen.getByText('dont 8 min d’escaliers')).toBeInTheDocument();
    click('Modifier la séance');
    click('Modifier Escaliers');
    fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '15' } });
    expect(screen.queryByRole('switch')).toBeNull();
    click('Valider');
    click('Enregistrer');
    expect(onUpdate.mock.calls[0][0].cardio).toEqual([{ id: 'k', machine: 'Escaliers', durationMinutes: 15, level: 6 }]);
  });

  it('au Calendrier : une seule séance, avec la petite icône', () => {
    render(<CalendarTab data={{ ...base, sessions: [past('s', '2026-12-10', 10)] }} onDaySelect={vi.fn()} onDeleteSession={vi.fn()} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    const day = screen.getByRole('button', { name: /10 décembre.*1 séance : Jambes, avec 10 min d’escaliers$/ });
    expect(within(day).getByTestId('cardio-fin')).toBeInTheDocument();
  });

  it('dans les Stats Cardio : additionné aux sorties, repéré par sa couleur et filtrable', () => {
    const data = { ...base, cardioSessions: [{ id: 'r', date: '2026-12-10', activityType: 'Course à pied' as const, durationMinutes: 30, distanceKm: 5 }] };
    render(<CardioSection data={data} today="2026-12-16" />);
    expect(screen.getAllByText('38 min').length).toBeGreaterThan(0);
    expect(screen.getAllByText('sur 2 activités').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('part-muscu')).toHaveLength(1);
    expect(screen.getAllByText('En fin de séance muscu').length).toBeGreaterThan(0);
  });

  it('dans les Stats Cardio : la distance de fin de séance a aussi sa part de barre', () => {
    const tapis = { ...past('s', '2026-12-10', 20), cardio: [{ id: 't', machine: 'Tapis' as const, durationMinutes: 20, distanceKm: 2 }] };
    render(<CardioSection today="2026-12-16" data={{ ...base, sessions: [tapis], cardioSessions: [{ id: 'r', date: '2026-12-10', activityType: 'Course à pied', durationMinutes: 30, distanceKm: 6 }] }} />);
    const parts = screen.getAllByTestId('part-muscu');
    expect(parts).toHaveLength(2); // durée et distance
    expect(parts[1]).toHaveStyle({ height: '25%' });
    expect(screen.getByText('2 activités · dont 2 km en fin de séance')).toBeInTheDocument();
  });

  it('chez les amis et sur l’image partagée', () => {
    const data = { ...base, sessions: [past('s', '2026-12-10', 25)] };
    const posts = buildPosts(data);
    expect(posts).toHaveLength(1);
    expect(posts[0].data.cardio).toEqual([{ machine: 'Escaliers', durationMinutes: 25, level: 6 }]);
    expect(buildStats(data)).toMatchObject({ sessions: 1, done: [{ d: '2026-12-10', k: 'm' }, { d: '2026-12-10', k: 'c' }] });
    const card = buildShareCard({ session: data.sessions[0], dateLabel: '', groupedExercises: [['Leg press', data.sessions[0].sets]], earlierSessions: [], totalVolume: 1000, volDiff: null, e1rm: x => x.weight, setCount: 1, simple: false });
    expect(card.highlights[card.highlights.length - 1]).toEqual({ name: 'Escaliers', label: '25 min', record: false });
    expect(card.sets).toBe(1);
  });
});
