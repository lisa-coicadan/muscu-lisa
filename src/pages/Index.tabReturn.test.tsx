import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Index from './Index';
import FriendsTab from '@/components/FriendsTab';
import { returnToTabBase } from '@/lib/tabReturn';
import { demoPeople } from '@/lib/adminPeople';
import type { CloudAccountService } from '@/lib/cloudSync/account';
import { DEFAULT_APP_DATA } from '@/lib/types';

const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const query = (name: string | RegExp) => screen.queryByRole('button', { name });

describe('retoucher l’onglet affiché ramène à sa page de base', () => {
  beforeEach(() => {
    localStorage.clear();
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    localStorage.setItem('fitness-tracker-data', JSON.stringify({
      ...DEFAULT_APP_DATA, setupComplete: true,
      workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8 }] }],
    }));
  });

  it('Séance : « Mon programme » se ferme', () => {
    render(<Index />);
    tap('Mon programme');
    expect(query('Fermer les réglages')).toBeInTheDocument();
    tap('Séance');
    expect(query('Fermer les réglages')).not.toBeInTheDocument();
  });

  it('Séance : deux niveaux (Mon programme, Nouveau programme) se ferment en une fois', () => {
    render(<Index />);
    tap('Mon programme');
    tap('Nouveau programme');
    expect(screen.getByRole('region', { name: 'Tu gardes la même structure ?' })).toBeInTheDocument();
    tap('Séance');
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(query('Fermer les réglages')).not.toBeInTheDocument();
  });

  it('un nouveau programme commencé n’est pas perdu sans confirmation', () => {
    render(<Index />);
    tap('Mon programme');
    tap('Nouveau programme');
    tap('Non, je change de découpage');
    const step = screen.getByRole('region').getAttribute('aria-label')!;
    tap('Séance');
    expect(screen.getByRole('dialog')).toHaveTextContent('sans enregistrer');
    tap('Annuler');
    expect(screen.getByRole('region', { name: step })).toBeInTheDocument();
    tap('Séance');
    tap('Oui, quitter sans enregistrer');
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('« Mon programme » modifié : la confirmation s’affiche, rien n’est fermé', () => {
    render(<Index />);
    tap('Mon programme');
    tap('Ajouter une séance');
    // Le champ du nom prend le clavier, qui cache les onglets : on le referme.
    act(() => (document.activeElement as HTMLElement).blur());
    tap('Séance');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(query('Fermer les réglages')).toBeInTheDocument();
    // Retoucher encore ne force pas le passage.
    tap('Séance');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(query('Fermer les réglages')).toBeInTheDocument();
  });

  it('séance en cours : retoucher Séance ne la quitte pas et ne demande rien', () => {
    render(<Index />);
    tap(/Démarrer la séance/);
    expect(query('Quitter la séance')).toBeInTheDocument();
    tap('Séance');
    expect(query('Quitter la séance')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Moi : une page de réglage se ferme, et une page de Séance masquée n’est pas touchée', () => {
    render(<Index />);
    tap('Mon programme');
    tap('Moi');
    if (!query('Objectifs')) tap('Réglages');
    tap('Objectifs');
    expect(screen.getByRole('region', { name: 'Réglage' })).toBeInTheDocument();
    tap('Moi');
    expect(screen.queryByRole('region', { name: 'Réglage' })).not.toBeInTheDocument();
    expect(query('Objectifs')).not.toBeInTheDocument();
    tap('Séance');
    expect(query('Fermer les réglages')).toBeInTheDocument();
  });

  it.each(['Calendrier', 'Stats', 'Séance', 'Amis'])('un réglage ouvert depuis Moi se ferme en passant à %s', (tab) => {
    render(<Index />);
    tap('Moi');
    if (!query('Objectifs')) tap('Réglages');
    tap('Objectifs');
    expect(screen.getByRole('region', { name: 'Réglage' })).toBeInTheDocument();
    tap(tab);
    expect(screen.queryByRole('region', { name: 'Réglage' })).not.toBeInTheDocument();
    tap('Moi');
    expect(screen.queryByRole('region', { name: 'Réglage' })).not.toBeInTheDocument();
  });

  it('Moi > Réglages > Espace admin > une personne : tout se ferme en une fois', async () => {
    const service = {
      getSession: async () => ({ userId: 'u1', email: 'moi@ex.fr' }),
      onSessionChange: () => () => {},
      getProfile: async () => ({ ok: true, value: { pseudo: 'Moi', importCompletedAt: '2026-01-01T10:00:00Z', lastSyncAt: null, consentVersion: '1' } }),
      lastSuccessfulSyncAt: () => null,
      isAdmin: async () => true,
      adminListUsers: async () => ({ ok: true, value: [] }),
      adminPeople: async () => ({ ok: true, value: { today: '2026-12-20', people: demoPeople('2026-12-20') } }),
    } as unknown as CloudAccountService;
    render(<FriendsTab me withMe data={DEFAULT_APP_DATA} service={service} />);
    tap('Réglages');
    fireEvent.click(await screen.findByRole('button', { name: 'Espace admin' }));
    fireEvent.click(within(await screen.findByRole('region', { name: 'Personnes' })).getByRole('button', { name: /Théo/ }));
    expect(screen.getByRole('region', { name: /Fiche de Théo/ })).toBeInTheDocument();
    act(() => returnToTabBase());
    await waitFor(() => expect(query('Retour')).not.toBeInTheDocument());
    expect(query('Réglages')).toBeInTheDocument();
  });
});
