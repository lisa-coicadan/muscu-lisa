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
