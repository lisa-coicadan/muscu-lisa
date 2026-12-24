import { beforeEach, describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import FriendsLive from './FriendsLive';
import { DEFAULT_APP_DATA, type AppData } from '@/lib/types';
import type { SocialService } from '@/lib/social/service';
import type { SocialModel } from '@/lib/social/model';

const model: SocialModel = {
  me: 'me',
  people: [
    { id: 'me', name: 'Moi', friendCount: 0, relation: 'me', stats: { muscuGoal: 3, cardioGoal: 0, sessions: 0, tonnage: 0, distanceKm: 0, done: [], pins: [] } },
    { id: 'c', name: 'Charlie', friendCount: 1, relation: 'incoming' },
  ],
  posts: [], notes: [],
};
const fake = (over: Partial<SocialService> = {}) => ({
  signedIn: async () => true, publish: vi.fn(async () => {}), load: async () => model,
  actions: { accept: vi.fn(async () => {}), friendsOf: async () => [] },
  ...over,
}) as unknown as SocialService;
const view = (service: SocialService) => render(<FriendsLive data={DEFAULT_APP_DATA} service={service} />);

describe('onglet Amis relié aux comptes', () => {
  beforeEach(() => localStorage.clear());

  it('rouvert : s’affiche tout de suite, sans attendre la base ; déconnecté, la copie est effacée', async () => {
    const first = view(fake());
    await screen.findByRole('button', { name: /Demandes d’ami/ });
    first.unmount();
    const second = view(fake({ load: () => new Promise<SocialModel>(() => {}) }));
    expect(screen.getByRole('button', { name: /Demandes d’ami/ })).toBeInTheDocument();
    second.unmount();
    view(fake({ signedIn: async () => false }));
    expect(await screen.findByText(/Connecte-toi/)).toBeInTheDocument();
    expect(localStorage.getItem('friends-cache')).toBeNull();
  });

  it('connecté : publie mon résumé, montre les vraies personnes, et « Accepter » part à la base', async () => {
    const service = fake();
    view(service);
    fireEvent.click(await screen.findByRole('button', { name: /Demandes d’ami/ }));
    expect(service.publish).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Accepter' }));
    expect(service.actions.accept).toHaveBeenCalledWith('c');
  });

  it('déconnecté : personnes inventées, avec l’explication', async () => {
    view(fake({ signedIn: async () => false }));
    expect(await screen.findByText(/Connecte-toi/)).toBeInTheDocument();
  });

  it('base pas prête : on le dit', async () => {
    view(fake({ load: async () => { throw new Error('absent'); } }));
    expect(await screen.findByText(/ne répond pas/)).toBeInTheDocument();
  });
});

describe('en direct', () => {
  beforeEach(() => localStorage.clear());
  const post = (texts: string[]): SocialModel => ({
    ...model, people: [...model.people, { id: 's', name: 'Sam', friendCount: 1, relation: 'friend' }],
    posts: [{ userId: 's', id: 'p', date: '2026-12-21', likedBy: [], comments: texts.map((text, i) => ({ id: `${i}`, userId: 's', text, at: i })),
      data: { kind: 'm', title: 'Séance de Sam', duration: 40 } }],
  });

  it('un signal affiche la nouvelle séance sans rien toucher, et l’écoute s’arrête en quittant l’onglet', async () => {
    let now: SocialModel = model;
    let signal = () => {};
    const stop = vi.fn();
    const screenView = view(fake({ load: async () => now, watch: (cb) => { signal = cb; return stop; } }));
    await screen.findByRole('button', { name: /Demandes d’ami/ });
    expect(screen.queryByText('Séance de Sam')).not.toBeInTheDocument();
    now = post([]);
    signal();
    expect(await screen.findByText('Séance de Sam')).toBeInTheDocument();
    screenView.unmount();
    expect(stop).toHaveBeenCalled();
  });

  it('un commentaire reçu pendant que j’écris le mien n’efface pas ma saisie', async () => {
    let now = post([]);
    let signal = () => {};
    view(fake({ load: async () => now, watch: (cb) => { signal = cb; return () => {}; } }));
    fireEvent.click((await screen.findAllByRole('button', { name: /omment/ }))[0]);
    const field = await screen.findByLabelText('Commentaire');
    fireEvent.change(field, { target: { value: 'Bien jou' } });
    now = post(['Merci à tous']);
    signal();
    expect(await screen.findByText('Merci à tous')).toBeInTheDocument();
    expect(screen.getByLabelText('Commentaire')).toHaveValue('Bien jou');
  });

  it('retour dans l’app : relit tout de suite et rouvre l’écoute', async () => {
    const load = vi.fn(async () => model);
    const watch = vi.fn(() => () => {});
    view(fake({ load, watch }));
    await screen.findByRole('button', { name: /Demandes d’ami/ });
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(3));
    expect(watch).toHaveBeenCalledTimes(2);
  });

  it('commentaire parti mais relecture ratée : pas d’erreur, donc pas de doublon', async () => {
    let down = false;
    const comment = vi.fn(async () => { down = true; });
    const service = fake({ load: async () => { if (down) throw new Error('réseau'); return post([]); } });
    service.actions.comment = comment;
    view(service);
    fireEvent.click((await screen.findAllByRole('button', { name: /omment/ }))[0]);
    fireEvent.change(await screen.findByLabelText('Commentaire'), { target: { value: 'Bravo' } });
    fireEvent.click(screen.getByRole('button', { name: /Envoyer/ }));
    await act(async () => {}); await act(async () => {});
    expect(comment).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/pas parti|échou|réessaie/i)).not.toBeInTheDocument();
  });

  it('réglage de notification changé pendant une lecture : l’interrupteur ne revient pas en arrière', async () => {
    const on = { ...model, prefs: { requests: true, likes: true, comments: true, motivation: true } };
    const answers: ((m: SocialModel) => void)[] = [];
    let signal = () => {};
    const service = fake({ publish: vi.fn(() => new Promise<void>(() => {})), load: () => new Promise<SocialModel>((r) => { answers.push(r); }), watch: (cb) => { signal = cb; return () => {}; } });
    service.actions.notifPref = async () => {};
    render(<FriendsLive data={DEFAULT_APP_DATA} service={service} accountReady account={(extra) => <div>{extra}</div>} />);
    await act(async () => {}); await act(async () => { answers[0](on); });
    fireEvent.click(screen.getByRole('button', { name: 'Mon compte' }));
    fireEvent.click(screen.getByText('Notifications', { selector: 'span' }).closest('button')!);
    await act(async () => { signal(); });
    const likes = () => screen.getByRole('switch', { name: 'J’aime sur mes séances' });
    fireEvent.click(likes());
    await act(async () => { answers[1](on); });
    expect(likes()).toHaveAttribute('aria-checked', 'false');
  });

  it('une lecture sans réponse ne bloque pas les suivantes', async () => {
    vi.useFakeTimers();
    try {
      let signal = () => {};
      let calls = 0;
      view(fake({ load: () => (++calls === 1 ? new Promise<SocialModel>(() => {}) : Promise.resolve(post([]))), watch: (cb) => { signal = cb; return () => {}; } }));
      await act(() => vi.advanceTimersByTimeAsync(0));
      signal();
      await act(() => vi.advanceTimersByTimeAsync(20_000));
      expect(screen.getByText('Séance de Sam')).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });

  it('une lecture lente ne remplace jamais une plus récente', async () => {
    let signal = () => {};
    const answers: ((m: SocialModel) => void)[] = [];
    view(fake({ publish: vi.fn(() => new Promise<void>(() => {})), load: () => new Promise<SocialModel>((r) => { answers.push(r); }), watch: (cb) => { signal = cb; return () => {}; } }));
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    signal(); signal();
    expect(answers).toHaveLength(1);
    answers[0](model);
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[1](post([]));
    expect(await screen.findByText('Séance de Sam')).toBeInTheDocument();
  });
});

