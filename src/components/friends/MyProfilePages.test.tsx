import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import FriendsLive from './FriendsLive';
import { DEFAULT_APP_DATA, type AppData } from '@/lib/types';
import type { SocialService } from '@/lib/social/service';
import type { SocialModel } from '@/lib/social/model';
import { advancedSections } from '@/lib/settingsSections';

window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

const post = (id: string, title: string, kind: 'm' | 'c' = 'm') => ({
  userId: 'me', id, date: '2026-12-21', likedBy: ['s'], comments: [{ id: `c-${id}`, userId: 's', text: 'Belle séance', at: 1 }],
  data: { kind, title, duration: 40 },
});
const model = {
  me: 'me',
  people: [
    { id: 'me', name: 'Moi', pseudo: 'lea.martin', friendCount: 1, relation: 'me', stats: { muscuGoal: 3, cardioGoal: 0, sessions: 2, tonnage: 0, distanceKm: 5, done: [], pins: [] } },
    { id: 's', name: 'Sam', friendCount: 1, relation: 'friend' },
  ],
  posts: [post('a', 'Jambes'), post('b', 'Course', 'c'), post('z', 'Séance de la tablette')], notes: [],
} as unknown as SocialModel;
const data = {
  ...DEFAULT_APP_DATA,
  sessions: [{ id: 'a', date: '2026-12-21', workoutTypeId: 'w', workoutTypeName: 'Jambes', duration: 2400, sets: [{ exerciseId: 'e', exerciseName: 'Squat', weight: 60, reps: 5, setNumber: 1, completed: true }] }],
  cardioSessions: [{ id: 'b', date: '2026-12-21', activityType: 'Course à pied', durationMinutes: 30, distanceKm: 5 }],
} as unknown as AppData;

const open = async (actions: Record<string, unknown> = {}) => {
  const edits = { onUpdateSession: vi.fn(), onDeleteSession: vi.fn(), onUpdateCardioSession: vi.fn(), onDeleteCardioSession: vi.fn(), onAddOnDay: vi.fn() };
  const service = { signedIn: async () => true, publish: async () => {}, load: async () => model, actions: { friendsOf: async () => [], ...actions } } as unknown as SocialService;
  // Comme dans l'app : une séance supprimée quitte vraiment les données.
  const App = () => {
    const [now, setNow] = useState(data);
    const onDeleteSession = (id: string) => { edits.onDeleteSession(id); setNow((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== id) })); };
    return <FriendsLive data={now} service={service} meRoot withMe sessionEdits={{ ...edits, onDeleteSession }} advancedSections={advancedSections(false)} myAvatar={{ onChange: vi.fn() }} accountReady account={(x) => <div>{x}</div>} />;
  };
  await act(async () => { render(<App />); });
  return edits;
};
const sessions = () => within(screen.getByRole('tabpanel'));
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('mes séances, ouvertes depuis mon profil', () => {
  beforeEach(() => localStorage.clear());

  it('muscu : la page du Calendrier, avec partager, modifier, supprimer, sans « J’aime » ni commentaire', async () => {
    const edits = await open();
    fireEvent.click(sessions().getByRole('button', { name: /Jambes/ }));
    expect(screen.getByRole('button', { name: 'Partager le récap' })).toHaveTextContent('Partager en story');
    expect(screen.getByRole('button', { name: 'Modifier la séance' })).toBeInTheDocument();
    expect(screen.getByText('Squat')).toBeInTheDocument();
    // Elle s'ouvre en haut, et la page peut défiler.
    expect(vi.mocked(window.scrollTo).mock.lastCall).toEqual([0, 0]);
    expect(document.documentElement.style.overflow).not.toBe('hidden');
    for (const name of [/aime/i, /comment/i]) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/commentaire/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Belle séance/)).not.toBeInTheDocument();
    click('Supprimer la séance');
    click('Supprimer');
    expect(edits.onDeleteSession).toHaveBeenCalledWith('a');
    // Retour sur le profil, sans la séance supprimée.
    expect(sessions().queryByRole('button', { name: /Jambes/ })).not.toBeInTheDocument();
    expect(sessions().getByRole('button', { name: /Course/ })).toBeInTheDocument();
  });

  it('la flèche ramène au profil', async () => {
    await open();
    fireEvent.click(sessions().getByRole('button', { name: /Jambes/ }));
    click('Retour, Moi');
    expect(sessions().getByRole('button', { name: /Jambes/ })).toBeInTheDocument();
  });

  it('cardio : son récap, modifiable aussi', async () => {
    await open();
    fireEvent.click(sessions().getByRole('button', { name: /Course/ }));
    expect(screen.getByRole('button', { name: 'Modifier la séance' })).toBeInTheDocument();
    for (const name of [/aime/i, /comment/i]) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/commentaire/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Belle séance/)).not.toBeInTheDocument();
  });

  it('séance restée en ligne mais absente du téléphone : pas dans mon profil, comme dans le Calendrier', async () => {
    await open();
    expect(sessions().getAllByRole('button')).toHaveLength(2);
    expect(sessions().queryByRole('button', { name: /tablette/ })).not.toBeInTheDocument();
  });

  it.each([['Jambes'], ['Course']])('%s : haut fixe, modifier, supprimer et ajouter une séance ce jour, comme dans le Calendrier', async (name) => {
    const edits = await open();
    fireEvent.click(sessions().getByRole('button', { name: new RegExp(name) }));
    expect(screen.getByRole('button', { name: 'Retour, Moi' }).closest('.pj-top')).toHaveTextContent('Partager en story');
    for (const b of ['Modifier la séance', 'Supprimer la séance']) expect(screen.getByRole('button', { name: b })).toBeInTheDocument();
    click('Ajouter une autre séance ce jour');
    expect(edits.onAddOnDay).toHaveBeenCalledWith('2026-12-21');
  });
});

