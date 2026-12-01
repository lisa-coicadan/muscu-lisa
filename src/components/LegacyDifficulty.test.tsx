import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import LegacyDifficulty from './LegacyDifficulty';

describe('ancienne note de difficulté — correction à la main', () => {
  const montre = (value: number) => {
    const onChange = vi.fn();
    render(<LegacyDifficulty value={value} onChange={onChange} />);
    return onChange;
  };

  it('affiche la note et la baisse ou la monte d’un cran', () => {
    const onChange = montre(8);
    expect(screen.getByText(/difficulté 8\/10/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Baisser l’ancienne note' }));
    expect(onChange).toHaveBeenLastCalledWith(7);
    fireEvent.click(screen.getByRole('button', { name: 'Monter l’ancienne note' }));
    expect(onChange).toHaveBeenLastCalledWith(9);
  });

  it('reste entre 1 et 10', () => {
    montre(10);
    expect(screen.getByRole('button', { name: 'Monter l’ancienne note' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Baisser l’ancienne note' })).toBeEnabled();
  });

  it('se retire', () => {
    const onChange = montre(8);
    fireEvent.click(screen.getByRole('button', { name: 'Retirer l’ancienne note' }));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('n’affiche rien sans ancienne note', () => {
    const { container } = render(<LegacyDifficulty value={undefined} onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
