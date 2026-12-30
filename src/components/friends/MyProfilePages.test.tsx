import { beforeEach, describe, expect, it, vi } from 'vitest';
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
  const edits = { onUpdateSession: vi.fn(), onDeleteSession: vi.fn(), onUpdateCardioSession: vi.fn(), onDeleteCardioSession: vi.fn() };
  const service = { signedIn: async () => true, publish: async () => {}, load: async () => model, actions: { friendsOf: async () => [], ...actions } } as unknown as SocialService;
  await act(async () => { render(<FriendsLive data={data} service={service} meRoot withMe sessionEdits={edits} advancedSections={advancedSections(false)} myAvatar={{ onChange: vi.fn() }} accountReady account={(x) => <div>{x}</div>} />); });
  return edits;
};
const sessions = () => within(screen.getByRole('tabpanel'));
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('mes séances, ouvertes depuis mon profil', () => {
  beforeEach(() => localStorage.clear());

  it('muscu : la page du Calendrier, avec partager, modifier, supprimer, et toujours les commentaires', async () => {
    const edits = await open();
    fireEvent.click(sessions().getByRole('button', { name: /Jambes/ }));
    expect(screen.getByRole('button', { name: 'Partager le récap' })).toHaveTextContent('Partager en story');
    expect(screen.getByRole('button', { name: 'Modifier la séance' })).toBeInTheDocument();
    expect(screen.getByText('Squat')).toBeInTheDocument();
    // Elle s'ouvre en haut, et la page peut défiler.
    expect(vi.mocked(window.scrollTo).mock.lastCall).toEqual([0, 0]);
    expect(document.documentElement.style.overflow).not.toBe('hidden');
    expect(screen.getByText(/Belle séance/)).toBeInTheDocument();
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
    expect(screen.getByText(/Belle séance/)).toBeInTheDocument();
  });

  it('séance absente de ce téléphone : la page partagée, sans modification', async () => {
    await open();
    fireEvent.click(sessions().getByRole('button', { name: /tablette/ }));
    expect(screen.getByRole('heading', { name: /tablette/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Modifier la séance' })).not.toBeInTheDocument();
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