describe('Réglages > Mon pseudo', () => {
  beforeEach(() => localStorage.clear());
  const field = () => screen.getByRole('textbox', { name: 'Mon pseudo' });

  it('« Mon poids » remplace « Profil » ; ni notifications ni épingles', async () => {
    await open({ rename: vi.fn() });
    click('Réglages');
    expect(screen.getByRole('button', { name: 'Mon poids' })).toBeInTheDocument();
    for (const gone of ['Profil', 'Notifications', 'Mes épingles']) expect(screen.queryByRole('button', { name: gone })).not.toBeInTheDocument();
  });

  it('change le pseudo, et refuse un pseudo hors règles', async () => {
    const rename = vi.fn(async () => {});
    await open({ rename, pseudoFree: async () => true });
    click('Réglages');
    click(/^Mon pseudo/);
    expect(field()).toHaveValue('lea.martin');
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    fireEvent.change(field(), { target: { value: 'le a' } });
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    fireEvent.change(field(), { target: { value: 'Léa.M' } });
    expect(field()).toHaveValue('lea.m');
    await act(async () => click('Enregistrer'));
    expect(rename).toHaveBeenCalledWith('lea.m');
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Mon pseudo' })).not.toBeInTheDocument());
  });

  it('pseudo déjà pris : le dit et reste sur la page', async () => {
    await open({ rename: async () => { throw new Error('Ce pseudo est déjà pris. Choisis-en un autre.'); } });
    click('Réglages');
    click(/^Mon pseudo/);
    fireEvent.change(field(), { target: { value: 'raph' } });
    await act(async () => click('Enregistrer'));
    expect(screen.getByRole('alert')).toHaveTextContent('déjà pris');
    expect(field()).toHaveValue('raph');
  });
});

describe('Muscu DEV sans compte connecté', () => {
  beforeEach(() => localStorage.clear());
  const out = async (onUpdateSession = vi.fn()) => {
    const service = { signedIn: async () => false, publish: async () => {}, load: async () => model, actions: {} } as unknown as SocialService;
    await act(async () => { render(<FriendsLive data={data} service={service} meRoot withMe sessionEdits={{ onUpdateSession, onDeleteSession: vi.fn(), onUpdateCardioSession: vi.fn() }} myAvatar={{ onChange: vi.fn() }} account={() => null} />); });
    return onUpdateSession;
  };

  it('mon profil montre mes vraies séances et mes vrais chiffres, modifiables, jamais l’exemple', async () => {
    const onUpdateSession = await out();
    expect(screen.getByText(/tes séances sont les vraies/)).toBeInTheDocument();
    expect(sessions().getAllByRole('button')).toHaveLength(2);
    expect(screen.getAllByText('5 km')).toHaveLength(2);
    fireEvent.click(sessions().getByRole('button', { name: /Jambes/ }));
    expect(screen.getByText('Squat')).toBeInTheDocument();
    click('Modifier la séance');
    fireEvent.click(screen.getByRole('button', { name: /^Enregistrer/ }));
    expect(onUpdateSession).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
  });

  it('plus de 30 séances : toutes y sont', async () => {
    let reachEnd = () => {};
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: (e: unknown[]) => void) { reachEnd = () => cb([{ isIntersecting: true }]); } observe() {} disconnect() {} });
    const many = Array.from({ length: 45 }, (_, i) => ({ ...data.sessions[0], id: `x${i}` }));
    const service = { signedIn: async () => false, actions: {} } as unknown as SocialService;
    await act(async () => { render(<FriendsLive data={{ ...data, sessions: many }} service={service} meRoot withMe sessionEdits={{ onUpdateSession: vi.fn() }} myAvatar={{ onChange: vi.fn() }} account={() => null} />); });
    // Trente d'abord, la suite en descendant.
    expect(sessions().getAllByRole('button', { name: /Jambes/ })).toHaveLength(30);
    act(() => reachEnd());
    expect(sessions().getAllByRole('button', { name: /Jambes/ })).toHaveLength(45);
    vi.unstubAllGlobals();
  });
});

describe('cardio : partager en story', () => {
  it('le bouton est en haut, sur la partie qui reste fixe, et ouvre les images', async () => {
    localStorage.clear();
    await open();
    fireEvent.click(sessions().getByRole('button', { name: /Course/ }));
    const share = screen.getByRole('button', { name: 'Partager en story' });
    expect(share.closest('.pj-top')).toHaveTextContent('Course à pied');
    fireEvent.click(share);
    const dialog = screen.getByRole('dialog', { name: 'Partager la séance' });
    for (const name of ['Séance', 'Chiffres', 'Semaine', 'Année']) expect(within(dialog).getByRole('button', { name })).toBeInTheDocument();
  });
});
