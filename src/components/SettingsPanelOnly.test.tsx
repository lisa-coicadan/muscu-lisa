import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SettingsPanel from './SettingsPanel';
import { DEFAULT_APP_DATA } from '@/lib/types';

const show = (only?: 'program' | 'advanced') =>
  render(<SettingsPanel data={DEFAULT_APP_DATA} onUpdateData={vi.fn()} onClose={vi.fn()} only={only} />);

describe('réglages en une seule section', () => {
  it('sans choix : les deux sections, comme avant', () => {
    show();
    expect(screen.getByRole('heading', { name: 'Réglages' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Mon programme' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Paramètres avancés' })).toBeInTheDocument();
  });

  it('avancés seuls (onglet Moi) : pas de choix de section, les réglages avancés sont visibles', () => {
    show('advanced');
    expect(screen.getByRole('heading', { name: 'Réglages avancés' })).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.getByText('Profil')).toBeVisible();
  });

  it('programme seul (Séance) : pas de choix de section, les réglages avancés restent cachés', () => {
    show('program');
    expect(screen.getByRole('heading', { name: 'Mon programme' })).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.getByText('Profil')).not.toBeVisible();
    // Le deload fait partie du programme, plus des réglages avancés.
    expect(screen.getAllByText('Semaine de deload')).toHaveLength(1);
    expect(screen.getByText('Semaine de deload')).toBeVisible();
  });

  it('ouvert sur une page précise : elle s’affiche, et sa flèche referme tout', async () => {
    const onClose = vi.fn();
    render(<SettingsPanel data={DEFAULT_APP_DATA} onUpdateData={vi.fn()} onClose={onClose} only="advanced" startSection="goals" />);
    expect(screen.getByRole('button', { name: 'Retour' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retour' }));
    // La page repart vers la droite (200 ms) avant de se fermer.
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
