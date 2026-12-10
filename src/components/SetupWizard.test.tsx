import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';
import SetupWizard from './SetupWizard';
import { jeuAncienFormat } from '../../donnees-test/jeux';

describe('premier écran — import d’une sauvegarde', () => {
  beforeEach(() => localStorage.clear());

  it('convertit une ancienne sauvegarde tout de suite, sans attendre la réouverture', async () => {
    const onComplete = vi.fn();
    const { container } = render(<SetupWizard onComplete={onComplete} onDemoRequest={vi.fn()} />);
    const texte = JSON.stringify(jeuAncienFormat(new Date()));
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [{ text: async () => texte }] } });

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    const data = onComplete.mock.calls[0][0];
    expect(data.programs.map((p: { name: string }) => p.name)).toEqual(['Mon programme']);
    expect(data.workoutTypes[0].exercises[0].name).toBe('5/3/1 Squat');
    expect(data.sessions.map((s: { difficulty: number }) => s.difficulty)).toEqual([2, 4, 6, 8, 10, 6, 8, 10]);
    expect(data.forceExerciseSelectionAcknowledged).toBe(false);
    expect(data).not.toHaveProperty('fiveThreeOne');
  });
});

describe('premier écran — choix Simple / Complet', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('affiche le lien de sauvegarde, et plus le bouton démo (suspendu)', () => {
    const { getByText, queryByText } = render(<SetupWizard onComplete={vi.fn()} onDemoRequest={vi.fn()} />);
    expect(getByText('Reprendre une sauvegarde')).toBeTruthy();
    expect(queryByText('Voir une démo')).toBeNull();
    expect(queryByText(/recruiter/i)).toBeNull();
  });

  it('propose Simple par défaut et permet de choisir Complet', () => {
    const { getByText, getByRole } = render(<SetupWizard onComplete={vi.fn()} />);
    fireEvent.click(getByText('Commencer'));
    expect(getByRole('radio', { name: /Simple/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(getByRole('radio', { name: /Complet/ }));
    expect(getByRole('radio', { name: /Complet/ }).getAttribute('aria-checked')).toBe('true');
  });

  const parcoursNotes = (choisirComplet: boolean) => {
    const onComplete = vi.fn();
    const r = render(<SetupWizard onComplete={onComplete} />);
    fireEvent.click(r.getByText('Commencer'));
    if (choisirComplet) fireEvent.click(r.getByRole('radio', { name: /Complet/ }));
    fireEvent.click(r.getByText('Continuer'));
    fireEvent.click(r.getByText('Suivant'));
    fireEvent.click(r.getByText(/depuis mes notes|à partir des notes/));
    fireEvent.change(r.getByPlaceholderText(/Push/), { target: { value: 'Jambes\nSquat 5x5 à 100kg\nPresse 3x12' } });
    fireEvent.click(r.getByText(/Générer la séance/));
    return { r, onComplete };
  };

  it('Simple : programme depuis les notes, sans bouton Méthode ni étape Training Max', () => {
    const { r, onComplete } = parcoursNotes(false);
    expect(r.queryByText('Méthode')).toBeNull();
    fireEvent.click(r.getByText('Terminé'));        // séance validée → liste
    fireEvent.click(r.getByText('Suivant'));        // → objectif
    fireEvent.click(r.getByText('Suivant'));        // → récap directement (pas de « Réglages des méthodes »)
    expect(r.queryByText('Réglages des méthodes')).toBeNull();
    fireEvent.click(r.getByText('Commencer'));
    const data = onComplete.mock.calls[0][0];
    expect(data.experienceMode).toBe('simple');
    expect(data.workoutTypes[0].exercises.map((e: { name: string }) => e.name)).toEqual(['Squat', 'Presse']);
    expect(data.workoutTypes[0].exercises.every((e: { method?: unknown }) => !e.method)).toBe(true);
  });

  it('Complet : le bouton Méthode reste disponible et le mode est enregistré', () => {
    const { r, onComplete } = parcoursNotes(true);
    expect(r.getAllByText('Méthode').length).toBeGreaterThan(0);
    fireEvent.click(r.getByText('Terminé'));
    fireEvent.click(r.getByText('Suivant'));
    fireEvent.click(r.getByText('Suivant'));
    // Squat est reconnu comme mouvement 5/3/1 : l'étape des réglages de méthode apparaît ou non
    // selon la détection — on va jusqu'au récap quoi qu'il arrive.
    if (r.queryByText('Réglages des méthodes')) fireEvent.click(r.getByText('Suivant'));
    fireEvent.click(r.getByText('Commencer'));
    expect(onComplete.mock.calls[0][0].experienceMode).toBe('complete');
  });
});
