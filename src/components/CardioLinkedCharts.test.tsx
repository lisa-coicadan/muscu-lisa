import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import StatsTab from './StatsTab';
import { DEFAULT_APP_DATA, type CardioActivityType, type CardioSession } from '@/lib/types';

beforeAll(() => {
  Element.prototype.scrollTo ??= () => {};
  window.scrollTo = () => {};
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});

const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
const outing = (id: string, offset: number, km: number, min: number, activityType: CardioActivityType = 'Course à pied'): CardioSession =>
  ({ id, date: day(offset), activityType, distanceKm: km, durationMinutes: min });
const show = (cardioSessions: CardioSession[]) => {
  render(<StatsTab data={{ ...DEFAULT_APP_DATA, cardioSessions }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Cardio' }));
};
const bars = () => screen.getAllByRole('button', { name: / en .*(moyenne|comparable)$/ });
const points = () => screen.getAllByRole('button', { name: /\/km$/ });
// 6:00 trois fois, puis 5:48 (plus vite), puis 6:20 (moins vite).
const RUNS = [outing('1', 20, 5, 30), outing('2', 16, 5, 30), outing('3', 12, 5, 30), outing('4', 8, 5, 29), outing('5', 2, 6, 38)];

describe('Cardio : distance et durée, liées à l\'allure', () => {
  it('le bout qui dépasse : vert plus vite, orange moins vite ; rien sans 3 sorties avant', () => {
    show(RUNS);
    expect(bars()).toHaveLength(5);
    expect(screen.getAllByTestId('plus-vite')).toHaveLength(1);
    expect(screen.getAllByTestId('moins-vite')).toHaveLength(1);
    expect(screen.getAllByTestId('barre-duree')).toHaveLength(2);
  });

  it('les points de l\'allure ont la couleur de leur barre, étoile comprise', () => {
    show(RUNS);
    const colors = points().map(b => b.querySelector('[data-dot]')?.getAttribute('data-dot'));
    expect(colors).toEqual(['--muted-foreground', '--muted-foreground', '--muted-foreground', '--success', '--warning'].map(v => `hsl(var(${v}))`));
  });

  it('toucher un graphique choisit la même sortie sur l\'autre, avec le détail en bas', () => {
    show(RUNS);
    expect(screen.getByText(/moins vite que la moyenne$/)).toBeInTheDocument();
    fireEvent.click(bars()[3]);
    expect(points().map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false', 'true', 'false']);
    expect(screen.getByText('12 s/km plus vite que la moyenne')).toBeInTheDocument();
    expect(screen.getByText('3 sorties précédentes').parentElement).toHaveTextContent('Allure moyenne6min00/km');
    fireEvent.click(points()[0]);
    expect(bars()[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('il faut 3 sorties avant').parentElement).toHaveTextContent('Allure moyenne—');
  });

  it('les sorties d\'avant la période comptent dans la moyenne, sans être affichées', () => {
    show([outing('a', 60, 5, 30), outing('b', 55, 5, 30), outing('c', 50, 5, 30), outing('d', 1, 5, 29)]);
    expect(bars()).toHaveLength(1);
    expect(screen.getByText('12 s/km plus vite que la moyenne')).toBeInTheDocument();
  });

  it('les sports ne se mélangent pas', () => {
    show([...RUNS, outing('v', 5, 20, 50, 'Vélo')]);
    expect(bars()).toHaveLength(5);
    fireEvent.change(screen.getByLabelText('Activité'), { target: { value: 'Vélo' } });
    expect(bars()).toHaveLength(1);
    expect(screen.queryByText(/vite que la moyenne$/)).not.toBeInTheDocument();
  });

  it('chaque barre est à la même place que son point, à sa vraie date', () => {
    show([...RUNS.slice(0, 4), outing('5', 7, 6, 38)]);
    const lefts = bars().map(b => b.style.left);
    expect(lefts).toEqual(points().map(b => b.style.left));
    const [, , , d, e] = lefts.map(parseFloat);
    expect(e - d).toBeLessThan(10);
  });

  it('« km » et « min » sur le côté ; une seule décimale pour les km, natation en mètres', () => {
    show([outing('1', 5, 8.26, 50)]);
    expect(screen.getByText('km')).toBeInTheDocument();
    expect(screen.getByText('min')).toBeInTheDocument();
    expect(bars()[0]).toHaveTextContent('8,3');
    expect(screen.getByText(/^8,3 km en 50 min$/)).toBeInTheDocument();
    expect(screen.queryByText(/en haut/)).not.toBeInTheDocument();
  });

  it('natation : la distance reste en mètres', () => {
    show([outing('1', 5, 1.25, 30, 'Natation')]);
    expect(screen.getByText('1250 m en 30 min')).toBeInTheDocument();
  });

  it('l\'allure moyenne en pointillé, seulement là où elle existe ; au-dessus = vert, en dessous = orange', () => {
    show(RUNS);
    const usual = screen.getByTestId('habitude').getAttribute('points')!.split(' ').map(p => Number(p.split(',')[1]));
    expect(usual).toHaveLength(2);
    const top = points().slice(3).map(b => parseFloat((b.querySelector('[data-dot]')!.parentElement as HTMLElement).style.top));
    expect(top[0]).toBeLessThan(usual[0]);
    expect(top[1]).toBeGreaterThan(usual[1]);
  });

  it('la moyenne se fait au choix sur les 3 ou 5 sorties précédentes', () => {
    show([...RUNS, outing('6', 1, 5, 29)]);
    expect(screen.getAllByTestId('barre-duree')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: '5 sorties précédentes' }));
    expect(screen.getAllByTestId('barre-duree')).toHaveLength(1);
    expect(screen.getByText('5 sorties précédentes').parentElement).toHaveTextContent('Allure moyenne6min02/km');
  });

  it('la droite est aujourd\'hui : deux semaines sans sortie laissent un espace de deux semaines', () => {
    show([outing('1', 28, 5, 30), outing('2', 14, 5, 30)]);
    // 28 jours affichés : la dernière sortie, il y a 14 jours, est au milieu.
    expect(parseFloat(bars()[1].style.left)).toBeCloseTo(50, 5);
    expect(points()[1].style.left).toBe(bars()[1].style.left);
  });

  it('une seule sortie, faite aujourd\'hui, est à droite', () => {
    show([outing('1', 0, 5, 30)]);
    expect(parseFloat(bars()[0].style.left)).toBe(97);
    expect(points()[0].style.left).toBe(bars()[0].style.left);
  });

  it('sur « Tout », une ancienne sortie sans date ne casse pas la position des autres', () => {
    show([{ ...outing('x', 0, 5, 30), date: '' }, ...RUNS]);
    fireEvent.click(screen.getByRole('button', { name: 'Tout' }));
    expect(bars()).toHaveLength(5);
    expect(bars().every(b => Number.isFinite(parseFloat(b.style.left)))).toBe(true);
  });
});
