import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import SessionDetailView from './SessionDetailView';
import Index from '@/pages/Index';
import { forgetScreens } from '@/lib/screenMemory';
import { AppData, DEFAULT_APP_DATA, SessionLog } from '@/lib/types';

const data = {
  ...DEFAULT_APP_DATA, forceExercises: [...FORCE_ELIGIBLE_MOVEMENTS], setupComplete: true,
  workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'a', name: 'Développé couché', sets: 2, reps: 8 }] }],
} as AppData;
let scrollTo: ReturnType<typeof vi.fn>;
const toTop = () => expect(scrollTo).toHaveBeenLastCalledWith(0, 0);

beforeEach(() => {
  localStorage.clear();
  forgetScreens();
  scrollTo = vi.fn();
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo; // absent de jsdom
});

describe('toute page ouverte d’un toucher commence en haut', () => {
  const renderTab = () => render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  const tap = (name: string | RegExp) => { scrollTo.mockClear(); fireEvent.click(screen.getByRole('button', { name })); };

  it('« Démarrer la séance » ouvre la séance sur son aperçu', () => {
    renderTab();
    tap(/démarrer la séance/i);
    toTop();
  });

  it('« Tester un 1RM » puis le lancement du test', () => {
    renderTab();
    tap(/démarrer la séance/i);
    tap('Options de la séance');
    tap('Jour de test — tester un 1RM');
    toTop();
    // Sans charge cible le lancement reste désactivé : on en saisit une.
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '60' } });
    tap(/lancer le test/i);
    toTop();
  });

  it('une séance passée, puis sa modification', () => {
    const session: SessionLog = {
      id: 's1', date: '2026-11-20', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1,
      sets: [{ exerciseId: 'a', exerciseName: 'Développé couché', setNumber: 1, reps: 8, weight: 40, completed: true }],
    };
    render(<SessionDetailView session={session} data={{ ...data, sessions: [session] }} onClose={vi.fn()} onUpdate={vi.fn()} />);
    toTop();
    tap(/modifier/i);
    toTop();
  });

  it('un changement d’onglet, y compris un second toucher sur l’onglet affiché', () => {
    localStorage.setItem('fitness-tracker-data', JSON.stringify(data));
    render(<Index />);
    tap('Calendrier');
    toTop();
    tap('Séance');
    toTop();
    tap('Séance');
    toTop();
  });
});
