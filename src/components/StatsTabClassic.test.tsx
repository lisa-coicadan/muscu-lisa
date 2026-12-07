import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import StatsTab from './StatsTabClassic';
import { generateDemoData } from '@/lib/demoData';
import { DEFAULT_APP_DATA } from '@/lib/types';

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
    // La note de séance n'a plus de courbe : l'effort se lit avec la charge, dans l'historique.
    expect(screen.queryByText(/Ressenti des séances/)).not.toBeInTheDocument();
  }, 20000);
});

describe('Stats — le vrai 1RM se lit comme le reste de l\'app', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
  afterEach(() => vi.unstubAllGlobals());

  const vrai = (exerciseName: string, weight: number) => ({ id: exerciseName, date: '2026-09-01', exerciseName, weight });

  it('compte à partir du poids du corps pour tractions, dips et muscle up', () => {
    render(<StatsTab
      data={{
        ...DEFAULT_APP_DATA,
        // Pesée ultérieure plus lourde : c'est celle du jour du test qui compte.
        bodyWeightLogs: [{ date: '2026-08-01', weight: 61.5 }, { date: '2026-10-01', weight: 70 }],
        forceExercises: ['Squat', 'Tractions lestées', 'Muscle up'],
        trueOneRepMaxes: [vrai('Squat', 87.5), vrai('Tractions lestées', 72.7), vrai('Muscle up', 51.5)],
      }}
      onUpdateSession={vi.fn()}
      onUpdateData={vi.fn()}
    />);
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Vrai 1RM : 87.5 kg')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Vrai 1RM : pdc +11.2 kg')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Vrai 1RM : pdc -10 kg')).toBeInTheDocument();
    // Le vrai 1RM est en vert ; le libellé reste gris.
    expect(screen.getByText('87.5 kg').className).toContain('text-success');
  });
});
