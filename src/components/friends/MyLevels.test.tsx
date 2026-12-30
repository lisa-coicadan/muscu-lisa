import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import FriendsDemo from './FriendsDemo';
import { DEFAULT_APP_DATA, type AppData, type SetLog } from '@/lib/types';

const s = (exerciseName: string, weight: number): SetLog => ({ exerciseId: exerciseName, exerciseName, setNumber: 1, weight, reps: 1, completed: true });
const data = {
  ...DEFAULT_APP_DATA, gender: 'F', bodyWeightLogs: [{ date: '2026-01-01', weight: 60 }],
  sessions: [{ id: 'a', date: '2026-12-01', workoutTypeId: 'w', workoutTypeName: 'W', startTime: 1, sets: [s('Squat', 110), s('Développé couché', 46)] }],
} as AppData;
const show = (own: AppData, meRoot = true) => {
  render(<FriendsDemo withMe meRoot={meRoot} mine={{ data: own, onUpdate: vi.fn() }} />);
  if (meRoot) fireEvent.click(screen.getByRole('tab', { name: 'Records' }));
};

describe('Moi : mes niveaux', () => {
  it('résumé dans Records, puis la liste d’Élite à Novice, puis la fiche ouverte sur Records ; la flèche revient à la liste', () => {
    show(data);
    fireEvent.click(screen.getByRole('button', { name: 'Mes niveaux, voir tout : 1 Élite, 1 Avancé' }));
    expect(screen.getByRole('heading', { name: 'Mes niveaux' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Élite' })).getByRole('button')).toHaveTextContent('SquatBarre · 1 × 110 kg');
    const bench = within(screen.getByRole('region', { name: 'Avancé' })).getByRole('button');
    expect(bench).toHaveTextContent('Élite à58 kg');
    expect(screen.getByRole('link', { name: 'Official Streetlifting' })).toHaveAttribute('href', 'https://ranking.officialstreetlifting.com');
    fireEvent.click(bench);
    expect(screen.getByRole('heading', { name: 'Développé couché' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab', { name: 'Records' }).pop()).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getAllByRole('button', { name: 'Retour' }).pop()!);
    expect(screen.queryByRole('heading', { name: 'Développé couché' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Mes niveaux' })).toBeInTheDocument();
  });

  it('sexe manquant : le dit ; aucun exercice à niveau : pas de carte', () => {
    show({ ...data, gender: null });
    expect(screen.getByRole('region', { name: 'Mes niveaux' })).toHaveTextContent('Renseigne ton sexe et ton poids');
  });

  it('jamais sur le profil d’un ami ni dans l’onglet Amis', () => {
    show(data, false);
    fireEvent.click(screen.getAllByRole('button', { name: /Alice/ })[0]);
    const tab = screen.queryByRole('tab', { name: 'Records' });
    if (tab) fireEvent.click(tab);
    expect(tab).not.toBeNull();
    expect(screen.queryByText('Mes niveaux')).toBeNull();
  });
});
