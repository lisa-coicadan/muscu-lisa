import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';

export const SAVED_CHECK_MS = 1100;

// Grande coche affichée un instant après « Enregistrer la séance ». Elle ne bloque rien
// (pointer-events-none) et disparaît seule. Rendue dans <body> comme RestTimer, pour qu'aucun
// parent animé ne déplace ce calque fixe.
const SavedCheckOverlay = ({ onDone }: { onDone: () => void }) => {
  // Réf : le parent recrée la fonction à chaque rendu, la minuterie ne doit pas repartir.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const timer = setTimeout(() => onDoneRef.current(), SAVED_CHECK_MS);
    return () => clearTimeout(timer);
  }, []);

  return createPortal(
    <div role="status" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 pointer-events-none animate-saved-veil">
      <span className="flex h-24 w-24 items-center justify-center rounded-full bg-success text-success-foreground shadow-[0_0_40px_hsl(var(--success)/0.6)] animate-saved-pop">
        <Check size={52} strokeWidth={3} aria-hidden="true" />
      </span>
      <span className="sr-only">Séance enregistrée</span>
    </div>,
    document.body,
  );
};

export default SavedCheckOverlay;
