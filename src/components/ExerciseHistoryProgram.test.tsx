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
  // Sans séance, la fiche n'affiche qu'un message : il faut un historique pour voir le programme.
  sessions: [{
    id: 's1', date: '2026-09-01', workoutTypeId: 'push', workoutTypeName: 'Push', startTime: 1788278400000,
    sets: [
      { exerciseId: 'b', exerciseName: 'Développé couché', setNumber: 1, weight: 50, reps: 5, completed: true },
      { exerciseId: 'c', exerciseName: 'Curl pupitre', setNumber: 1, weight: 20, reps: 10, completed: true },
    ],
  }],
} as AppData;

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => vi.unstubAllGlobals());

const show = (exerciseName: string) => {
  render(<ExerciseHistory exerciseName={exerciseName} data={data} onUpdateData={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Progression' }));
};
const card = () => screen.getByRole('region', { name: 'Programme, Développé couché, Push' });
const unfold = () => fireEvent.click(within(card()).getByRole('button', { expanded: false }));
const menu = () => within(card()).getByRole('button', { name: 'Semaine affichée' });
// Le pop-up est hors de la carte : on le cherche dans la page.
const options = () => within(screen.getByRole('dialog')).getAllByRole('button');
const blocks = () => [...card().querySelectorAll('[data-program-block]')].map(b => b.textContent);
const isCurrent = () => card().querySelector('[aria-current="true"]') !== null;

describe('Historique — programme associé', () => {
  it('est une ligne repliée par défaut, avec la semaine en cours et le Training Max, sans magenta', () => {
    show('Développé couché');
    expect(within(card()).getByText('· 5/3/1 · Cycle 5 · Semaine 2')).toBeInTheDocument();
    expect(within(card()).getByText('TM 100 kg')).toHaveClass('font-bold', 'text-foreground');
    expect(card().innerHTML).not.toMatch(/text-primary/);
    expect(blocks()).toEqual([]);
    expect(within(card()).queryByRole('button', { name: 'Semaine affichée' })).not.toBeInTheDocument();
  });

  it('déplié, ne montre que la semaine en cours, une ligne par série avec ses reps écrites', () => {
    show('Développé couché');
    unfold();
    expect(blocks()).toEqual(['170kg3 reps70 %', '280kg3 reps80 %', '390kg3+ repsau max90 %']);
    expect(menu()).toHaveTextContent('Semaine 2');
    expect(isCurrent()).toBe(true);
  });

  it('pose le contenu déplié dans un encadré gris clair, en lignes plutôt qu’en cases', () => {
    show('Développé couché');
    unfold();
    const box = card().querySelector('[data-program-block]')!.parentElement!.parentElement!;
    expect(box.className).toMatch(/bg-white\/\[0\.05\]/);
    expect(box.className).toMatch(/border/);
    expect(card().querySelector('[data-program-block]')!.parentElement).not.toHaveClass('grid-cols-3');
    card().querySelectorAll('[data-program-block]').forEach(b => expect(b.className).not.toMatch(/bg-secondary|primary/));
  });

  it('le poids est le seul élément en gras de chaque ligne, et « au max » est en jaune', () => {
    show('Développé couché');
    unfold();
    const rows = [...card().querySelectorAll('[data-program-block]')];
    rows.forEach(row => expect(row.querySelectorAll('.font-bold')).toHaveLength(1));
    expect(within(card()).getByText('au max')).toHaveClass('text-warning');
  });

  it('montre une autre semaine par le menu déroulant, sans la marquer comme en cours', () => {
    show('Développé couché');
    unfold();
    fireEvent.click(menu());
    expect(options().map(o => o.textContent)).toEqual(['Semaine 1', 'Semaine 2en cours', 'Semaine 3', 'Deload']);
    fireEvent.click(options()[0]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(menu()).toHaveTextContent('Semaine 1');
    expect(blocks()).toEqual(['165kg5 reps65 %', '275kg5 reps75 %', '385kg5+ repsau max85 %']);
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
    const pending = { ...data, deload: { active: { type: 'both' as const, intensity: 'medium' as const, pendingWorkoutTypeIds: ['push'], acceptedAt: new Date().toISOString().slice(0, 10) } } };
    render(<WorkoutTab data={pending} onSaveSession={vi.fn()} onUpdateData={vi.fn()} selectedDate="2026-11-30" />);
    screen.getAllByRole('button', { expanded: false }).slice(0, 1).forEach(row => fireEvent.click(row)); // date passée : tout est replié
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Historique de Développé couché' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Progression' }));
    unfold();
    expect(menu()).toHaveTextContent('Deload');
    expect(isCurrent()).toBe(true);
  });
});

