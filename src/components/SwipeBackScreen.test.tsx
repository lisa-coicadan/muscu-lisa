import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import SwipeBackScreen from './SwipeBackScreen';
import CalendarTab from './CalendarTab';
import ExerciseHistory from './ExerciseHistory';
import SessionSummary from './SessionSummary';
import SettingsPanel from './SettingsPanel';
import { openTestDay } from '@/test/session';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const data: AppData = {
  ...DEFAULT_APP_DATA, forceExercises: [...FORCE_ELIGIBLE_MOVEMENTS],
  workoutTypes: [
    { id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8 }] },
  ],
};

type Point = [x: number, y: number, t: number];

function touch(el: Element, type: 'touchStart' | 'touchMove' | 'touchEnd', [x, y, t]: Point) {
  const point = [{ clientX: x, clientY: y }];
  const event = createEvent[type](el, type === 'touchEnd' ? { changedTouches: point } : { touches: point });
  Object.defineProperty(event, 'timeStamp', { value: t });
  fireEvent(el, event);
}

/** Glisse de `from` à `to` pixels en `ms` millisecondes, puis laisse la page finir de sortir. */
function swipe(el: Element, { from = 5, to = 200, ms = 600 } = {}) {
  touch(el, 'touchStart', [from, 300, 1000]);
  for (let i = 1; i <= 6; i++) touch(el, 'touchMove', [from + ((to - from) * i) / 6, 300, 1000 + (ms * i) / 6]);
  touch(el, 'touchEnd', [to, 300, 1000 + ms + 5]);
  act(() => { vi.advanceTimersByTime(500); });
}

const backButton = (name: string | RegExp) => screen.queryByRole('button', { name });

// La page d'un jour ne s'ouvre que s'il a une séance enregistrée (sinon : le volet du bas).
const loggedOn15 = { id: 'c15', date: `${new Date().toISOString().slice(0, 8)}15`, activityType: 'Vélo' as const, durationMinutes: 30 };

