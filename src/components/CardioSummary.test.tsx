import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import CardioSummary from './CardioSummary';
import { CardioActivityType, CardioSession } from '@/lib/types';

const prev = (activityType: CardioActivityType, durationMinutes: number, distanceKm?: number): CardioSession =>
  ({ id: 'p', date: '2026-12-01', activityType, durationMinutes, distanceKm });

const show = (activityType: CardioActivityType, durationMinutes: number, distanceKm: number | undefined, previous: CardioSession[] = []) => {
  const onSave = vi.fn(), onNotesChange = vi.fn();
  render(
    <CardioSummary
      activityType={activityType} label={activityType} date="2026-12-09"
      durationMinutes={durationMinutes} distanceKm={distanceKm} previousSessions={previous}
      mood={{}} onMoodChange={vi.fn()} notes="" onNotesChange={onNotesChange}
      onSave={onSave} onBack={vi.fn()}
    />,
  );
  return { onSave, onNotesChange };
};

describe('bilan cardio', () => {
  it('course : le gros chiffre est l’allure moyenne (5,2 km en 27:30 = 5:17)', () => {
    show('Course à pied', 27.5, 5.2);
    expect(screen.getByTestId('cardio-hero')).toHaveTextContent('5:17');
    expect(screen.getByText(/allure moyenne \/km/)).toBeInTheDocument();
  });

  it('course : pastille « vs dernière » en vert quand on est plus rapide', () => {
    show('Course à pied', 27.5, 5.2, [prev('Course à pied', 28.67, 5)]);
    expect(screen.getByText('vs dernière')).toBeInTheDocument();
    expect(screen.getAllByText(/^\+\d+%$/).length).toBeGreaterThan(0);
  });

  it('vélo : vitesse en km/h', () => {
    show('Vélo', 72, 32);
    expect(screen.getByTestId('cardio-hero')).toHaveTextContent('26,7');
    expect(screen.getByText(/allure moyenne km\/h/)).toBeInTheDocument();
  });

  it('Hyrox : seulement la durée, aucun jugement de performance', () => {
    show('Hyrox', 78 + 42 / 60, undefined, [prev('Hyrox', 82), prev('Hyrox', 90)]);
    expect(screen.getByTestId('cardio-hero')).toHaveTextContent('1:18:42');
    expect(screen.getByTestId('cardio-neutral')).toHaveTextContent('Dernier : 1h et 22min · Durée moyenne : 1h et 26min');
    expect(screen.queryByText('vs dernière')).not.toBeInTheDocument();
    expect(screen.queryByText(/record/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/allure/i)).not.toBeInTheDocument();
  });

  it('« Pour finir » reprend les visages et les notes du bilan muscu', () => {
    const { onSave, onNotesChange } = show('Autre', 45, undefined);
    expect(screen.getByText('Pour finir')).toBeInTheDocument();
    expect(screen.getByText('Comment tu t’es senti·e ?')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'canal' } });
    expect(onNotesChange).toHaveBeenCalledWith('canal');
    fireEvent.click(screen.getByText(/Enregistrer la séance/));
    expect(onSave).toHaveBeenCalled();
  });
});
