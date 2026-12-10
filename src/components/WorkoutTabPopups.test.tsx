import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import SavedCheckOverlay from './SavedCheckOverlay';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const base = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8 }] }],
} as AppData;

describe('Poids à jour ? — carte compacte', () => {
  const withOldWeight = { ...base, bodyWeightLogs: [{ date: '2020-01-01', weight: 62.4 }] } as AppData;

  it('le champ est déjà rempli avec le dernier poids, « OK » l’enregistre tel quel', () => {
    const onUpdate = vi.fn();
    render(<WorkoutTab data={withOldWeight} onSaveSession={vi.fn()} onUpdateData={onUpdate} />);
    expect(screen.getByLabelText('Poids du corps (kg)')).toHaveValue('62,4');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le poids' }));
    const logs = onUpdate.mock.calls.at(-1)![0].bodyWeightLogs;
    expect(logs).toHaveLength(2);
    expect(logs[1].weight).toBe(62.4);
  });

  it('les boutons − et + changent le poids de 0,1 kg', () => {
    const onUpdate = vi.fn();
    render(<WorkoutTab data={withOldWeight} onSaveSession={vi.fn()} onUpdateData={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Plus 0,1 kilo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Plus 0,1 kilo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Moins 0,1 kilo' }));
    expect(screen.getByLabelText('Poids du corps (kg)')).toHaveValue('62,5');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le poids' }));
    expect(onUpdate.mock.calls.at(-1)![0].bodyWeightLogs[1].weight).toBe(62.5);
  });

  it('sans aucun poids enregistré, « OK » reste grisé jusqu’à la saisie', () => {
    render(<WorkoutTab data={base} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Enregistrer le poids' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Poids du corps (kg)'), { target: { value: '58,5' } });
    expect(screen.getByRole('button', { name: 'Enregistrer le poids' })).toBeEnabled();
  });

  it('« Plus tard » repousse le rappel de 7 jours', () => {
    const onUpdate = vi.fn();
    render(<WorkoutTab data={withOldWeight} onSaveSession={vi.fn()} onUpdateData={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Plus tard' }));
    expect(onUpdate.mock.calls.at(-1)![0].bodyweightReminderSnoozedUntil).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('Poids enregistré : 6 secondes pour annuler', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const withOldWeight = { ...base, bodyWeightLogs: [{ date: '2020-01-01', weight: 62.4 }] } as AppData;

  it('après « OK », un bandeau propose d’annuler ; « Annuler » remet les anciens poids', () => {
    const onUpdate = vi.fn();
    render(<WorkoutTab data={withOldWeight} onSaveSession={vi.fn()} onUpdateData={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le poids' }));
    expect(screen.getByText('Poids enregistré : 62,4 kg')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onUpdate.mock.calls.at(-1)![0].bodyWeightLogs).toEqual([{ date: '2020-01-01', weight: 62.4 }]);
    act(() => { vi.advanceTimersByTime(600); });
    expect(screen.queryByText(/Poids enregistré/)).not.toBeInTheDocument();
  });

  it('le bandeau disparaît seul au bout de 6 secondes', () => {
    render(<WorkoutTab data={withOldWeight} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le poids' }));
    act(() => { vi.advanceTimersByTime(5900); });
    expect(screen.getByText(/Poids enregistré/)).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(200); });
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.queryByText(/Poids enregistré/)).not.toBeInTheDocument();
  });
});

describe('Séance en cours à reprendre — abandon annulable', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const withDraft = { ...base, draftSession: { workoutTypeId: 'wt1', sets: [], startTime: Date.now() - 42 * 60000 } } as AppData;

  it('« Abandonner » ne supprime rien tout de suite : « Annuler » ramène la carte', () => {
    const onUpdate = vi.fn();
    render(<WorkoutTab data={withDraft} onSaveSession={vi.fn()} onUpdateData={onUpdate} />);
    expect(screen.getByText('Push en cours')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Abandonner' }));
    expect(screen.getByText('Séance abandonnée')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    act(() => { vi.advanceTimersByTime(7000); });
    expect(screen.getByText('Push en cours')).toBeInTheDocument();
    expect(onUpdate).not.toHaveBeenCalledWith(expect.objectContaining({ draftSession: undefined }));
  });

  it('sans annulation, la séance est supprimée au bout de 6 secondes', () => {
    const onUpdate = vi.fn();
    render(<WorkoutTab data={withDraft} onSaveSession={vi.fn()} onUpdateData={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Abandonner' }));
    act(() => { vi.advanceTimersByTime(5900); });
    expect(onUpdate).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(200); });
    expect(onUpdate).toHaveBeenCalledWith({ draftSession: undefined });
  });
});

describe('Enregistré — tuile avec le nom de la séance', () => {
  it('affiche « Séance enregistrée » et le nom de la séance', () => {
    render(<SavedCheckOverlay detail="Push" onDone={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Séance enregistrée');
    expect(screen.getByRole('status')).toHaveTextContent('Push');
  });
});
