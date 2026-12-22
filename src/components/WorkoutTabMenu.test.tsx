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

// Réglages et actions rangés dans « ⋯ » : absents de la carte, disponibles dans le pop-up.
const MOVED = [
  'Activer le mode drop set pour cet exercice',
  'Lier avec Rowing poulie',
  'Unilatéral pour Curl pupitre',
  'Ajouter une note pour Curl pupitre',
];
const material = (name: string) => screen.queryByLabelText(`Matériel de ${name}`) as HTMLSelectElement | null;
const pick = (name: string, value: string) => fireEvent.change(material(name)!, { target: { value } });

describe("menu ⋯ de la carte d'exercice en séance", () => {
  it('range les réglages et actions, et laisse la poignée, l\'historique et le renommage visibles', () => {
    start([curl, rows]);
    MOVED.forEach(name => expect(query(name)).not.toBeInTheDocument());
    expect(material('Curl pupitre')).not.toBeInTheDocument();
    expect(query('Historique de Curl pupitre')).toBeInTheDocument();
    expect(query('Changer le nom de Curl pupitre pour cette séance')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Réorganiser' }).length).toBeGreaterThan(0);

    click('Options de Curl pupitre');
    MOVED.forEach(name => expect(query(name)).toBeInTheDocument());
    expect(material('Curl pupitre')).toBeInTheDocument();
  }, 20_000); // beaucoup de recherches par nom : dépasse 5 s quand toute la suite tourne en parallèle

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

  it('« Garder » enregistre le matériel choisi pour les prochaines séances', () => {
    const update = start([curl]);
    click('Options de Curl pupitre');
    pick('Curl pupitre', 'elastique');
    click('Garder pour les prochaines fois');
    const saved = update.mock.calls.map(c => c[0]).reverse().find(c => c.workoutTypes)?.workoutTypes[0].exercises[0];
    expect(saved?.equipment).toBe('elastique');
  });

  it('règle le matériel et l’unilatéral dans le pop-up, qui reste ouvert', () => {
    start([curl]);
    click('Options de Curl pupitre');
    pick('Curl pupitre', 'halteres');
    click('Unilatéral pour Curl pupitre');
    expect(material('Curl pupitre')!.value).toBe('halteres');
    expect(query('Unilatéral pour Curl pupitre')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('(pour cette séance)')).toBeInTheDocument();

    // « Non précisé » le retire ; le réglage par défaut se retrouve d'un toucher.
    pick('Curl pupitre', '');
    expect(material('Curl pupitre')!.value).toBe('');
    click('Revenir au réglage par défaut');
    expect(query('Unilatéral pour Curl pupitre')).toHaveAttribute('aria-pressed', 'false');
  });

  it('« Drop set » montre « + Drop set » sous chaque série, comme avant', () => {
    start([curl]);
    click('Options de Curl pupitre');
    expect(query(/^Drop set après/)).not.toBeInTheDocument();
    click('Activer le mode drop set pour cet exercice');
    const plus = screen.getAllByRole('button', { name: /\+ Drop set/ });
    expect(plus).toHaveLength(curl.sets);
    fireEvent.click(plus[1]);
    expect(screen.getByText('Drop 1')).toBeInTheDocument();
  });

  it('met « Note » tout en haut, et les exercices à lier deux par ligne', () => {
    start([curl, rows]);
    click('Options de Curl pupitre');
    const note = query('Ajouter une note pour Curl pupitre')!;
    const buttons = Array.from(screen.getByRole('dialog', { hidden: true }).querySelectorAll('button'));
    expect(buttons[0]).toBe(note);
    const link = query('Lier avec Rowing poulie')!;
    expect(link.parentElement).toHaveClass('grid-cols-2');
    expect(link).toHaveClass('min-h-11');
  });

  it('« Lier en superset avec » montre tous les exercices, sans liste qui défile', () => {
    const others = Array.from({ length: 9 }, (_, i): Exercise => ({ id: `o${i}`, name: `Exercice ${i + 1}`, sets: 1, reps: 10 }));
    start([curl, ...others]);
    click('Options de Curl pupitre');
    const links = screen.getAllByRole('button', { name: /^Lier avec/ });
    expect(links).toHaveLength(9);
    expect(links[0].parentElement!.className).not.toMatch(/max-h|overflow/);
  });

  it('propose les six matériels dans un menu déroulant, à part de l’unilatéral', () => {
    start([curl]);
    click('Options de Curl pupitre');
    const select = material('Curl pupitre')!;
    expect([...select.options].map(o => o.textContent)).toEqual(['Non précisé', 'Barre', 'Haltères', 'Machine', 'Smith', 'Poulie', 'Élastique']);
    expect(select).toHaveClass('min-h-11');
    expect(select).not.toContainElement(query('Unilatéral pour Curl pupitre'));
  });

  it('existe aussi sur une carte Cluster, sans Drop set ni Lier', () => {
    start([{ id: 'ex1', name: 'Face pull', sets: 3, reps: 5, method: { type: 'cluster', trainingMax: 60 } }]);
    click('Options de Face pull');
    expect(query('Ajouter une note pour Face pull')).toBeInTheDocument();
    expect(query(/drop set pour cet exercice/i)).not.toBeInTheDocument();
    expect(query(/^Lier avec/)).not.toBeInTheDocument();
    expect(material('Face pull')).toBeInTheDocument();
  });

  it('ne contient plus la note d’effort, demandée sur la carte', () => {
    start([curl]);
    click('Options de Curl pupitre');
    expect(query(/RPE/)).not.toBeInTheDocument();
  });

  it('existe sur un superset : drop set et matériel des deux exercices dans le pop-up, Délier visible', () => {
    start([curl, rows]);
    click('Options de Curl pupitre');
    click('Lier avec Rowing poulie');
    expect(query('Délier le superset Curl pupitre + Rowing poulie')).toBeInTheDocument();
    expect(query('Unilatéral pour Rowing poulie')).not.toBeInTheDocument();

    click('Options du superset Curl pupitre + Rowing poulie');
    ['Unilatéral pour Curl pupitre', 'Unilatéral pour Rowing poulie', 'Activer le mode drop set pour ce superset'].forEach(name =>
      expect(query(name)).toBeInTheDocument(),
    );
    expect(material('Rowing poulie')).toBeInTheDocument();
    click('Activer le mode drop set pour ce superset');
    fireEvent.click(screen.getAllByRole('button', { name: /\+ Drop set/ })[1]);
    expect(screen.getByText('Drop 1')).toBeInTheDocument();
  });
});
