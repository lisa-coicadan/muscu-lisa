import { useCallback, useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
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
const query = (name: string | RegExp) => screen.queryByRole('button', { name }) ?? screen.queryByRole('switch', { name });
const flip = (name: string) => fireEvent.click(screen.getByRole('switch', { name }));
const closeMenu = () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

const curl: Exercise = { id: 'ex1', name: 'Curl pupitre', sets: 2, reps: 10 };
const rows: Exercise = { id: 'ex2', name: 'Rowing poulie', sets: 2, reps: 10 };

// Réglages et actions rangés dans « ⋯ » : absents de la carte, disponibles dans le pop-up.
const MOVED = [
  'Activer le mode drop set pour cet exercice',
  'Lier avec Rowing poulie',
  'Unilatéral pour Curl pupitre',
];
const material = (name: string) => query(new RegExp(`^Matériel de ${name} :`));
const pick = (name: string, label: string) => { fireEvent.click(material(name)!); click(label); };

describe("menu ⋯ de la carte d'exercice en séance", () => {
  it('range les réglages et actions, et laisse la poignée, l\'historique, la note et le renommage visibles', () => {
    start([curl, rows]);
    MOVED.forEach(name => expect(query(name)).not.toBeInTheDocument());
    expect(material('Curl pupitre')).not.toBeInTheDocument();
    expect(query('Historique de Curl pupitre')).toBeInTheDocument();
    expect(query('Ajouter une note pour Curl pupitre')).toBeInTheDocument();
    expect(query('Changer le nom de Curl pupitre pour cette séance')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Réorganiser' }).length).toBeGreaterThan(0);

    click('Options de Curl pupitre');
    MOVED.forEach(name => expect(query(name)).toBeInTheDocument());
    expect(material('Curl pupitre')).toBeInTheDocument();
  }, 20_000); // beaucoup de recherches par nom : dépasse 5 s quand toute la suite tourne en parallèle

  it('place « ⋯ » sur la ligne du titre, avec la poignée et le renommage', () => {
    start([curl]);
    // La ligne d'en-tête d'ExerciseMenu : son contenu (le titre) puis le bouton « ⋯ ».
    const titleRow = screen.getByRole('button', { name: 'Options de Curl pupitre' }).parentElement!.parentElement!;
    expect(titleRow).toContainElement(screen.getByRole('heading', { name: 'Curl pupitre' }));
    ['Réorganiser', 'Changer le nom de Curl pupitre pour cette séance'].forEach(name =>
      expect(titleRow).toContainElement(screen.getByRole('button', { name })),
    );
  });

  it('colle le crayon au nom qu’il change, sans réduire sa zone de 44px', () => {
    start([curl]);
    // La mise en page ne se mesure pas ici : on verrouille les réglages qui la produisent.
    const pencil = query('Changer le nom de Curl pupitre pour cette séance')!;
    expect(pencil).toHaveClass('touch-target', 'justify-start');
    expect(pencil.previousElementSibling).toBe(screen.getByRole('heading', { name: 'Curl pupitre' }));
  });

  it('« Garder » enregistre le matériel choisi pour les prochaines séances', () => {
    const update = start([curl]);
    click('Options de Curl pupitre');
    pick('Curl pupitre', 'Élastique');
    click('Garder pour les prochaines fois');
    const saved = update.mock.calls.map(c => c[0]).reverse().find(c => c.workoutTypes)?.workoutTypes[0].exercises[0];
    expect(saved?.equipment).toBe('elastique');
  });

  it('« Garder » ne change pas le matériel des séries déjà faites', () => {
    const onSave = vi.fn();
    // L'app rend au composant le programme modifié, comme dans Index.
    const App = () => {
      const [data, setData] = useState<AppData>({ ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ ...curl, equipment: 'barre' }] }] });
      const update = useCallback((patch: Partial<AppData>) => setData(d => ({ ...d, ...patch })), []);
      return <WorkoutTab data={data} onSaveSession={onSave} onUpdateData={update} />;
    };
    render(<App />);
    click(/démarrer la séance/i);
    const weight = screen.getAllByLabelText(/^Poids .*Curl pupitre/)[0];
    fireEvent.change(weight, { target: { value: '30' } });
    fireEvent.blur(weight);
    fireEvent.click(screen.getAllByRole('button', { name: /^Valider .*1/i })[0]);
    click('Options de Curl pupitre');
    pick('Curl pupitre', 'Haltères');
    click('Garder pour les prochaines fois');
    closeMenu();
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    const saved = onSave.mock.calls[0][0].sets.filter((x: { isWarmup?: boolean }) => !x.isWarmup);
    expect(saved.map((x: { equipment?: string }) => x.equipment)).toEqual(['barre', ...saved.slice(1).map(() => 'halteres')]);
  });

  it('règle le matériel et l’unilatéral dans le pop-up, qui reste ouvert', () => {
    start([curl]);
    click('Options de Curl pupitre');
    pick('Curl pupitre', 'Haltères');
    flip('Unilatéral pour Curl pupitre');
    expect(material('Curl pupitre')).toHaveTextContent('Haltères');
    expect(query('Unilatéral pour Curl pupitre')).toBeChecked();
    expect(screen.getByText('(pour cette séance)')).toBeInTheDocument();

    // « Non précisé » le retire ; le réglage par défaut se retrouve d'un toucher.
    pick('Curl pupitre', 'Non précisé');
    expect(material('Curl pupitre')).toHaveTextContent('Choisir');
    click('Revenir au réglage par défaut');
    expect(query('Unilatéral pour Curl pupitre')).not.toBeChecked();
  });

  it('« Drop set » montre « + Drop set » sous chaque série, comme avant', () => {
    start([curl]);
    click('Options de Curl pupitre');
    expect(query(/^Drop set après/)).not.toBeInTheDocument();
    flip('Activer le mode drop set pour cet exercice');
    closeMenu();
    const plus = screen.getAllByRole('button', { name: /\+ Drop set/ });
    expect(plus).toHaveLength(curl.sets);
    fireEvent.click(plus[1]);
    expect(screen.getByText('Drop 1')).toBeInTheDocument();
  });

  it('laisse « Note » sur la carte, et met les exercices à lier deux par ligne', () => {
    start([curl, rows]);
    click('Options de Curl pupitre');
    expect(screen.getByRole('dialog', { hidden: true })).not.toContainElement(screen.getByRole('button', { name: 'Ajouter une note pour Curl pupitre', hidden: true }));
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
    // Rien de déroulé à l'ouverture de « ⋯ » : seulement quand on touche la ligne.
    const choices = ['Non précisé', 'Barre', 'Haltères', 'Machine', 'Smith', 'Poulie', 'Élastique'];
    choices.forEach(label => expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument());
    expect(document.querySelector('select')).toBeNull();
    expect(material('Curl pupitre')).toHaveClass('min-h-11');
    fireEvent.click(material('Curl pupitre')!);
    const list = screen.getByRole('button', { name: 'Barre' }).closest('ul')!;
    expect([...list.querySelectorAll('button')].map(o => o.textContent)).toEqual(choices);
    expect(list).not.toContainElement(query('Unilatéral pour Curl pupitre'));
  });

  it('existe aussi sur une carte Cluster, sans Drop set ni Lier', () => {
    start([{ id: 'ex1', name: 'Face pull', sets: 3, reps: 5, method: { type: 'cluster', trainingMax: 60 } }]);
    expect(query('Ajouter une note pour Face pull')).toBeInTheDocument();
    click('Options de Face pull');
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
    flip('Activer le mode drop set pour ce superset');
    closeMenu();
    fireEvent.click(screen.getAllByRole('button', { name: /\+ Drop set/ })[1]);
    expect(screen.getByText('Drop 1')).toBeInTheDocument();
  });

  it('superset : chaque drop se range sous son exercice, avec sa poubelle et le « + » dessous', () => {
    start([curl, rows]);
    click('Options de Curl pupitre');
    click('Lier avec Rowing poulie');
    click('Options du superset Curl pupitre + Rowing poulie');
    flip('Activer le mode drop set pour ce superset');
    closeMenu();
    const column = (name: string) => screen.getByLabelText(`Poids série 1, ${name} (kg)`).parentElement!.parentElement!;
    const add = (name: string) => fireEvent.click(within(column(name)).getByRole('button', { name: /\+ Drop set/ }));
    add('Rowing poulie');
    add('Rowing poulie');
    add('Curl pupitre');

    const left = within(column('Curl pupitre'));
    const right = within(column('Rowing poulie'));
    expect(left.getAllByText(/^Drop \d$/).map(e => e.textContent)).toEqual(['Drop 1']);
    expect(right.getAllByText(/^Drop \d$/).map(e => e.textContent)).toEqual(['Drop 1', 'Drop 2']);
    expect(left.getByLabelText('Poids Drop 1 A, Curl pupitre (kg)')).toBeInTheDocument();
    expect(right.getByLabelText('Répétitions Drop 2 B, Rowing poulie')).toBeInTheDocument();
    const plus = right.getByRole('button', { name: /\+ Drop set/ });
    expect(right.getByText('Drop 2').compareDocumentPosition(plus) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const bin = right.getByRole('button', { name: 'Supprimer Drop 2 B' });
    expect(bin).toHaveClass('touch-target');
    fireEvent.click(bin);
    expect(right.queryByText('Drop 2')).not.toBeInTheDocument();
    expect(left.getByText('Drop 1')).toBeInTheDocument();
  });

  it('superset : une ligne pour les deux, puis une colonne par exercice avec ce qui le concerne', () => {
    start([curl, rows]);
    click('Options de Curl pupitre');
    click('Lier avec Rowing poulie');
    const shared = query('Options du superset Curl pupitre + Rowing poulie')!.parentElement!.parentElement!;
    ['Délier', 'Note', '2 séries'].forEach(text => expect(shared).toHaveTextContent(text));
    ['Curl pupitre', 'Rowing poulie'].forEach(name => {
      const column = within(screen.getByRole('group', { name }));
      expect(column.getByText(name)).toBeInTheDocument();
      expect(column.getByRole('button', { name: `Historique de ${name}` })).toHaveTextContent('Historique');
      expect(column.getByRole('button', { name: /^Matériel/ })).toBeInTheDocument();
    });
    // Un seul accès à l'historique par exercice : plus rien à côté du nom dans les séries.
    expect(screen.getAllByText('Curl pupitre').filter(el => el.closest('button'))).toHaveLength(1);
  });

  it('range la poubelle d’une série juste avant sa coche', () => {
    start([curl]);
    const bin = query('Supprimer Série 1')!;
    expect(bin).toHaveClass('ml-auto');
    expect(bin.nextElementSibling).toBe(query('Valider Série 1'));
  });
});
