import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SessionDetailView from './SessionDetailView';
import { DEFAULT_APP_DATA, SessionLog } from '@/lib/types';

const session: SessionLog = {
  id: 's1', date: '2026-09-01', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1788278400000, duration: 60, difficulty: 7,
  sets: [{ exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 1, reps: 8, weight: 40, completed: true }],
};

const openConfirm = () => {
  const onDelete = vi.fn();
  const onClose = vi.fn();
  render(
    <SessionDetailView
      session={session}
      data={{ ...DEFAULT_APP_DATA, sessions: [session] }}
      onClose={onClose}
      onUpdate={vi.fn()}
      onDelete={onDelete}
    />
  );
  fireEvent.click(screen.getByTitle('Supprimer la séance'));
  return { onDelete, onClose, dialog: screen.getByRole('dialog', { name: 'Supprimer la séance ?' }) };
};

describe('SessionDetailView — fermer « Supprimer la séance ? » en touchant à côté', () => {
  it('se ferme au toucher sur le fond, sans rien supprimer', () => {
    const { onDelete, onClose, dialog } = openConfirm();
    fireEvent.click(dialog.parentElement!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('reste ouverte quand on touche la fenêtre elle-même', () => {
    const { onDelete, dialog } = openConfirm();
    fireEvent.click(dialog);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('supprime toujours quand on confirme', () => {
    const { onDelete } = openConfirm();
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(onDelete).toHaveBeenCalledWith('s1');
  });
});
