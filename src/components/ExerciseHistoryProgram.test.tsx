import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ExerciseHistory from './ExerciseHistory';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const data = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [{
    id: 'push', name: 'Push', color: '189 94% 55%',
    exercises: [
      { id: 'b', name: 'Développé couché', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 5, currentWeek: 2 } },
      { id: 'c', name: 'Curl pupitre', sets: 3, reps: 10 },
    ],
  }],
} as AppData;

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => vi.unstubAllGlobals());

const show = (exerciseName: string) =>
  render(<ExerciseHistory exerciseName={exerciseName} data={data} onUpdateData={vi.fn()} onClose={vi.fn()} />);
const card = () => screen.getByRole('region', { name: 'Programme, Développé couché, Push' });
const unfold = () => fireEvent.click(within(card()).getByRole('button', { expanded: false }));
const menu = () => within(card()).getByRole('button', { name: 'Semaine affichée' });
// Le pop-up est hors de la carte : on le cherche dans la page.
const options = () => within(screen.getByRole('dialog')).getAllByRole('button');
const blocks = () => [...card().querySelectorAll('[data-program-block]')].map(b => b.textContent);
const isCurrent = () => card().querySelector('[aria-current="true"]') !== null;

describe('Historique — programme associé', () => {
  it('est replié par défaut, avec la semaine en cours et le Training Max en évidence', () => {
    show('Développé couché');
    expect(within(card()).getByText('5/3/1 · Cycle 5 · Semaine 2')).toBeInTheDocument();
    expect(within(card()).getByText('100 kg')).toHaveClass('text-xl', 'font-bold', 'text-primary');
    expect(blocks()).toEqual([]);
    expect(within(card()).queryByRole('button', { name: 'Semaine affichée' })).not.toBeInTheDocument();
  });

  it('déplié, ne montre que la semaine en cours', () => {
    show('Développé couché');
    unfold();
    expect(blocks()).toEqual(['70 kg× 370 %', '80 kg× 380 %', '90 kg× 3+90 %']);
    expect(menu()).toHaveTextContent('Semaine 2');
    expect(isCurrent()).toBe(true);
  });

  it('range les trois séries sur une rangée, en gris : seuls le Training Max et les reps sont en magenta', () => {
    show('Développé couché');
    unfold();
    expect(card().querySelector('[data-program-block]')!.parentElement).toHaveClass('grid-cols-3');
    expect([...card().querySelectorAll('.text-primary')].map(e => e.textContent)).toEqual(['100 kg', '3', '3', '3+']);
    card().querySelectorAll('[data-program-block]').forEach(b => expect(b.className).not.toMatch(/primary/));
    card().querySelectorAll('[data-program-block] strong').forEach(reps => expect(reps).toHaveClass('text-lg', 'font-bold'));
  });

  it('garde les reps en magenta sur les autres semaines', () => {
    show('Développé couché');
    unfold();
    fireEvent.click(menu());
    fireEvent.click(options()[0]);
    card().querySelectorAll('[data-program-block] strong').forEach(reps => expect(reps).toHaveClass('text-lg', 'text-primary'));
  });

  it('montre une autre semaine par le menu déroulant, sans la marquer comme en cours', () => {
    show('Développé couché');
    unfold();
    fireEvent.click(menu());
    expect(options().map(o => o.textContent)).toEqual(['Semaine 1', 'Semaine 2en cours', 'Semaine 3', 'Deload']);
    fireEvent.click(options()[0]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(menu()).toHaveTextContent('Semaine 1');
    expect(blocks()).toEqual(['65 kg× 565 %', '75 kg× 575 %', '85 kg× 5+85 %']);
    expect(isCurrent()).toBe(false);
  });

  it('se replie d’un second toucher', () => {
    show('Développé couché');
    unfold();
    fireEvent.click(within(card()).getByRole('button', { expanded: true }));
    expect(blocks()).toEqual([]);
  });

  it('n’ajoute rien à un exercice sans programme', () => {
    show('Curl pupitre');
    expect(screen.queryByRole('region', { name: /^Programme/ })).not.toBeInTheDocument();
  });

  it('ouvert en séance, situe la semaine de la séance, deload en attente compris', () => {
    const pending = { ...data, deload: { active: { type: 'both' as const, intensity: 'medium' as const, pendingWorkoutTypeIds: ['push'], acceptedAt: '2026-11-29' } } };
    render(<WorkoutTab data={pending} onSaveSession={vi.fn()} onUpdateData={vi.fn()} selectedDate="2026-11-30" />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    fireEvent.click(screen.getByRole('heading', { name: 'Développé couché' }).closest('button')!);
    unfold();
    expect(menu()).toHaveTextContent('Deload');
    expect(isCurrent()).toBe(true);
  });
});
