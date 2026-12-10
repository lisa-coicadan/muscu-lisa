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

describe('SessionDetailView — une tentative ratée ne compte pas comme performance', () => {
  const dc = (id: string, date: string, reussie: number, ratee: number): SessionLog => ({
    id, date, workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1788278400000, duration: 60,
    sets: [
      { exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 1, reps: 1, weight: reussie, completed: true },
      { exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 2, reps: 1, weight: ratee, completed: true, failed: true },
    ],
  });

  it('l’écarte du 1RM, de « Dernière fois » et de la progression', () => {
    const avant = dc('s0', '2026-08-25', 40, 60);
    const jour = dc('s1', '2026-09-01', 44, 70);
    render(<SessionDetailView session={jour} data={{ ...DEFAULT_APP_DATA, sessions: [avant, jour] }} onClose={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText('1RM: 44 kg')).toBeInTheDocument();
    expect(screen.getByText(/^Dernière fois :/)).toHaveTextContent('Dernière fois : 1rep × 40 kg');
    expect(screen.getByText('+10% vs séance précédente')).toBeInTheDocument();
  });
});

describe('SessionDetailView — une séance ancienne', () => {
  const bench = (id: string, date: string, weight: number, failed?: boolean): SessionLog => ({
    ...session, id, date, sets: [{ exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 1, reps: 8, weight, completed: true, failed }],
  });
  const voir = (vue: SessionLog, autres: SessionLog[]) => render(
    <SessionDetailView session={vue} data={{ ...DEFAULT_APP_DATA, sessions: [...autres, vue] }} onClose={vi.fn()} onUpdate={vi.fn()} />,
  );

  it('se compare à la séance qui la précède, pas à une plus récente', () => {
    voir(bench('s2', '2026-09-08', 40), [bench('s1', '2026-09-01', 35), bench('s3', '2026-09-15', 60)]);
    expect(screen.getByText(/Dernière fois/)).toHaveTextContent('8reps × 35 kg');
    expect(screen.getByText(/% vs séance précédente/)).toHaveTextContent('+14.4%');
  });

  it('la toute première n’a rien à quoi se comparer', () => {
    voir(bench('s1', '2026-09-01', 35), [bench('s3', '2026-09-15', 60)]);
    expect(screen.queryByText(/Dernière fois/)).not.toBeInTheDocument();
    expect(screen.queryByText(/vs séance précédente|à la séance précédente/)).not.toBeInTheDocument();
  });

  it('étiquette la série ratée « Raté »', () => {
    voir(bench('s1', '2026-09-01', 60, true), []);
    expect(screen.getByText('Raté').parentElement!.parentElement).toHaveTextContent('8reps × 60 kg');
  });
});

describe('SessionDetailView — série ratée en gris', () => {
  const doux = (weight: number, failed?: boolean): SessionLog => ({
    ...session, id: 'sg', sets: [{ exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 1, reps: 8, weight, completed: true, failed }],
  });
  it('affiche la charge d’une série ratée en gris, celle d’une série réussie en blanc', () => {
    const { unmount } = render(<SessionDetailView session={doux(60, true)} data={{ ...DEFAULT_APP_DATA, sessions: [doux(60, true)] }} onClose={vi.fn()} onUpdate={vi.fn()} />);
    expect(screen.getByText('8 × 60 kg')).toHaveClass('text-muted-foreground');
    expect(screen.getByText('8 × 60 kg')).not.toHaveClass('text-foreground');
    unmount();
    render(<SessionDetailView session={doux(60)} data={{ ...DEFAULT_APP_DATA, sessions: [doux(60)] }} onClose={vi.fn()} onUpdate={vi.fn()} />);
    expect(screen.getByText('8 × 60 kg')).toHaveClass('text-foreground');
  });
});

describe('SessionDetailView — corriger l’ancienne note à la main', () => {
  const ouvrir = (difficulty: number | undefined) => {
    const vue = { ...session, difficulty };
    const onUpdate = vi.fn();
    render(<SessionDetailView session={vue} data={{ ...DEFAULT_APP_DATA, sessions: [vue] }} onClose={vi.fn()} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: /modifier la séance/i }));
    return onUpdate;
  };

  it('la baisse d’un cran et l’enregistre', () => {
    const onUpdate = ouvrir(8);
    fireEvent.click(screen.getByRole('button', { name: 'Baisser l’ancienne note' }));
    fireEvent.click(screen.getByRole('button', { name: /enregistrer/i }));
    expect(onUpdate.mock.calls[0][0].difficulty).toBe(7);
  });

  it('la retire', () => {
    const onUpdate = ouvrir(8);
    fireEvent.click(screen.getByRole('button', { name: 'Retirer l’ancienne note' }));
    fireEvent.click(screen.getByRole('button', { name: /enregistrer/i }));
    expect(onUpdate.mock.calls[0][0].difficulty).toBeUndefined();
  });

  it('annuler la laisse intacte', () => {
    const onUpdate = ouvrir(8);
    fireEvent.click(screen.getByRole('button', { name: 'Retirer l’ancienne note' }));
    fireEvent.click(screen.getByRole('button', { name: /annuler/i }));
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('rien à corriger sans ancienne note', () => {
    ouvrir(undefined);
    expect(screen.queryByRole('button', { name: 'Retirer l’ancienne note' })).not.toBeInTheDocument();
  });
});

describe('SessionDetailView — mode Simple masque aussi les valeurs enregistrées', () => {
  const rated: SessionLog = {
    id: 's9', date: '2026-09-02', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1788278400000, duration: 60, difficulty: 7,
    exerciseDifficulty: { ex1: 8 },
    sets: [{ exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 1, reps: 8, weight: 40, completed: true, rpe: 8 }],
  };
  const vue = (mode?: 'simple' | 'complete', session: SessionLog = rated) => render(
    <SessionDetailView session={session} data={{ ...DEFAULT_APP_DATA, experienceMode: mode, sessions: [session] }} onClose={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />
  );

  it('Complet : RPE de l\'exercice et difficulté d\'avant le ressenti sont visibles', () => {
    vue('complete');
    expect(screen.getByText(/RPE 8\/10/)).toBeInTheDocument();
    expect(screen.getByText('Difficulté 7/10')).toBeInTheDocument();
  });

  it('Simple : ni le RPE enregistré ni la difficulté ancienne ne s\'affichent', () => {
    vue('simple');
    expect(screen.queryByText(/RPE/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Difficulté/)).not.toBeInTheDocument();
  });

  it('Simple : le ressenti, lui, reste affiché', () => {
    vue('simple', { ...rated, feeling: 4 });
    expect(screen.getByText('Forme')).toBeInTheDocument();
  });
});
