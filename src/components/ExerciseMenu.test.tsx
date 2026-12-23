import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ExerciseMenu, { ExerciseMenuAction } from './ExerciseMenu';

const actions = (over: Partial<ExerciseMenuAction> = {}): ExerciseMenuAction[] => [
  { key: 'drop', label: 'Drop set', ariaLabel: 'Activer le mode drop set pour cet exercice', icon: null, onSelect: vi.fn(), ...over },
  { key: 'note', label: 'Note', icon: null, onSelect: vi.fn() },
];

const toggle = () => screen.getByRole('button', { name: 'Options de Dips lestés' });

describe('ExerciseMenu — actions secondaires rangées dans « ⋯ »', () => {
  it('cache les actions tant que le menu est fermé', () => {
    render(<ExerciseMenu label="Options de Dips lestés" actions={actions()} />);
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(toggle()).toHaveClass('touch-target');
    expect(screen.queryByText('Drop set')).not.toBeInTheDocument();
  });

  it('les montre toutes à l\'ouverture, sur des lignes de 44 px', () => {
    render(<ExerciseMenu label="Options de Dips lestés" actions={actions()} />);
    fireEvent.click(toggle());
    expect(screen.getByRole('button', { name: 'Note' })).toHaveClass('min-h-11');
    expect(screen.getByRole('button', { name: 'Activer le mode drop set pour cet exercice' })).toBeInTheDocument();
  });

  it('lance l\'action choisie puis se referme', () => {
    const list = actions();
    render(<ExerciseMenu label="Options de Dips lestés" actions={list} />);
    fireEvent.click(toggle());
    fireEvent.click(screen.getByRole('button', { name: 'Note' }));
    expect(list[1].onSelect).toHaveBeenCalledTimes(1);
    expect(list[0].onSelect).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Note' })).not.toBeInTheDocument();
  });

  it('signale menu fermé ce qui est réglé', () => {
    const { container } = render(<ExerciseMenu label="Options de Dips lestés" actions={actions({ active: true, detail: 'RPE 7' })} />);
    expect(screen.getByText('RPE 7')).toBeInTheDocument();
    expect(container.querySelector('[data-active-dot]')).not.toBeNull();
  });

  it("n'annonce comme bascule que les actions qui s'activent et se désactivent", () => {
    render(<ExerciseMenu label="Options de Dips lestés" actions={actions({ toggle: true, active: true })} />);
    fireEvent.click(toggle());
    expect(screen.getByRole('switch', { name: 'Activer le mode drop set pour cet exercice' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Note' })).not.toHaveAttribute('aria-pressed');
  });

  it('s’ouvre sans activer aucun réglage, et entoure « ⋯ » d’un rond bleu', () => {
    render(<ExerciseMenu label="Options de Dips lestés" actions={actions()} />);
    fireEvent.click(toggle());
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
    expect(screen.getByRole('button', { name: 'Options de Dips lestés', hidden: true })).toHaveClass('rounded-full', 'data-[state=open]:bg-accent-blue/15');
  });

  it('flotte par-dessus la carte : la liste est rendue hors du flux, rien ne se décale', () => {
    const { container } = render(<ExerciseMenu label="Options de Dips lestés" actions={actions()} />);
    const before = container.innerHTML.length;
    fireEvent.click(toggle());
    const item = screen.getByRole('button', { name: 'Note', hidden: true });
    expect(container).not.toContainElement(item);
    expect(container.querySelector('ul')).toBeNull();
    expect(Math.abs(container.innerHTML.length - before)).toBeLessThan(120); // seuls les attributs du bouton changent
  });

  it('se referme avec Échap sans lancer d\'action', () => {
    const list = actions();
    render(<ExerciseMenu label="Options de Dips lestés" actions={list} />);
    fireEvent.click(toggle());
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByText('Note')).not.toBeInTheDocument();
    expect(list[0].onSelect).not.toHaveBeenCalled();
    expect(list[1].onSelect).not.toHaveBeenCalled();
  });

  it('place les actions « en tête » avant les réglages, les autres après', () => {
    const list = actions();
    list[1].first = true;
    render(<ExerciseMenu label="Options de Dips lestés" actions={list} panel={() => <p>Réglages</p>} />);
    fireEvent.click(toggle());
    const note = screen.getByRole('button', { name: 'Note' });
    const settings = screen.getByText('Réglages');
    const drop = screen.getByRole('button', { name: 'Activer le mode drop set pour cet exercice' });
    expect(note.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(settings.compareDocumentPosition(drop) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("n'affiche ni point ni valeur quand rien n'est réglé", () => {
    const { container } = render(<ExerciseMenu label="Options de Dips lestés" actions={actions()} />);
    expect(container.querySelector('[data-active-dot]')).toBeNull();
  });
});