describe('onglet Amis sur la vraie app', () => {
  beforeEach(() => localStorage.clear());
  it('déconnecté : aucune personne inventée', async () => {
    render(<FriendsLive data={DEFAULT_APP_DATA} service={null} invented={false} />);
    expect(screen.getByText(/retrouver tes amis/)).toBeInTheDocument();
    expect(screen.queryByText('Sam')).not.toBeInTheDocument();
  });
});

it('épingles : celles du compte sont publiées, et un changement s’y enregistre', async () => {
  localStorage.clear();
  localStorage.setItem('friends-pins', '["Total SBD"]');
  const service = fake();
  const onChange = vi.fn();
  const session = { id: 's', date: '2026-12-20', workoutTypeId: 'w', workoutTypeName: 'Dos', sets: [
    { exerciseId: 'e', exerciseName: 'Rowing barre', setNumber: 1, reps: 8, weight: 50, completed: true }] } as unknown as AppData['sessions'][number];
  render(<FriendsLive data={{ ...DEFAULT_APP_DATA, sessions: [session], profilePins: ['Dernier record'] }} service={service} withMe meRoot
    myAvatar={{ icon: undefined, color: undefined, onChange }} account={() => null} />);
  await waitFor(() => expect(service.publish).toHaveBeenCalled());
  expect(vi.mocked(service.publish).mock.calls[0][1]).toEqual(['Dernier record']);
  fireEvent.click(await screen.findByRole('button', { name: 'Réglages' }));
  fireEvent.click(await screen.findByRole('button', { name: /Mes épingles/ }));
  const choice = (await screen.findAllByRole('button', { pressed: false }))[0];
  fireEvent.click(choice);
  expect(onChange).toHaveBeenCalledWith({ profilePins: expect.any(Array) });
});
