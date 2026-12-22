import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { openTestDay } from '@/test/session';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const data = {
  ...DEFAULT_APP_DATA, forceExercises: [...FORCE_ELIGIBLE_MOVEMENTS],
  workoutTypes: [{ id: 'wt1', name: 'Bench', color: '189 94% 55%', exercises: [{ id: 'a', name: 'Développé couché', sets: 3, reps: 5 }] }],
} as AppData;

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const startTest = () => {
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  click(/démarrer la séance/i);
  openTestDay();
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '100' } });
  click(/lancer le test/i);
};
const offer = () => screen.queryByRole('button', { name: /^Tentative allégée : / });

describe('test 1RM — tentative allégée après un échec', () => {
  it('ne propose rien tant qu’aucune série n’est ratée', () => {
    startTest();
    expect(offer()).not.toBeInTheDocument();
  });

  it('propose la charge allégée sous l’échec, et l’ajoute prête à valider', () => {
    startTest();
    click('Le PR échouée');
    expect(offer()).toHaveTextContent('Tentative allégée : 95 kg × 1');
    click(/^Tentative allégée : /);
    expect((screen.getByLabelText('Poids Tentative allégée, Développé couché (kg)') as HTMLInputElement).value).toBe('95');
    expect((screen.getByLabelText('Répétitions Tentative allégée, Développé couché') as HTMLInputElement).value).toBe('1');
    expect(screen.getByRole('button', { name: 'Tentative allégée réussie' })).toBeInTheDocument();
    expect(offer()).not.toBeInTheDocument(); // une seule
  });

  it('dit de s’arrêter si elle est ratée aussi, sans en reproposer', () => {
    startTest();
    click('Le PR échouée');
    click(/^Tentative allégée : /);
    click('Tentative allégée échouée');
    expect(screen.getByText(/arrête-toi là/)).toBeInTheDocument();
    expect(offer()).not.toBeInTheDocument();
  });

  it('se place juste sous la série ratée', () => {
    startTest();
    click('Ouverture échouée');
    click(/^Tentative allégée : /);
    const names = screen.getAllByRole('button', { name: /(réussie)$/ }).map(b => b.getAttribute('aria-label'));
    expect(names.indexOf('Tentative allégée réussie')).toBe(names.indexOf('Ouverture réussie') + 1);
  });
});

describe('test 1RM — tentative plus lourde après une réussite', () => {
  const heavier = () => screen.queryByRole('button', { name: /^Tentative plus lourde : / });
  const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

  it('propose la charge sous la réussite et l’ajoute prête à valider', () => {
    startTest();
    expect(heavier()).not.toBeInTheDocument();
    click('Le PR réussie');
    expect(heavier()).toHaveTextContent('Tentative plus lourde : 105 kg × 1');
    click(/^Tentative plus lourde : /);
    expect(value('Poids Tentative bonus, Développé couché (kg)')).toBe('105');
    expect(heavier()).not.toBeInTheDocument(); // en attente du résultat
  });

  it('propose de nouveau plus lourd après chaque réussite', () => {
    startTest();
    click('Le PR réussie');
    click(/^Tentative plus lourde : /);
    click('Tentative bonus réussie');
    click(/^Tentative plus lourde : /);
    expect(value('Poids Tentative bonus 2, Développé couché (kg)')).toBe('110');
    click('Tentative bonus 2 réussie');
    click(/^Tentative plus lourde : /);
    expect(screen.getByRole('button', { name: 'Tentative bonus 3 réussie' })).toBeInTheDocument();
  });

  it('après un échec plus haut, propose d’alléger et plus rien de plus lourd', () => {
    startTest();
    click('Le PR réussie');
    click(/^Tentative plus lourde : /);
    click('Tentative bonus échouée');
    expect(heavier()).not.toBeInTheDocument();
    expect(offer()).toHaveTextContent('102.5 kg'); // entre 100 réussi et 105 raté
    click(/^Tentative allégée : /);
    click('Tentative allégée réussie');
    expect(heavier()).not.toBeInTheDocument(); // « puis t'arrêter là »
  });

  it('ne propose rien avant « Le PR »', () => {
    startTest();
    click('Ouverture réussie');
    expect(heavier()).not.toBeInTheDocument();
  });
});

describe('test 1RM — la tentative allégée apporte quelque chose', () => {
  const weigh = (label: string, value: string) => {
    const field = screen.getByLabelText(`Poids ${label}, Développé couché (kg)`);
    fireEvent.change(field, { target: { value } });
    fireEvent.blur(field, { target: { value } });
  };

  it('90 réussi puis 95 raté : propose 92,5', () => {
    startTest();
    click('Ouverture réussie'); // 90 kg
    weigh('Le PR', '95');
    click('Le PR échouée');
    expect(offer()).toHaveTextContent('Tentative allégée : 92.5 kg × 1');
  });

  it('92,5 réussi puis 95 raté : ne propose rien et le dit', () => {
    startTest();
    weigh('Ouverture', '92.5');
    click('Ouverture réussie');
    weigh('Le PR', '95');
    click('Le PR échouée');
    expect(offer()).not.toBeInTheDocument();
    const stop = screen.getByText(/Bravo, .+ réussis aujourd'hui/);
    expect(stop).toHaveTextContent('Arrête-toi là');
    expect(stop).toHaveClass('text-success');
  });
});

describe('test 1RM — le curseur suit la validation du palier', () => {
  it('apparaît sous le palier fait, réussi ou raté, et pas avant', () => {
    startTest();
    const slider = (stage: string) => screen.queryByLabelText(`RPE ${stage}, Développé couché`);
    expect(screen.queryByLabelText(/^RPE /)).not.toBeInTheDocument();
    click('Mobilisation réussie');
    expect(slider('Mobilisation')).toBeInTheDocument();
    expect(slider('Activation')).not.toBeInTheDocument();
    click('Activation échouée');
    expect(slider('Activation')).toBeInTheDocument();
  });
});

describe('test 1RM — « Annuler le test »', () => {
  it('est en haut de la rampe, avant les séries, et plus en bas', () => {
    startTest();
    const cancel = screen.getByRole('button', { name: /annuler le test/i });
    const first = screen.getByRole('button', { name: 'Mobilisation réussie' });
    expect(cancel.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /annuler le test/i })).toHaveLength(1);
  });

  it('rend toujours les séries normales', () => {
    startTest();
    click(/annuler le test/i);
    expect(screen.queryByRole('button', { name: 'Le PR réussie' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Valider Série 1')).toBeInTheDocument();
  });
});