describe('Historique — cycles du programme 5/3/1', () => {
  const cycleMenu = () => within(card()).getByRole('button', { name: 'Cycle affiché' });
  const pick = (name: RegExp) => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));

  it('propose les cycles passés, celui en cours et les trois suivants', () => {
    show('Développé couché');
    unfold();
    expect(cycleMenu()).toHaveTextContent('Cycle 5');
    fireEvent.click(cycleMenu());
    expect(options().map(b => b.textContent)).toEqual([
      'Cycle 1', 'Cycle 2', 'Cycle 3', 'Cycle 4', 'Cycle 5en cours', 'Cycle 6à venir', 'Cycle 7à venir', 'Cycle 8à venir',
    ]);
  });

  it('montre les charges d’un cycle passé avec son Training Max estimé, sans « en cours »', () => {
    show('Développé couché');
    unfold();
    fireEvent.click(cycleMenu());
    pick(/^Cycle 3/);
    expect(card()).toHaveTextContent('TM 95 kg · estimé');
    // Semaine 2 (celle du cycle en cours), TM 95 : 70 % = 66,5 → 67.5 kg au pas de 2,5.
    expect(blocks()[0]).toContain('67.5');
    expect(isCurrent()).toBe(false);
    expect(within(card()).queryByText('en cours')).not.toBeInTheDocument();
  });

  it('grise un cycle à venir et le dit prévision', () => {
    show('Développé couché');
    unfold();
    fireEvent.click(cycleMenu());
    pick(/^Cycle 7/);
    expect(card()).toHaveTextContent('TM 105 kg · prévision');
    expect(card().querySelector('ul')!.className).toContain('opacity-50');
  });

  it('revient au cycle en cours avec sa semaine marquée', () => {
    show('Développé couché');
    unfold();
    fireEvent.click(cycleMenu());
    pick(/^Cycle 2/);
    fireEvent.click(cycleMenu());
    pick(/^Cycle 5/);
    expect(isCurrent()).toBe(true);
    expect(within(card()).getByText('en cours')).toBeInTheDocument();
  });

  it('note en magenta, dans les menus, le cycle et la semaine en cours', () => {
    show('Développé couché');
    unfold();
    fireEvent.click(cycleMenu());
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('button', { name: /^Cycle 5/ })).toHaveClass('text-primary');
    expect(dialog.getByText('en cours')).toHaveClass('text-primary');
    expect(dialog.getByRole('button', { name: /^Cycle 4/ })).not.toHaveClass('text-primary');
    dialog.getAllByText('à venir').forEach(note => expect(note).not.toHaveClass('text-primary'));
    pick(/^Cycle 5/);
    fireEvent.click(menu());
    const weeks = within(screen.getByRole('dialog'));
    expect(weeks.getByRole('button', { name: /^Semaine 2/ })).toHaveClass('text-primary');
    expect(weeks.getByRole('button', { name: /^Semaine 1/ })).not.toHaveClass('text-primary');
  });

  it('colore le haut des menus : rose pour le cycle et la semaine en cours, bleu sinon', () => {
    show('Développé couché');
    unfold();
    expect(cycleMenu()).toHaveClass('text-primary');
    expect(menu()).toHaveClass('text-primary');
    fireEvent.click(cycleMenu());
    pick(/^Cycle 3/);
    expect(cycleMenu()).toHaveClass('text-accent-blue');
    expect(cycleMenu()).not.toHaveClass('text-primary');
    // Dans un autre cycle, aucune semaine n'est « en cours » : même la semaine 2 reste bleue.
    expect(menu()).toHaveClass('text-accent-blue');
    fireEvent.click(cycleMenu());
    pick(/^Cycle 5/);
    fireEvent.click(menu());
    pick(/^Semaine 1/);
    expect(menu()).toHaveClass('text-accent-blue');
    fireEvent.click(menu());
    pick(/^Semaine 2/);
    expect(menu()).toHaveClass('text-primary');
  });
});
