import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import LevelUpSparks, { SPARKS_MS } from './LevelUpSparks';
import summarySource from './SessionSummary.tsx?raw';

describe('LevelUpSparks — célébration d\'un nouveau niveau', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('affiche 14 éclats autour de son contenu', () => {
    const { container } = render(<LevelUpSparks><p>Nouveau niveau !</p></LevelUpSparks>);
    expect(screen.getByText('Nouveau niveau !')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-spark]')).toHaveLength(14);
    expect(container.querySelector('.animate-level-pop')).not.toBeNull();
  });

  it('ne joue qu\'une fois : éclats et rebond sont retirés, le contenu reste', () => {
    const { container } = render(<LevelUpSparks><p>Nouveau niveau !</p></LevelUpSparks>);
    act(() => { vi.advanceTimersByTime(SPARKS_MS); });
    expect(container.querySelectorAll('[data-spark]')).toHaveLength(0);
    expect(container.querySelector('.animate-level-pop')).toBeNull();
    expect(screen.getByText('Nouveau niveau !')).toBeInTheDocument();
  });

  it("est utilisée par l'écran de fin de séance, jamais en relecture d'une ancienne séance", () => {
    expect(summarySource).toMatch(/!readOnly && !simple && levelUps\.length > 0 && \(\s*<LevelUpSparks>/);
  });
});
