import { beforeEach, describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FriendsLive from './FriendsLive';
import { DEFAULT_APP_DATA } from '@/lib/types';
import type { SocialService } from '@/lib/social/service';
import type { SocialModel } from '@/lib/social/model';

const model: SocialModel = {
  me: 'me',
  people: [
    { id: 'me', name: 'Toi', friendCount: 0, relation: 'me', stats: { muscuGoal: 3, cardioGoal: 0, sessions: 0, tonnage: 0, distanceKm: 0, done: [], pins: [] } },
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

describe('onglet Amis sur la vraie app', () => {
  beforeEach(() => localStorage.clear());
  it('déconnecté : aucune personne inventée', async () => {
    render(<FriendsLive data={DEFAULT_APP_DATA} service={null} invented={false} />);
    expect(screen.getByText(/retrouver tes amis/)).toBeInTheDocument();
    expect(screen.queryByText('Sam')).not.toBeInTheDocument();
  });
});
