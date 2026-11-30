import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import StatsTab from './StatsTab';
import { generateDemoData } from '@/lib/demoData';

describe('Stats — le haut d\'abord, les graphiques ensuite', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // Un extrait des données de démo suffit : un an de graphiques est trop lent sous jsdom.
  const renderStats = () => {
    const demo = generateDemoData();
    return render(<StatsTab data={{ ...demo, sessions: demo.sessions.slice(-12) }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
  };

  it('montre les records immédiatement, avec un emplacement à la place des graphiques', () => {
    renderStats();
    expect(screen.getByText('Records Force')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Chargement des graphiques' })).toBeInTheDocument();
    expect(screen.queryByText('Séances par semaine')).not.toBeInTheDocument();
  });

  it('affiche les graphiques juste après le premier affichage', () => {
    renderStats();
    act(() => { vi.advanceTimersByTime(50); });
    expect(screen.queryByRole('status', { name: 'Chargement des graphiques' })).not.toBeInTheDocument();
    expect(screen.getByText('Séances par semaine')).toBeInTheDocument();
    expect(screen.getByText('Tonnage par séance (kg)')).toBeInTheDocument();
  }, 20000);
});
