import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NoteDialog from './NoteDialog';

const open = (initial = '') => {
  const onSave = vi.fn(), onClose = vi.fn();
  render(<NoteDialog name="Squat" initial={initial} onSave={onSave} onClose={onClose} />);
  return { onSave, onClose };
};

describe('note d’un exercice', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('enregistre le texte, et efface la note si elle est vide', () => {
    const { onSave, onClose } = open('Plus lourd');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Barre plus basse ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Me le rappeler la prochaine fois' }));
    expect(onSave).toHaveBeenLastCalledWith('Barre plus basse');
    expect(onClose).toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Effacer la note' }));
    expect(onSave).toHaveBeenLastCalledWith(undefined);
  });

  it('La croix ferme sans enregistrer', () => {
    const { onSave, onClose } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer sans enregistrer' }));
    expect(onClose).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('clavier ouvert : la fenêtre tient dans la partie visible, le bouton au-dessus du texte', () => {
    const vv = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0 });
    vi.stubGlobal('visualViewport', vv);
    open();
    const box = screen.getByRole('dialog').parentElement!;
    expect(box).not.toHaveAttribute('data-keyboard');
    act(() => { vv.height = window.innerHeight - 340; vv.offsetTop = 12; vv.dispatchEvent(new Event('resize')); });
    expect(box).toHaveAttribute('data-keyboard', 'open');
    expect(box).toHaveStyle({ top: '12px', height: `${window.innerHeight - 340}px` });
    const save = screen.getByRole('button', { name: 'Me le rappeler la prochaine fois' });
    expect(save.compareDocumentPosition(screen.getByRole('textbox')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
