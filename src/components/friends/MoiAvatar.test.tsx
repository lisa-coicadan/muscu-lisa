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
    expect(onChange).toHaveBeenCalledWith({ profileIcon: '' });
    expect(onChange).toHaveBeenCalledWith({ profileColor: 'red' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('après un retour à l\'initiale, sa couleur est bien cochée dans le choix', () => {
    setup({ icon: '', color: 'red' });
    openPopup();
    expect(screen.getByRole('radio', { name: 'Initiale Rouge' })).toBeChecked();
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

  it('les comptes d\'essai ont une icône, y compris sous les commentaires', () => {
    render(<FriendsDemo withMe myAvatar={{ icon: 'bear', onChange: vi.fn() }} />);
    expect(screen.getAllByRole('img', { name: 'Barre chargée' }).length).toBeGreaterThan(0);
    const list = screen.getAllByRole('list', { name: 'Commentaires' })[0];
    expect(list.querySelector('[role="img"]')).not.toBeNull();
  });

  it('me toucher moi-même mène à l\'onglet Moi', () => {
    const onOpenMe = vi.fn();
    render(<FriendsDemo withMe onOpenMe={onOpenMe} myAvatar={{ icon: 'bear', onChange: vi.fn() }} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Profil de Moi' })[0]);
    expect(onOpenMe).toHaveBeenCalled();
  });

  it('toucher un commentaire ou une personne qui a aimé ouvre son profil', () => {
    render(<FriendsDemo withMe myAvatar={{ icon: 'bear', onChange: vi.fn() }} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Profil de Alice' })[0]);
    expect(screen.getByRole('heading', { name: 'Alice' })).toBeInTheDocument();
  });

  it('l\'icône d\'une personne qui te motive ouvre son profil', () => {
    render(<FriendsDemo withMe myAvatar={{ icon: 'bear', onChange: vi.fn() }} />);
    const banner = screen.getByText(/te motive/).closest('div')!.parentElement!;
    fireEvent.click(banner.querySelector('button[aria-label^="Profil de"]')!);
    expect(screen.getByRole('button', { name: 'Retour' })).toBeInTheDocument();
  });

  it('sur une séance du fil, seule l\'icône ouvre le profil ; le bandeau ouvre la séance', () => {
    render(<FriendsDemo withMe myAvatar={{ icon: 'bear', onChange: vi.fn() }} />);
    fireEvent.click(screen.getByRole('button', { name: /^Raph/ }));
    expect(screen.getByRole('button', { name: 'Retour' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Raph' })).toBeNull();
  });
});
