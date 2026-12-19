import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import FriendsDemo from './FriendsDemo';

const setup = (extra: { icon?: string; color?: string } = {}) => {
  const onChange = vi.fn();
  render(<FriendsDemo withMe meRoot myAvatar={{ ...extra, onChange }} />);
  return onChange;
};
const openPopup = () => fireEvent.click(screen.getByRole('button', { name: 'Changer mon icône de profil' }));

describe('onglet Moi : icône de profil', () => {
  it('l\'image a un petit stylo ; la toucher ouvre un pop-up central, sans changer de page', () => {
    setup();
    const btn = screen.getByRole('button', { name: 'Changer mon icône de profil' });
    expect(btn.querySelector('svg.lucide-pencil')).not.toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(btn);
    expect(screen.getByRole('dialog', { name: 'Mon icône' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Moi' })).toBeInTheDocument();
  });

  it('toucher une icône l\'enregistre et ferme le pop-up tout seul, sans valider', async () => {
    const onChange = setup();
    openPopup();
    fireEvent.click(screen.getByRole('radio', { name: 'Ours' }));
    expect(onChange).toHaveBeenLastCalledWith({ profileIcon: 'bear' });
    expect(screen.getByRole('dialog')).toHaveClass('avatar-card-out');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('une initiale en couleur efface l\'icône, garde la couleur et ferme', async () => {
    const onChange = setup({ icon: 'bear' });
    openPopup();
    fireEvent.click(screen.getByRole('radio', { name: 'Initiale Rouge' }));
    expect(onChange).toHaveBeenCalledWith({ profileIcon: undefined });
    expect(onChange).toHaveBeenCalledWith({ profileColor: 'red' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('la croix et Échap ferment sans rien changer', async () => {
    const onChange = setup();
    openPopup();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    openPopup();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('sans myAvatar (Amis, démo) : pas de stylo, l\'initiale reste simple', () => {
    render(<FriendsDemo withMe meRoot />);
    expect(screen.queryByRole('button', { name: 'Changer mon icône de profil' })).toBeNull();
  });

  it('mon icône remplace l\'initiale partout où mon nom apparaît, et ouvre mon profil', () => {
    render(<FriendsDemo withMe myAvatar={{ icon: 'bear', onChange: vi.fn() }} />);
    const mine = screen.getAllByRole('img', { name: 'Ours' });
    expect(mine.length).toBeGreaterThan(0);
    fireEvent.click(mine[0].closest('button')!);
    expect(screen.getByRole('button', { name: 'Retour' })).toBeInTheDocument();
  });
});
