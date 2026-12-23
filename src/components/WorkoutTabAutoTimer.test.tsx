import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';

const start = (method: 'cluster' | 'emom') => {
  const ex = { id: 'a', name: 'Face pull', sets: 3, reps: 5, method: { type: method, trainingMax: 60 } } as Exercise;
  const data = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Pull', color: '189 94% 55%', exercises: [ex] }] } as AppData;
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
};
const auto = (name: RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement;
const tile = () => screen.getAllByRole('button', { name: /^\d+(\.\d+)?kg × \d+$/ })[0];
const panel = () => screen.queryByText('Minuteur de repos');

describe('Cluster — chrono automatique de base', () => {
  it('est coché dès le début de la séance, dans « Série en cours » et pas sur la carte', () => {
    start('cluster');
    expect(screen.queryByRole('checkbox', { name: /chrono automatique/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remonter « Série en cours »' }));
    expect(auto(/chrono automatique/i).checked).toBe(true);
  });

  it('coché : toucher une mini-série lance le repos, aucun bouton de mini-repos', () => {
    start('cluster');
    expect(screen.queryByRole('button', { name: /mini-repos/i })).not.toBeInTheDocument();
    expect(panel()).not.toBeInTheDocument();
    fireEvent.click(tile());
    expect(panel()).toBeInTheDocument();
  });

  it('décoché : rien ne se lance seul, un bouton « Mini-repos » par série le fait', () => {
    start('cluster');
    fireEvent.click(screen.getByRole('button', { name: 'Remonter « Série en cours »' }));
    fireEvent.click(auto(/chrono automatique/i));
    fireEvent.click(tile());
    expect(panel()).not.toBeInTheDocument();
    const buttons = screen.getAllByRole('button', { name: /mini-repos/i });
    expect(buttons).toHaveLength(screen.getAllByText(/^Série \d+$/).length);
    // « Série en cours » remontée : le repos s'y affiche en grand, sans fenêtre par-dessus.
    fireEvent.click(buttons[0]);
    expect(screen.getByRole('timer')).toBeInTheDocument();
    expect(panel()).not.toBeInTheDocument();
  });
});

describe('Cluster — le repos entre séries est placé entre elles', () => {
  it('suit chaque série sauf la dernière, hors des blocs', () => {
    start('cluster');
    const boxes = Array.from(document.querySelectorAll('[data-cluster-series]'));
    const rests = screen.getAllByRole('button', { name: /^repos \d/i });
    expect(boxes.length).toBeGreaterThan(1);
    expect(rests).toHaveLength(boxes.length - 1);
    rests.forEach((rest, i) => {
      expect(boxes.some(box => box.contains(rest))).toBe(false);
      expect(boxes[i].compareDocumentPosition(rest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(rest.compareDocumentPosition(boxes[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    fireEvent.click(rests[0]);
    expect(panel()).toBeInTheDocument();
  });
});

describe('EMOM — validation automatique de base', () => {
  const runOneMinute = () => {
    fireEvent.click(screen.getByRole('button', { name: /démarrer$/i }));
    act(() => { vi.advanceTimersByTime(61_000); });
  };
  const minute1 = () => screen.getByRole('button', { name: /^Min 1 ·/ });

  it('coche la minute écoulée', () => {
    vi.useFakeTimers();
    start('emom');
    expect(auto(/validation automatique/i).checked).toBe(true);
    runOneMinute();
    expect(minute1()).toHaveAttribute('aria-pressed', 'true');
    vi.useRealTimers();
  });

  it('décochée : la minute reste à valider à la main', () => {
    vi.useFakeTimers();
    start('emom');
    fireEvent.click(auto(/validation automatique/i));
    runOneMinute();
    expect(minute1()).toHaveAttribute('aria-pressed', 'false');
    vi.useRealTimers();
  });
});
