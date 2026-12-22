import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { describe, it, expect } from 'vitest';
import { vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { openTestDay } from '@/test/session';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const start = (exercises: Exercise[]) => {
  const data = { ...DEFAULT_APP_DATA, forceExercises: [...FORCE_ELIGIBLE_MOVEMENTS], workoutTypes: [{ id: 'wt1', name: 'Test', color: '189 94% 55%', exercises }] } as AppData;
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  click(/démarrer la séance/i);
};
// Les boutons mis en magenta, désignés par leur étiquette (ou leur texte).
const next = () => [...document.querySelectorAll('.set-next, .set-next-box')].map(b => b.getAttribute('aria-label') ?? b.textContent);

describe('la prochaine série en magenta', () => {
  it('exercice simple : une seule coche magenta, qui avance', () => {
    start([{ id: 'a', name: 'Curl pupitre', sets: 3, reps: 10 }]);
    expect(next()).toEqual(['Valider Série 1']);
    click('Valider Série 1');
    expect(next()).toEqual(['Valider Série 2']);
    click('Valider Série 2');
    click('Valider Série 3');
    expect(next()).toEqual([]);
  });

  it('suit la dernière série faite quand une est sautée, et passe par les échauffements', () => {
    start([{ id: 'a', name: 'Curl pupitre', sets: 3, reps: 10 }]);
    click(/^Échauffement/);
    expect(next()).toEqual(['Valider l\'échauffement 1']);
    click('Valider Série 2');
    expect(next()).toEqual(['Valider Série 3']);
  });

  it('une par carte, et le point de progression correspondant en magenta', () => {
    start([{ id: 'a', name: 'Curl pupitre', sets: 2, reps: 10 }, { id: 'b', name: 'Mollets debout', sets: 2, reps: 15 }]);
    expect(next()).toHaveLength(2);
    expect(document.querySelectorAll('span.w-2.bg-secondary.border-primary')).toHaveLength(2);
    expect(document.querySelectorAll('span.w-2.bg-primary')).toHaveLength(0);
  });

  it('5/3/1 : la coche avance, échec compris', () => {
    start([{ id: 'a', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 80, currentWeek: 1, currentCycle: 1 } }]);
    expect(next()).toEqual(['Valider la série 1']);
    click(/^Série 1 échouée/);
    expect(next()).toEqual(['Valider la série 2']);
  });

  it('Cluster : la prochaine mini-série', () => {
    start([{ id: 'a', name: 'Développé militaire', sets: 3, reps: 6, method: { type: 'cluster', trainingMax: 40 } }]);
    const minis = () => [...document.querySelectorAll('[data-cluster-series] button[aria-pressed]')];
    expect(minis()[0]).toHaveClass('set-next-box');
    fireEvent.click(minis()[0]);
    expect(minis()[1]).toHaveClass('set-next-box');
    expect(next()).toHaveLength(1);
  });

  it('EMOM : la prochaine minute', () => {
    start([{ id: 'a', name: 'Tractions lestées', sets: 8, reps: 2, method: { type: 'emom', trainingMax: 15 } }]);
    expect(next()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /^Min 1 ·/ }));
    expect(screen.getByRole('button', { name: /^Min 2 ·/ })).toHaveClass('set-next-box');
  });

  it('superset : le prochain tour', () => {
    start([
      { id: 'a', name: 'Rowing barre', sets: 2, reps: 8, supersetGroupId: 'g', supersetRole: 'A' },
      { id: 'b', name: 'Curl pupitre', sets: 2, reps: 10, supersetGroupId: 'g', supersetRole: 'B' },
    ]);
    expect(next()).toEqual(['Valider la série 1']);
    click('Valider la série 1');
    expect(next()).toEqual(['Valider la série 2']);
  });

  it('test 1RM : le prochain palier', () => {
    start([{ id: 'a', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 80, currentWeek: 1, currentCycle: 1 } }]);
    openTestDay();
    click(/lancer/i);
    expect(next()).toHaveLength(1);
    expect(next()[0]).toMatch(/réussie$/);
  });
});
