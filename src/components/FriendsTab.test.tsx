import { FRIENDS_SEE, TEAM_SEES } from '@/lib/cloudSync/account';
import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import FriendsTab from './FriendsTab';
import { DEFAULT_APP_DATA } from '@/lib/types';
import { demoPeople } from '@/lib/adminPeople';
import type { CloudAccountService } from '@/lib/cloudSync/account';

const svc = { getSession: async () => null, onSessionChange: () => () => {} } as unknown as CloudAccountService;

describe('onglet Amis', () => {
  it('icône « Mon compte » en haut à droite ; la page « Mon compte » propose de se connecter et, une fois le compte supprimé, d’en créer un', async () => {
    render(<FriendsTab data={DEFAULT_APP_DATA} service={svc} />);
    expect(screen.queryByRole('button', { name: /J’ai déjà un compte/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mon compte' }));
    expect(await screen.findByRole('button', { name: /J’ai déjà un compte/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Créer mon compte/ })).toBeInTheDocument();
  });

  it('affiche les fonctions Amis actives en production', () => {
    render(<FriendsTab data={DEFAULT_APP_DATA} service={svc} channel="prod" />);
    expect(screen.getByText('Connecte-toi dans « Mon compte » pour retrouver tes amis.')).toBeInTheDocument();
    expect(screen.queryByText('À venir : mise à jour en cours…')).not.toBeInTheDocument();
  });

  it('le bouton Mon compte reste dans l’en-tête de l’onglet Amis', () => {
    render(<FriendsTab data={DEFAULT_APP_DATA} service={svc} />);
    expect(screen.getByRole('button', { name: 'Mon compte' }).parentElement).toHaveClass('flex', 'items-center', 'gap-2');
  });

  it('les fonctions Amis actives en production ne reviennent pas à « à venir » si le compte est indisponible', () => {
    render(<FriendsTab data={DEFAULT_APP_DATA} available={false} channel="prod" />);
    expect(screen.getByText('Connecte-toi dans « Mon compte » pour retrouver tes amis.')).toBeInTheDocument();
  });
});

describe('onglet Amis, pages secondaires du compte', () => {
  it('la flèche revient à « Mon compte » (pas à Amis), puis ferme la feuille', async () => {
    const connected = {
      getSession: async () => ({ userId: 'u1', email: 'moi@ex.fr' }),
      onSessionChange: () => () => {},
      getProfile: async () => ({ ok: true, value: { pseudo: 'Moi', importCompletedAt: '2026-01-01T10:00:00Z', lastSyncAt: null, consentVersion: '1' } }),
      lastSuccessfulSyncAt: () => null,
      isAdmin: async () => false,
    } as unknown as CloudAccountService;
    render(<FriendsTab data={DEFAULT_APP_DATA} service={connected} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mon compte' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mes données personnelles' }));
    expect(screen.getByText('Tes données personnelles')).toBeInTheDocument();
    // Le contenu de la page : ce que voient l'équipe et les amis, et le compte qui fait référence.
    expect(screen.getByText(`${TEAM_SEES} ${FRIENDS_SEE}`)).toBeInTheDocument();
    expect(screen.getByText(/Ton compte fait référence/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Retour' })[0]);
    // La page repart d'abord vers la droite (200 ms), puis « Mon compte » revient.
    expect(await screen.findByRole('button', { name: 'Supprimer mon compte' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retour' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Supprimer mon compte' })).not.toBeInTheDocument());
  });

  it('balayage depuis une page du compte : elle glisse jusqu’au bout puis « Mon compte » apparaît, sans rebond', async () => {
    const connected = {
      getSession: async () => ({ userId: 'u1', email: 'moi@ex.fr' }),
      onSessionChange: () => () => {},
      getProfile: async () => ({ ok: true, value: { pseudo: 'Moi', importCompletedAt: '2026-01-01T10:00:00Z', lastSyncAt: null, consentVersion: '1' } }),
      lastSuccessfulSyncAt: () => null,
      isAdmin: async () => false,
    } as unknown as CloudAccountService;
    render(<FriendsTab data={DEFAULT_APP_DATA} service={connected} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mon compte' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mes données personnelles' }));
    const panel = screen.getByText('Tes données personnelles').closest('.fixed') as HTMLElement;
    const at = (x: number) => ({ touches: [{ clientX: x, clientY: 200 }], changedTouches: [{ clientX: x, clientY: 200 }] });
    fireEvent.touchStart(panel, at(5));
    fireEvent.touchMove(panel, at(100));
    fireEvent.touchMove(panel, at(320));
    fireEvent.touchEnd(panel, at(320));
    // La page continue vers la droite au lieu de revenir en arrière.
    expect(panel.style.transform).toBe(`translateX(${window.innerWidth}px)`);
    expect(await screen.findByRole('button', { name: 'Supprimer mon compte' })).toBeInTheDocument();
    expect(panel.style.transform).toBe('');
    expect(panel.style.transition).toBe('none');
  });
});

describe('espace admin, fiche d’une personne', () => {
  const admin = {
    getSession: async () => ({ userId: 'u1', email: 'moi@ex.fr' }),
    onSessionChange: () => () => {},
    getProfile: async () => ({ ok: true, value: { pseudo: 'Moi', importCompletedAt: '2026-01-01T10:00:00Z', lastSyncAt: null, consentVersion: '1' } }),
    lastSuccessfulSyncAt: () => null,
    isAdmin: async () => true,
    adminListUsers: async () => ({ ok: true, value: [] }),
    adminPeople: async () => ({ ok: true, value: { today: '2026-12-20', people: demoPeople('2026-12-20') } }),
  } as unknown as CloudAccountService;

  it.each(['balayage', 'flèche', '‹ Tout le monde'])('%s : retour à la liste, là où on avait touché, sans quitter l’espace admin', async (how) => {
    render(<FriendsTab data={DEFAULT_APP_DATA} service={admin} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mon compte' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Espace admin' }));
    const list = await screen.findByRole('region', { name: 'Personnes' });
    const panel = list.closest('.fixed') as HTMLElement;
    const swipe = () => {
      const at = (x: number) => ({ touches: [{ clientX: x, clientY: 200 }], changedTouches: [{ clientX: x, clientY: 200 }] });
      fireEvent.touchStart(panel, at(5)); fireEvent.touchMove(panel, at(100)); fireEvent.touchMove(panel, at(320)); fireEvent.touchEnd(panel, at(320));
    };
    fireEvent.change(screen.getByLabelText('Statut'), { target: { value: 'regulier' } });
    panel.scrollTop = 640;
    fireEvent.click(within(list).getByRole('button', { name: /Théo/ }));
    expect(screen.getByRole('region', { name: /Fiche de Théo/ })).toBeInTheDocument();
    expect(panel.scrollTop).toBe(0); // la fiche s'ouvre en haut
    if (how === 'balayage') swipe();
    else fireEvent.click(screen.getByRole('button', { name: how === 'flèche' ? 'Retour' : how }));
    await waitFor(() => expect(screen.queryByRole('region', { name: /Fiche de Théo/ })).not.toBeInTheDocument());
    expect(screen.getByRole('region', { name: 'Personnes' })).toBeInTheDocument();
    expect(screen.getByLabelText('Statut')).toHaveValue('regulier'); // les filtres restent
    expect(panel.scrollTop).toBe(640);
    // De la liste, un second balayage quitte l'espace admin, comme avant.
    swipe();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Personnes' })).not.toBeInTheDocument());
    expect(await screen.findByRole('button', { name: 'Espace admin' })).toBeInTheDocument();
  });
});
