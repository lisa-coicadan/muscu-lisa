import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import StatsTab from './StatsTab';
import { generateDemoData } from '@/lib/demoData';
import { DEFAULT_APP_DATA } from '@/lib/types';

beforeAll(() => {
  Element.prototype.scrollTo ??= () => {};
  window.scrollTo = () => {};
});

const demoStats = (mode?: 'simple') => {
  const demo = generateDemoData();
  const data = { ...demo, sessions: demo.sessions.slice(-12), experienceMode: mode };
  return render(<StatsTab data={data} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
};
beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));

const tabs = () => screen.getAllByRole('tab').map(t => t.textContent);
const openTab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));

describe('Stats — résumé et onglets', () => {
  it('mode Complet : quatre onglets, Force ouvert, résumé et records visibles', () => {
    demoStats();
    expect(tabs()).toEqual(['Force', 'Volume', 'Cardio', 'Régularité']);
    expect(screen.getByText('Séances muscu')).toBeInTheDocument();
    expect(screen.getByText('Séances cardio')).toBeInTheDocument();
    expect(screen.getByText('Nouveaux records')).toBeInTheDocument();
    expect(screen.getByText('Records Force')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Période' })).not.toBeInTheDocument();
    // Le « +1RM » est dans la ligne dépliée de chaque mouvement.
    fireEvent.click(screen.getAllByRole('button', { name: /^Squat/, expanded: false })[0]);
    expect(screen.getByRole('button', { name: 'Ajouter un vrai 1RM pour Squat' })).toBeInTheDocument();
  });

  it('chaque case du résumé se déplie sur ce qu\'elle compte', () => {
    demoStats();
    const records = screen.getByRole('button', { name: /Nouveaux records/ });
    const count = Number(records.textContent!.match(/\+(\d+?)30 derniers/)?.[1] ?? 0);
    fireEvent.click(records);
    expect(records).toHaveAttribute('aria-expanded', 'true');
    const list = screen.getByRole('region', { name: "En un coup d'œil" }).querySelectorAll('li');
    expect(list.length).toBe(Math.max(count, 1));
    fireEvent.click(screen.getByRole('button', { name: /Séances muscu/ }));
    expect(records).toHaveAttribute('aria-expanded', 'false');
  });

  it('mode Simple : trois onglets, sans Force', () => {
    demoStats('simple');
    expect(tabs()).toEqual(['Volume', 'Cardio', 'Régularité']);
    expect(screen.queryByText('Records Force')).not.toBeInTheDocument();
  });

  it('la période vaut 1 semaine par défaut et suit d\'un onglet à l\'autre', () => {
    demoStats();
    openTab('Volume');
    const period = screen.getByRole('combobox', { name: 'Période' });
    expect(period).toHaveValue('week');
    fireEvent.change(period, { target: { value: 'all' } });
    openTab('Cardio');
    expect(screen.getByRole('combobox', { name: 'Période' })).toHaveValue('all');
  });

  it('touche une barre de tonnage puis « Voir » ouvre la séance', () => {
    demoStats();
    openTab('Volume');
    fireEvent.change(screen.getByRole('combobox', { name: 'Période' }), { target: { value: 'all' } });
    fireEvent.click(screen.getAllByRole('button', { name: / : .* kg/ })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Voir' }));
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  }, 20000);

  it('dit qu\'il n\'y a pas de données au lieu d\'afficher zéro', () => {
    render(<StatsTab data={DEFAULT_APP_DATA} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    openTab('Volume');
    expect(screen.getAllByText(/pas encore de données comparables/i).length).toBeGreaterThanOrEqual(2);
    openTab('Cardio');
    expect(screen.getByText('non renseignée')).toBeInTheDocument();
    expect(screen.getByText('non comparable')).toBeInTheDocument();
  });

  it('garde le temps d\'entraînement dans Régularité', () => {
    demoStats();
    openTab('Régularité');
    fireEvent.click(screen.getByRole('button', { name: /Temps d'entraînement/ }));
    expect(screen.getByText('Séances par semaine')).toBeInTheDocument();
    expect(screen.getByText('Temps d\'entraînement mensuel')).toBeInTheDocument();
  });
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
    expect(screen.getByText('87.5 kg', { selector: 'strong' }).className).toContain('text-success');
  });
});
