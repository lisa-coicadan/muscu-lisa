import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Petit bandeau qui monte du bas de l'écran (au-dessus de la barre d'onglets) après une
 * action qu'on peut annuler. Il glisse pour apparaître et pour disparaître.
 */
const UndoToast = ({ open, message, onUndo }: { open: boolean; message: string; onUndo: () => void }) => {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const [text, setText] = useState(message);
  useEffect(() => {
    if (open) {
      setText(message);
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(raf);
    }
    setShown(false);
    const t = setTimeout(() => setMounted(false), 400);
    return () => clearTimeout(t);
  }, [open, message]);
  if (!mounted) return null;
  return createPortal(
    <div className={`undo-toast ${shown ? 'shown' : ''}`}>
      <div role="status" className="popup-card popup-wide popup-toast">
        <span className="text-sm text-foreground">{text}</span>
        <button onClick={onUndo} className="min-h-[3rem] px-4 font-bold text-accent-blue">Annuler</button>
      </div>
    </div>,
    document.body,
  );
};

export default UndoToast;
