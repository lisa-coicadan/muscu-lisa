import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import SessionSummary from './SessionSummary';
import WorkoutTab from './WorkoutTab';
import { DEFAULT_APP_DATA } from '@/lib/types';

const TITLE = 'Veux-tu vraiment quitter sans enregistrer ?';

function swipe(el: Element) {
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, t: number) => {
    const point = [{ clientX: x, clientY: 300 }];
    const event = createEvent[type](el, type === 'touchEnd' ? { changedTouches: point } : { touches: point });
    Object.defineProperty(event, 'timeStamp', { value: t });
    fireEvent(el, event);
  };
  touch('touchStart', 5, 1000);
  touch('touchMove', 100, 1200);
  touch('touchMove', 220, 1400);
  touch('touchEnd', 220, 1405);
  act(() => { vi.advanceTimersByTime(500); });
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const asked = () => screen.queryByRole('dialog', { name: TITLE });

beforeEach(() => {
  window.scrollTo = vi.fn(); // absent de jsdom
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe.each([
  ['la flèche', () => fireEvent.click(button('Retour'))],
  ['un glissement', () => swipe(button('Retour'))],
])('Activité cardio quittée avec %s', (_, leave) => {
  const open = () => {
    render(<WorkoutTab data={DEFAULT_APP_DATA} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(button(/activité cardio/i));
  };
  const form = () => screen.queryByRole('heading', { name: 'Activité cardio' });
  const minutes = () => screen.getByLabelText('Minutes') as HTMLInputElement;

  it('sans rien avoir saisi : quitte directement', () => {
    open();
    leave();
    expect(asked()).not.toBeInTheDocument();
    expect(form()).not.toBeInTheDocument();
  });

  it('avec une saisie : demande, et « Annuler » la garde', () => {
    open();
    fireEvent.change(minutes(), { target: { value: '30' } });
    leave();
    expect(asked()).toBeInTheDocument();
    expect(button('Annuler')).toHaveFocus();
    fireEvent.click(button('Annuler'));
    expect(asked()).not.toBeInTheDocument();
    expect(minutes().value).toBe('30');
  });

  it('confirmer quitte et vide le formulaire', () => {
    open();
    fireEvent.change(minutes(), { target: { value: '30' } });
    leave();
    fireEvent.click(button('Oui, quitter sans enregistrer'));
    expect(form()).not.toBeInTheDocument();
    fireEvent.click(button(/activité cardio/i));
    expect(minutes().value).toBe('0'); // les molettes partent de 0
  });
});

describe.each([
  ['la flèche', () => fireEvent.click(button('Retour à la séance'))],
  ['un glissement', () => swipe(button('Retour à la séance'))],
])('Récap de fin de séance quitté avec %s', (_, leave) => {
  const session = { id: 's1', date: '2026-01-10', workoutTypeId: 'wt1', workoutTypeName: 'Push', sets: [], startTime: 0 };
  const open = () => {
    const onBack = vi.fn();
    render(<SessionSummary session={session} previousSessions={[]} workoutTypes={[]} onSave={vi.fn()} onBack={onBack} />);
    return onBack;
  };
  const typeNotes = () => fireEvent.change(document.querySelector('textarea')!, { target: { value: 'dur' } });

  it('sans modification : revient directement', () => {
    const onBack = open();
    leave();
    expect(asked()).not.toBeInTheDocument();
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('avec des notes : demande avant de revenir', () => {
    const onBack = open();
    typeNotes();
    leave();
    expect(asked()).toBeInTheDocument();
    expect(onBack).not.toHaveBeenCalled();
    fireEvent.click(button('Oui, quitter sans enregistrer'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('Échap annule et garde les notes', () => {
    const onBack = open();
    typeNotes();
    leave();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(asked()).not.toBeInTheDocument();
    expect(onBack).not.toHaveBeenCalled();
    expect(document.querySelector('textarea')!.value).toBe('dur');
  });
});
