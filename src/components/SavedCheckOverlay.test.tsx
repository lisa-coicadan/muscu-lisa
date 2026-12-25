import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import SavedCheckOverlay, { SAVED_CHECK_MS, SAVED_WINK_MS } from './SavedCheckOverlay';
import WorkoutTab from './WorkoutTab';
import { DEFAULT_APP_DATA } from '@/lib/types';

describe('SavedCheckOverlay — confirmation de séance enregistrée', () => {
  // À midi : ni tôt, ni tard, donc pas de clin d'œil sur l'heure.
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-02T12:00:00')); });
  afterEach(() => vi.useRealTimers());

  it('annonce la séance enregistrée puis se referme seule', () => {
    const onDone = vi.fn();
    render(<SavedCheckOverlay onDone={onDone} />);
    expect(screen.getByRole('status')).toHaveTextContent('Séance enregistrée');
    expect(onDone).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(SAVED_CHECK_MS); });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("ne bloque pas les touchers pendant qu'elle est affichée", () => {
    render(<SavedCheckOverlay onDone={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveClass('pointer-events-none');
  });

  it('clin d’œil : remplace le nom de la séance et reste le temps d’être lu', () => {
    const onDone = vi.fn();
    render(<SavedCheckOverlay onDone={onDone} detail="Push" wink="10 séances 🔑" />);
    expect(screen.getByText('10 séances 🔑')).toBeInTheDocument();
    expect(screen.queryByText('Push')).toBeNull();
    act(() => { vi.advanceTimersByTime(SAVED_CHECK_MS); });
    expect(onDone).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(SAVED_WINK_MS - SAVED_CHECK_MS); });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('en séance : enregistrer après 22 h montre la phrase', () => {
    vi.setSystemTime(new Date('2026-12-02T22:30:00'));
    const data = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 1, reps: 8 }] }] };
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    fireEvent.click(screen.getByLabelText('Valider Série 1'));
    fireEvent.click(screen.getByRole('button', { name: /terminer la séance/i }));
    fireEvent.click(screen.getByRole('button', { name: /enregistrer la séance/i }));
    expect(screen.getByText('La salle va te demander un loyer 🌙')).toBeInTheDocument();
  });

  it("en séance : apparaît après « Enregistrer la séance », pas avant, puis disparaît", () => {
    const data = {
      ...DEFAULT_APP_DATA,
      workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 1, reps: 8 }] }],
    };
    const onSaveSession = vi.fn();
    render(<WorkoutTab data={data} onSaveSession={onSaveSession} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    fireEvent.click(screen.getByLabelText('Valider Série 1'));
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: /terminer la séance/i }));
    // Le récap s'ouvre en haut de page, là où s'affiche un éventuel nouveau niveau.
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(screen.queryByText('Séance enregistrée')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /enregistrer la séance/i }));
    expect(onSaveSession).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Séance enregistrée')).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(SAVED_CHECK_MS); });
    expect(screen.queryByText('Séance enregistrée')).not.toBeInTheDocument();
  });
});
