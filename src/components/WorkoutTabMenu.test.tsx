import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';

const start = (exercises: Exercise[]) => {
  const data: AppData = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises }] };
  const onUpdateData = vi.fn();
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdateData} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
  return onUpdateData;
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const query = (name: string | RegExp) => screen.queryByRole('button', { name });

const curl: Exercise = { id: 'ex1', name: 'Curl pupitre', sets: 2, reps: 10 };
const rows: Exercise = { id: 'ex2', name: 'Rowing poulie', sets: 2, reps: 10 };

const MOVED = [
  'Activer le mode drop set pour cet exercice',
  'Lier cet exercice à un autre en superset',
  'Unilatéral / équipement pour Curl pupitre',
  'Ajouter une note pour Curl pupitre',
  'Noter le RPE pour Curl pupitre',
];

describe("menu ⋯ de la carte d'exercice en séance", () => {
  it('range les cinq actions, et laisse la poignée, l\'historique et le renommage visibles', () => {
    start([curl, rows]);
    MOVED.forEach(name => expect(query(name)).not.toBeInTheDocument());
    expect(query('Historique de Curl pupitre')).toBeInTheDocument();
    expect(query('Changer le nom de Curl pupitre pour cette séance')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Réorganiser' }).length).toBeGreaterThan(0);

    click('Options de Curl pupitre');
    MOVED.forEach(name => expect(query(name)).toBeInTheDocument());
  });

  it('place « ⋯ » sur la ligne du titre, avec la poignée, l\'historique et le renommage', () => {
    start([curl]);
    // La ligne d'en-tête d'ExerciseMenu : son contenu (le titre) puis le bouton « ⋯ ».
    const titleRow = screen.getByRole('button', { name: 'Options de Curl pupitre' }).parentElement!.parentElement!;
    expect(titleRow).toContainElement(screen.getByRole('heading', { name: 'Curl pupitre' }));
    ['Réorganiser', 'Historique de Curl pupitre', 'Changer le nom de Curl pupitre pour cette séance'].forEach(name =>
      expect(titleRow).toContainElement(screen.getByRole('button', { name })),
    );
  });

  it('colle le crayon à « ⋯ » pour laisser de la place au nom, sans réduire sa zone de 44px', () => {
    start([curl]);
    // La mise en page ne se mesure pas ici : on verrouille les réglages qui la produisent.
    const pencil = query('Changer le nom de Curl pupitre pour cette séance')!;
    expect(pencil).toHaveClass('touch-target', 'justify-end', '-ml-[30px]', '-mr-2');
    expect(pencil.parentElement!.lastElementChild).toBe(pencil);
  });

  it('note le RPE depuis le menu, et la valeur reste visible menu fermé', () => {
    start([curl]);
    click('Options de Curl pupitre');
    click('Noter le RPE pour Curl pupitre');
    click('Enregistrer');
    expect(query('Noter le RPE pour Curl pupitre')).not.toBeInTheDocument();
    expect(screen.getByText('RPE 5/10')).toBeInTheDocument();
  });

  it("ouvre le réglage d'équipement depuis le menu", () => {
    start([curl]);
    click('Options de Curl pupitre');
    click('Unilatéral / équipement pour Curl pupitre');
    expect(screen.getByLabelText('Équipement de Curl pupitre')).toBeInTheDocument();
  });

  it('existe aussi sur une carte Cluster, sans Drop set ni Lier', () => {
    start([{ id: 'ex1', name: 'Face pull', sets: 3, reps: 5, method: { type: 'cluster', trainingMax: 60 } }]);
    expect(query('Noter le RPE pour Face pull')).not.toBeInTheDocument();
    click('Options de Face pull');
    expect(query('Ajouter une note pour Face pull')).toBeInTheDocument();
    expect(query('Noter le RPE pour Face pull')).toBeInTheDocument();
    expect(query(/drop set pour cet exercice/i)).not.toBeInTheDocument();
  });

  it("n'offre pas de note RPE globale sur un mouvement Force, noté série par série", () => {
    start([{ id: 'ex1', name: 'Tractions', sets: 2, reps: 5 }]);
    click('Options de Tractions');
    expect(query('Ajouter une note pour Tractions')).toBeInTheDocument();
    expect(query('Noter le RPE pour Tractions')).not.toBeInTheDocument();
  });

  it('existe sur un superset : drop set et équipement des deux exercices dans le menu, Délier visible', () => {
    start([curl, rows]);
    click('Options de Curl pupitre');
    click('Lier cet exercice à un autre en superset');
    click('Rowing poulie');
    expect(query('Délier le superset Curl pupitre + Rowing poulie')).toBeInTheDocument();
    expect(query('Unilatéral / équipement pour Rowing poulie')).not.toBeInTheDocument();

    click('Options du superset Curl pupitre + Rowing poulie');
    expect(query('Activer le mode drop set pour ce superset')).toBeInTheDocument();
    expect(query('Unilatéral / équipement pour Curl pupitre')).toBeInTheDocument();
    expect(query('Unilatéral / équipement pour Rowing poulie')).toBeInTheDocument();
  });
});
