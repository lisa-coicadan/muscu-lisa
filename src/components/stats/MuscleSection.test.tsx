import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import StatsTab from '../StatsTab';
import { readFileSync } from 'node:fs';
import { DEFAULT_APP_DATA, type AppData, type SetLog } from '@/lib/types';

const css = readFileSync('src/index.css', 'utf8');
const set = (exerciseName: string): SetLog => ({ exerciseId: exerciseName, exerciseName, setNumber: 1, reps: 8, weight: 50, completed: true });
const data = (sets: SetLog[], extra: Partial<AppData> = {}): AppData => ({
  ...DEFAULT_APP_DATA, weeklyGoal: 3, ...extra,
  sessions: [{ id: '1', date: '2026-12-15', workoutTypeId: 't', workoutTypeName: 'T', sets, startTime: 0 }],
});
const show = (d: AppData, onUpdateData = vi.fn()) => {
  render(<StatsTab data={d} onUpdateSession={vi.fn()} onUpdateData={onUpdateData} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Volume' }));
};

beforeEach(() => {
  window.scrollTo = () => {};
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-17T12:00:00'));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Muscles à l’écran', () => {
  it('Complet : case, détail en fenêtre, liste repliée, période du filtre du haut', async () => {
    show(data([set('Curl biceps'), set('Curl biceps'), set('Crunch')]));
    expect(screen.queryByRole('group', { name: 'Période des muscles' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Mollets/ })).not.toBeInTheDocument();
    fireEvent.click(document.querySelector('[data-muscle="Abdos"]')!);
    expect(document.querySelector('[data-muscle="Abdos"].muscle-tapped')).not.toBeNull();
    expect(await screen.findByRole('dialog')).toHaveTextContent(/Abdos.*Fait 1Conseillé 5–10.*Crunch1 série/);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tous les muscles' }));
    expect(screen.getByRole('button', { name: /^Mollets\s*Progresser\s*Fait 0\s*Conseillé 5–10/ })).toBeInTheDocument();
    const down = vi.fn();
    document.getElementById('muscles')!.scrollIntoView = down;
    fireEvent.click(screen.getByRole('button', { name: /^Muscle le plus travaillé\s*Biceps/ }));
    expect(down).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Muscle le plus travaillé : suit le filtre de temps du haut', () => {
    const at = (date: string, name: string, n: number) => ({ id: date, date, workoutTypeId: 't', workoutTypeName: 'T', sets: Array.from({ length: n }, () => set(name)), startTime: 0 });
    show({ ...data([]), sessions: [at('2026-12-15', 'Crunch', 1), at('2026-12-01', 'Curl biceps', 4), at('2026-10-15', 'Mollets debout', 40)] });
    for (const [filter, muscle] of [['1 sem', 'Abdos'], ['1 mois', 'Biceps'], ['3 mois', 'Mollets'], ['Tout', 'Mollets']]) {
      fireEvent.click(screen.getByRole('button', { name: filter }));
      expect(screen.getByRole('button', { name: new RegExp(`^Muscle le plus travaillé\\s*${muscle}\\s*${filter}`) })).toBeInTheDocument();
    }
  });

  it('Exercice inconnu : on choisit un exercice qui lui ressemble, ou les muscles à la main', () => {
    const save = vi.fn();
    show(data([set('Truc maison')]), save);
    fireEvent.click(screen.getByRole('button', { name: '1 exercice à classer ›' }));
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /^Rowing\s*Dos, puis Biceps$/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(save).toHaveBeenLastCalledWith({ muscleChoices: { 'truc maison': { p: ['Dos'], s: ['Biceps'] } } });

    fireEvent.click(screen.getByRole('button', { name: '1 exercice à classer ›' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choisir les muscles moi-même ›' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fessiers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mollets' }));
    fireEvent.click(screen.getByRole('button', { name: /^Mollets/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(save).toHaveBeenLastCalledWith({ muscleChoices: { 'truc maison': { p: ['Fessiers'], s: ['Mollets'] } } });
  });

  it('le prévu du programme est écrit au-dessus de la jauge', async () => {
    show(data([set('Crunch')], { weeklyGoal: 2, workoutTypes: [{ id: 't', name: 'T', color: '', exercises: [{ id: 'c', name: 'Crunch', sets: 3, reps: 10 }] }] }));
    fireEvent.click(document.querySelector('[data-muscle="Abdos"]')!);
    expect(await screen.findByRole('dialog')).toHaveTextContent(/Fait 1Conseillé 5–10Prévu 6/);
  });

  it('la fenêtre ne liste pas les exercices à 0 série et n’en dit rien', async () => {
    const week = (i: number, sets: SetLog[]) => ({
      id: String(i), date: new Date(Date.UTC(2026, 11, 15 - 7 * i)).toISOString().slice(0, 10),
      workoutTypeId: 't', workoutTypeName: 'T', sets, startTime: 0,
    });
    show({ ...data([]), sessions: Array.from({ length: 9 }, (_, i) => week(i, i ? [set('Crunch')] : [set('Crunch'), set('Gainage')])) });
    fireEvent.click(screen.getByRole('button', { name: 'Tout' }));
    fireEvent.click(document.querySelector('[data-muscle="Abdos"]')!);
    const popup = await screen.findByRole('dialog');
    expect(popup).toHaveTextContent('Crunch1 série');
    expect(popup).not.toHaveTextContent(/Gainage|0 série|Autres exercices/);
  });

  it('le but se choisit par muscle, s’enregistre tout de suite et change le repère', async () => {
    const save = vi.fn();
    show(data([set('Crunch')], { muscleGoals: { Dos: 'priority', Abdos: 'maintain' } }), save);
    fireEvent.click(document.querySelector('[data-muscle="Abdos"]')!);
    const popup = await screen.findByRole('dialog');
    expect(popup).toHaveTextContent(/Conseillé environ 4/);
    expect(popup).not.toHaveTextContent('Des repères tirés');
    fireEvent.click(screen.getByRole('button', { name: /^Choisir mon objectif.*Maintenir environ 4 par semaine$/ }));
    const menu = within(await screen.findByRole('dialog', { name: 'Objectif' }));
    expect(menu.getAllByRole('button').map(o => [o.textContent, o.getAttribute('aria-pressed')])).toEqual([
      ['Maintenir environ 4 par semaine', 'true'], ['Progresser 5–10 par semaine', 'false'], ['Priorité 11–18 par semaine', 'false']]);
    // Le menu se déroule à l'ouverture et se replie à la fermeture.
    expect(screen.getByRole('dialog', { name: 'Objectif' })).toHaveClass('goal-menu');
    expect(css).toMatch(/\.goal-menu\[data-state="open"\] \{ animation: goal-menu-in/);
    expect(css).toMatch(/\.goal-menu\[data-state="closed"\] \{ animation: goal-menu-out/);
    fireEvent.click(menu.getByRole('button', { name: /^Priorité/ }));
    expect(screen.queryByRole('dialog', { name: 'Objectif' })).not.toBeInTheDocument();
    expect(save).toHaveBeenLastCalledWith({ muscleGoals: { Dos: 'priority', Abdos: 'priority' } });
  });

  it('le corps se fonce avec les séries, sans dépendre de l’objectif', () => {
    show(data([...Array.from({ length: 10 }, () => set('Crunch')), ...Array.from({ length: 5 }, () => set('Mollets debout'))], { muscleGoals: { Mollets: 'priority' } }));
    const fill = (m: string) => document.querySelector(`[data-muscle="${m}"]`)!.outerHTML;
    expect(fill('Abdos')).toContain('100%');
    expect(fill('Mollets')).toMatch(/6[78]%/);
  });

  it('à partir de 19 séries, une information ; pas avant', async () => {
    show(data(Array.from({ length: 19 }, () => set('Crunch')).concat(Array.from({ length: 18 }, () => set('Mollets debout')))));
    fireEvent.click(document.querySelector('[data-muscle="Abdos"]')!);
    expect(await screen.findByRole('dialog')).toHaveTextContent('chaque série en plus rapporte moins');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(document.querySelector('[data-muscle="Mollets"]')!);
    expect(await screen.findByRole('dialog')).toHaveTextContent('Fait 18');
    expect(screen.getByRole('dialog')).not.toHaveTextContent('rapporte moins');
  });

  it('Simple : une case, et une fenêtre avec les corps non touchables et les noms', () => {
    show(data([set('Crunch'), set('Curl marteau')], { experienceMode: 'simple' }));
    expect(screen.queryByRole('group', { name: 'Période des muscles' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Muscle le plus travaillé\s*3 muscles/ }));
    const popup = screen.getByRole('dialog');
    expect(popup).toHaveTextContent('Les plus travaillésBiceps, Avant-bras, Abdos');
    expect(popup).not.toHaveTextContent('Conseillé');
    expect(popup.querySelector('.cursor-pointer')).toBeNull();
  });
});
