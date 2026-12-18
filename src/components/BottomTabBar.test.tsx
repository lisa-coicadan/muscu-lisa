import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import BottomTabBar from './BottomTabBar';

describe('BottomTabBar', () => {
  it('affiche les 4 onglets dans l’ordre Calendrier, Séance, Stats, Amis', () => {
    render(<BottomTabBar activeTab={1} onTabChange={() => {}} />);
    const labels = screen.getAllByRole('button').map((b) => b.textContent);
    expect(labels).toEqual(['Calendrier', 'Séance', 'Stats', 'Amis']);
  });

  it('version d’essai : Séance au milieu, et un cinquième onglet Moi qui renvoie l’index 4', () => {
    const onTabChange = vi.fn();
    render(<BottomTabBar activeTab={1} onTabChange={onTabChange} withMe />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Calendrier', 'Stats', 'Séance', 'Amis', 'Moi']);
    fireEvent.click(screen.getByText('Moi'));
    expect(onTabChange).toHaveBeenCalledWith(4);
    fireEvent.click(screen.getByText('Séance'));
    expect(onTabChange).toHaveBeenLastCalledWith(1);
    fireEvent.click(screen.getByText('Stats'));
    expect(onTabChange).toHaveBeenLastCalledWith(2);
  });

  it('Séance reste magenta même quand elle n’est pas active', () => {
    render(<BottomTabBar activeTab={0} onTabChange={() => {}} />);
    expect(screen.getByText('Séance').className).toContain('text-primary');
    expect(screen.getByText('Stats').className).toContain('text-tab-inactive');
  });

  it('un onglet actif autre que Séance s’allume en cyan', () => {
    render(<BottomTabBar activeTab={3} onTabChange={() => {}} />);
    expect(screen.getByText('Amis').className).toContain('text-accent-blue');
  });

  it('cliquer sur Amis renvoie l’index 3', () => {
    const onTabChange = vi.fn();
    render(<BottomTabBar activeTab={1} onTabChange={onTabChange} />);
    fireEvent.click(screen.getByText('Amis'));
    expect(onTabChange).toHaveBeenCalledWith(3);
  });
});
