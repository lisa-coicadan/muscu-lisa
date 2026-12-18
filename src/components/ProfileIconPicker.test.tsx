import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ProfileIconPicker from './ProfileIconPicker';
import ProfileAvatar from './ProfileAvatar';
import { PROFILE_COLORS, PROFILE_ICONS } from '@/lib/profileIcons';

describe('choix de l\'icône de profil', () => {
  it('propose l\'initiale plus les 61 icônes', () => {
    render(<ProfileIconPicker value={null} onChange={() => {}} name="Lisa" />);
    expect(screen.getAllByRole('radio')).toHaveLength(PROFILE_ICONS.length + PROFILE_COLORS.length);
  });
  it('envoie l\'id choisi, puis null pour revenir à l\'initiale', () => {
    const onChange = vi.fn();
    render(<ProfileIconPicker value="flame" onChange={onChange} name="Lisa" />);
    expect(screen.getByRole('radio', { name: 'Flamme' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('radio', { name: 'Ours' }));
    expect(onChange).toHaveBeenLastCalledWith('bear');
    fireEvent.click(screen.getByRole('radio', { name: 'Initiale Blanc' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
  it('l\'avatar montre l\'initiale sans icône ou avec une icône inconnue', () => {
    const { rerender } = render(<ProfileAvatar name="lisa" />);
    expect(screen.getByTestId('profile-avatar')).toHaveTextContent('L');
    rerender(<ProfileAvatar icon="inconnue" name="lisa" />);
    expect(screen.getByTestId('profile-avatar')).toHaveAttribute('data-kind', 'initial');
    rerender(<ProfileAvatar icon="trophy" name="lisa" />);
    expect(screen.getByRole('img', { name: 'Trophée' })).toHaveAttribute('data-kind', 'icon');
  });
  it('choisir une initiale de couleur renvoie null (plus d\'icône) et la couleur', () => {
    const onChange = vi.fn();
    const onColor = vi.fn();
    render(<ProfileIconPicker value={null} onChange={onChange} onColorChange={onColor} color="red" name="Lisa" />);
    expect(screen.getByRole('radio', { name: 'Initiale Rouge' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Initiale Vert' })).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(screen.getByRole('radio', { name: 'Initiale Vert' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(onColor).toHaveBeenLastCalledWith('green');
  });
  it('l\'initiale prend la couleur choisie, blanc par défaut', () => {
    const { rerender } = render(<ProfileAvatar name="lisa" />);
    expect(screen.getByTestId('profile-avatar')).toHaveAttribute('data-color', 'white');
    rerender(<ProfileAvatar name="lisa" color="magenta" />);
    expect(screen.getByTestId('profile-avatar')).toHaveAttribute('data-color', 'magenta');
  });
  it('range les icônes sous des titres neutres', () => {
    render(<ProfileIconPicker value={null} onChange={() => {}} name="Lisa" />);
    for (const nom of ['Muscu', 'Animaux', 'Nourriture', 'Discipline', 'Légende']) {
      expect(screen.getByRole('heading', { name: nom })).toBeInTheDocument();
    }
    expect(screen.queryByText('Farfelu')).toBeNull();
  });
  it('sans pseudo connu, l\'initiale est une silhouette (pas un point d\'interrogation)', () => {
    render(<ProfileAvatar />);
    const a = screen.getByTestId('profile-avatar');
    expect(a.textContent).toBe('');
    expect(a.querySelector('svg')).not.toBeNull();
  });
});
