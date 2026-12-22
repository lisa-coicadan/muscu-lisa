import { describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';

const start = (exercise: Exercise) => {
  const data: AppData = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Pull', color: '189 94% 55%', exercises: [exercise] }] };
  const onSaveSession = vi.fn();
  render(<WorkoutTab data={data} onSaveSession={onSaveSession} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
  return onSaveSession;
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const compte = () => screen.getByText(/kg soulevés/);

describe('récap — la méthode choisie pour la séance', () => {
  it('un EMOM passé en « Normal » compte ses séries une à une, sans mention EMOM', () => {
    start({ id: 'e1', name: 'Tractions lestées', sets: 3, reps: 5, method: { type: 'emom', trainingMax: 15 } });
    click('Options de Tractions lestées');
    click('Méthode Normal');
    screen.getAllByRole('button', { name: /^Valider (la série|Série) \d+$/i }).forEach(b => fireEvent.click(b));
    click(/terminer la séance/i);
    expect(compte()).toHaveTextContent('· 3 séries ·');
    expect(screen.queryByText(/EMOM/)).not.toBeInTheDocument();
  });

  it('la fiche ouverte pendant la séance suit aussi la méthode du jour', () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    start({ id: 'e1', name: 'Tractions lestées', sets: 3, reps: 5, method: { type: 'emom', trainingMax: 15 } });
    click('Options de Tractions lestées');
    click('Méthode Normal');
    screen.getAllByRole('button', { name: /^Valider (la série|Série) \d+$/i }).forEach(b => fireEvent.click(b));
    click('Historique de Tractions lestées');
    fireEvent.click(screen.getByRole('tab', { name: 'Historique' }));
    expect(screen.getByRole('list', { name: 'Séances' })).toHaveTextContent(/3 séries/);
    vi.unstubAllGlobals();
  });

  it('un EMOM passé en Cluster est présenté comme un Cluster', () => {
    start({ id: 'e1', name: 'Tractions lestées', sets: 3, reps: 5, method: { type: 'emom', trainingMax: 15 } });
    click('Options de Tractions lestées');
    click('Méthode Cluster');
    // La première série Cluster : ses trois mini-séries.
    screen.getAllByRole('button', { name: '13.5kg × 2' }).slice(0, 3).forEach(b => fireEvent.click(b));
    click(/terminer la séance/i);
    expect(compte()).toHaveTextContent('· 1 série ·');
    expect(screen.getByText(/^Cluster —/)).toBeInTheDocument();
    expect(screen.queryByText(/^EMOM —/)).not.toBeInTheDocument();
  });
});

describe('séance enregistrée — la méthode réellement utilisée', () => {
  const enregistre = (onSaveSession: ReturnType<typeof vi.fn>) => {
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    return onSaveSession.mock.calls[0][0].sets.map((s: { methodUsed?: string }) => s.methodUsed);
  };

  it('garde « Normal » quand l’exercice des Réglages est un EMOM', () => {
    const save = start({ id: 'e1', name: 'Tractions lestées', sets: 3, reps: 5, method: { type: 'emom', trainingMax: 15 } });
    click('Options de Tractions lestées');
    click('Méthode Normal');
    screen.getAllByRole('button', { name: /^Valider/i }).forEach(b => fireEvent.click(b));
    expect(enregistre(save)).toEqual(['none', 'none', 'none']);
  });

  it('garde la méthode des Réglages quand rien n’est changé', () => {
    const save = start({ id: 'e1', name: 'Tractions lestées', sets: 2, reps: 5, method: { type: 'emom', trainingMax: 15 } });
    screen.getAllByRole('button', { name: /^Valider|minute/i }).slice(0, 1).forEach(b => fireEvent.click(b));
    expect(new Set(enregistre(save))).toEqual(new Set(['emom']));
  });
});

describe('séance enregistrée — les autres méthodes', () => {
  const enregistre = (onSaveSession: ReturnType<typeof vi.fn>) => {
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    return onSaveSession.mock.calls[0][0].sets.map((s: { methodUsed?: string }) => s.methodUsed);
  };

  it('un EMOM passé en Cluster est enregistré comme Cluster', () => {
    const save = start({ id: 'e1', name: 'Tractions lestées', sets: 3, reps: 5, method: { type: 'emom', trainingMax: 15 } });
    click('Options de Tractions lestées');
    click('Méthode Cluster');
    expect(new Set(enregistre(save))).toEqual(new Set(['cluster']));
  });

  it('un 5/3/1 reste un 5/3/1, et un exercice sans méthode est enregistré « Normal »', () => {
    const save = start({ id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1, increment: 2.5 } });
    expect(new Set(enregistre(save))).toEqual(new Set(['531']));
    cleanup();
    const libre = start({ id: 'e2', name: 'Curl pupitre', sets: 2, reps: 10 });
    expect(new Set(enregistre(libre))).toEqual(new Set(['none']));
  });
});