describe('Glissement de fermeture', () => {
  beforeEach(() => {
    localStorage.clear();
    window.scrollTo = vi.fn(); // absent de jsdom
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  describe('geste', () => {
    const page = (onClose = vi.fn()) => {
      render(
        <SwipeBackScreen onClose={onClose}>
          <p>contenu</p>
          <input type="range" aria-label="curseur" />
        </SwipeBackScreen>
      );
      return { onClose, el: screen.getByText('contenu') };
    };

    it('ferme après un glissement lent et long', () => {
      const { onClose, el } = page();
      swipe(el, { to: 120, ms: 900 });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('ferme sur un petit coup sec', () => {
      const { onClose, el } = page();
      swipe(el, { to: 45, ms: 50 });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('revient en place après un petit glissement lent', () => {
      const { onClose, el } = page();
      swipe(el, { to: 45, ms: 600 });
      expect(onClose).not.toHaveBeenCalled();
      expect(el.parentElement!.style.transform).toBe('');
    });

    it('ignore un geste qui démarre loin du bord', () => {
      const { onClose, el } = page();
      swipe(el, { from: 100, to: 350, ms: 100 });
      expect(onClose).not.toHaveBeenCalled();
    });

    it('laisse son geste à un curseur placé près du bord', () => {
      const { onClose } = page();
      swipe(screen.getByLabelText('curseur'), { from: 28, to: 250, ms: 100 });
      expect(onClose).not.toHaveBeenCalled();
    });

    it('ne ferme pas la page tant qu\'une confirmation est ouverte dedans', () => {
      const onClose = vi.fn();
      render(
        <SwipeBackScreen onClose={onClose}>
          <div role="dialog"><p>sûre ?</p></div>
        </SwipeBackScreen>
      );
      swipe(screen.getByText('sûre ?'));
      expect(onClose).not.toHaveBeenCalled();
    });

    it('remet la page en place si le téléphone interrompt le geste', () => {
      const { onClose, el } = page();
      touch(el, 'touchStart', [5, 300, 1000]);
      touch(el, 'touchMove', [150, 300, 1100]);
      fireEvent.touchCancel(el);
      expect(el.parentElement!.style.transform).toBe('');
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe('pages à flèche retour', () => {
    it('vue d\'un jour du calendrier, y compris à la deuxième ouverture', () => {
      render(<CalendarTab data={{ ...data, cardioSessions: [loggedOn15, { ...loggedOn15, id: 'autre' }] }} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
      for (let i = 0; i < 2; i++) {
        fireEvent.click(screen.getByText('15'));
        const arrow = backButton('Retour au calendrier')!;
        expect(arrow.closest('.px-4')).toHaveProperty('style.transform', '');
        swipe(arrow);
        expect(backButton('Retour au calendrier')).not.toBeInTheDocument();
      }
    });

    it('historique d\'un exercice', () => {
      const onClose = vi.fn();
      render(<ExerciseHistory exerciseName="Développé couché" data={data} onUpdateData={vi.fn()} onClose={onClose} />);
      swipe(screen.getByRole('heading', { level: 1 }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('récap de fin de séance', () => {
      const onBack = vi.fn();
      const session = { id: 's1', date: '2026-01-10', workoutTypeId: 'wt1', workoutTypeName: 'Push', sets: [], startTime: 0 };
      render(<SessionSummary session={session} previousSessions={[]} workoutTypes={data.workoutTypes} onSave={vi.fn()} onBack={onBack} />);
      swipe(screen.getByRole('heading', { level: 1 }));
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('réglages sans changement', () => {
      const onClose = vi.fn();
      render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={onClose} />);
      swipe(screen.getByRole('heading', { name: 'Réglages' }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('réglages modifiés : demande confirmation au lieu de fermer, même sur un coup sec', () => {
      const onClose = vi.fn();
      render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={onClose} />);
      fireEvent.click(screen.getByRole('button', { name: 'Ajouter une séance' }));
      swipe(screen.getByRole('heading', { name: 'Réglages' }), { to: 45, ms: 50 });
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getAllByRole('dialog').length).toBeGreaterThan(0);
    });

    it('page d’un réglage avancé : le glissement revient aux paramètres, sans fermer les Réglages', () => {
      const onClose = vi.fn();
      render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={onClose} />);
      fireEvent.click(screen.getByRole('tab', { name: 'Paramètres avancés' }));
      fireEvent.click(screen.getByRole('button', { name: /^Objectifs/ }));
      swipe(screen.getByRole('region', { name: 'Réglage' }), { to: 300, ms: 200 });
      act(() => { vi.runAllTimers(); });
      expect(screen.queryByRole('region', { name: 'Réglage' })).toBeNull();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('activité cardio, puis son récap qui revient au formulaire', () => {
      render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /activité cardio/i }));
      fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '30' } });
      fireEvent.change(screen.getByPlaceholderText('5'), { target: { value: '5' } });
      fireEvent.click(screen.getByRole('button', { name: /voir le bilan/i }));

      swipe(screen.getByRole('heading', { name: /bravo/i }));
      const heading = screen.getByRole('heading', { name: 'Activité cardio' });
      expect(heading.closest('.px-4')).toHaveProperty('style.transform', '');

      swipe(heading); // une durée est saisie : confirmation au lieu de quitter
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(heading).toBeInTheDocument();
    });

    it('séance en cours : demande confirmation, la séance reste ouverte', () => {
      render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      swipe(backButton('Quitter la séance')!);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByLabelText('Valider Série 1')).toBeInTheDocument();
    });

    it('préparation du jour de test : revient à la séance, toujours en place', () => {
      render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
      openTestDay();
      swipe(backButton('Retour à la séance')!);
      expect(backButton('Retour à la séance')).not.toBeInTheDocument();
      const arrow = backButton('Quitter la séance')!;
      expect(arrow.closest('.px-4')).toHaveProperty('style.transform', '');
      expect(screen.getByLabelText('Valider Série 1')).toBeInTheDocument();
    });
  });
});
