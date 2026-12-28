import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import CalendarTab from './CalendarTab';
import StatsTab from './StatsTab';
import { openTestDay } from '@/test/session';
import WorkoutTab from './WorkoutTab';
import { UNDERLAY_VEIL_MAX } from './ScreenUnderlay';
import { forgetScreens } from '@/lib/screenMemory';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const data: AppData = {
  ...DEFAULT_APP_DATA, forceExercises: [...FORCE_ELIGIBLE_MOVEMENTS],
  workoutTypes: [
    { id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8 }] },
  ],
};

function touch(el: Element, type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, t: number) {
  const point = [{ clientX: x, clientY: 300 }];
  const event = createEvent[type](el, type === 'touchEnd' ? { changedTouches: point } : { touches: point });
  Object.defineProperty(event, 'timeStamp', { value: t });
  fireEvent(el, event);
}
/** Pose le doigt au bord et tire jusqu'à `x`, sans lâcher. */
const drag = (el: Element, x: number) => { touch(el, 'touchStart', 5, 1000); touch(el, 'touchMove', x, 1300); };
const release = (el: Element, x: number) => { touch(el, 'touchEnd', x, 1800); act(() => { vi.advanceTimersByTime(500); }); };

const underlay = () => document.querySelector('[data-screen-underlay]') as HTMLElement | null;
const veil = () => Number((document.querySelector('[data-underlay-veil]') as HTMLElement).style.opacity);
const arrow = (name: string) => screen.getByRole('button', { name });

// La page d'un jour ne s'ouvre que s'il a une séance enregistrée (sinon : le volet du bas).
const loggedOn15 = { id: 'c15', date: `${new Date().toISOString().slice(0, 8)}15`, activityType: 'Vélo' as const, durationMinutes: 30 };

describe('Page précédente visible pendant le glissement', () => {
  beforeEach(() => {
    forgetScreens();
    window.scrollTo = vi.fn(); // absent de jsdom
    // jsdom ne calcule aucune mise en page : on donne une taille aux pages.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      { top: -120, left: 0, width: 375, height: 800, right: 375, bottom: 680, x: 0, y: -120, toJSON: () => ({}) } as DOMRect,
    );
    vi.useFakeTimers();
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  const openDay = () => {
    render(<CalendarTab data={{ ...data, cardioSessions: [loggedOn15, { ...loggedOn15, id: 'autre' }] }} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByText('15'));
    return arrow('Retour au calendrier');
  };

  it('rien dessous tant qu\'on ne glisse pas', () => {
    openDay();
    expect(underlay()).toBeNull();
  });

  it('montre la page quittée, à la même hauteur, sous un voile qui s\'éclaircit', () => {
    const el = openDay();
    drag(el, 100);
    expect(underlay()).toHaveTextContent('Calendrier');
    expect(underlay()).toHaveAttribute('inert');
    expect((underlay()!.firstElementChild!.firstElementChild as HTMLElement).style.top).toBe('-120px');
    const start = veil();
    expect(start).toBeLessThan(UNDERLAY_VEIL_MAX);
    touch(el, 'touchMove', 300, 1400);
    expect(veil()).toBeLessThan(start);
  });

  it('la page qui glisse cache entièrement celle du dessous là où elle est', () => {
    const el = openDay();
    drag(el, 100);
    const panel = el.closest('.px-4') as HTMLElement;
    expect(panel.style.zIndex).toBe('31');
    expect(panel).toHaveClass('bg-background');
  });

  it('disparaît quand la page revient en place', () => {
    const el = openDay();
    drag(el, 40);
    release(el, 40);
    expect(underlay()).toBeNull();
    expect(arrow('Retour au calendrier')).toBeInTheDocument();
    expect((el.closest('.px-4') as HTMLElement).style.zIndex).toBe('');
  });

  it('à la fermeture, la vraie page prend le relais au même défilement, sans refondu', () => {
    Object.defineProperty(window, 'scrollY', { value: 240, configurable: true });
    const el = openDay();
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    drag(el, 250);
    release(el, 250);
    expect(underlay()).toBeNull();
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 240);
    expect(screen.getByRole('heading', { name: 'Calendrier' }).closest('.px-4')).not.toHaveClass('animate-tab-fade');
  });

  it('par la flèche, le fondu habituel est conservé', () => {
    fireEvent.click(openDay());
    expect(screen.getByRole('heading', { name: 'Calendrier' }).closest('.px-4')).toHaveClass('animate-tab-fade');
  });

  it('récap d\'une séance cardio seule ce jour-là : le mois dessous', () => {
    render(<CalendarTab data={{ ...data, cardioSessions: [loggedOn15] }} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByText('15'));
    drag(arrow('Retour, Calendrier'), 40);
    expect(underlay()).toHaveTextContent('Calendrier');
  });

  it('historique d\'un exercice depuis Stats : les statistiques dessous', () => {
    const stats: AppData = {
      ...data,
      sessions: [{
        id: 's1', date: '2026-01-10', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 0,
        sets: [{ exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 1, weight: 60, reps: 5, completed: true }],
      }],
    };
    render(<StatsTab data={stats} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Rechercher un exercice' }));
    fireEvent.change(screen.getByPlaceholderText('Rechercher un exercice...'), { target: { value: 'couché' } });
    fireEvent.click(screen.getByRole('button', { name: 'Développé couché' }));
    const title = screen.getByRole('heading', { level: 1, name: 'Développé couché' });
    drag(title, 100);
    expect(underlay()).toHaveTextContent('Statistiques');
  });

  describe('écran Séance', () => {
    const start = () => {
      render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    };

    it('séance en cours : le choix de séance dessous, retiré après la demande de confirmation', () => {
      start();
      const el = arrow('Quitter la séance');
      drag(el, 200);
      expect(underlay()).toHaveTextContent('Choisis une séance');
      release(el, 200);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(underlay()).toBeNull();
    });

    it('test 1RM : la séance en cours dessous', () => {
      start();
      openTestDay();
      drag(arrow('Retour à la séance'), 100);
      expect(underlay()).toHaveTextContent('Terminer la séance');
    });

    it('récap de fin : la séance en cours dessous', () => {
      start();
      fireEvent.click(screen.getByRole('button', { name: 'Valider Série 1' }));
      fireEvent.click(screen.getByRole('button', { name: /terminer la séance/i }));
      drag(arrow('Retour à la séance'), 100);
      expect(underlay()).toHaveTextContent('Terminer la séance');
    });

    it('cardio puis son récap : chacun montre la page précédente', () => {
      render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /activité cardio/i }));
      drag(arrow('Retour'), 40);
      expect(underlay()).toHaveTextContent('Choisis une séance');
      release(arrow('Retour'), 40);
      fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '30' } });
      fireEvent.change(screen.getByPlaceholderText('5'), { target: { value: '5' } });
      fireEvent.click(screen.getByRole('button', { name: /voir le bilan/i }));
      drag(arrow('Retour au formulaire'), 100);
      expect(underlay()).toHaveTextContent('Activité cardio');
    });
  });
});
