import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export const SAVED_CHECK_MS = 1200;

// Petite tuile en verre affichée un instant après « Enregistrer la séance » : le cercle se
// dessine, puis la coche, avec le nom de la séance. Elle ne bloque rien (pointer-events-none)
// et disparaît seule. Rendue dans <body> comme RestTimer, pour qu'aucun parent animé ne
// déplace ce calque fixe. La vibration courte accompagne la coche sur les téléphones qui la
// permettent.
const SavedCheckOverlay = ({ onDone, detail }: { onDone: () => void; detail?: string }) => {
  // Réf : le parent recrée la fonction à chaque rendu, la minuterie ne doit pas repartir.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const timer = setTimeout(() => onDoneRef.current(), SAVED_CHECK_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const vibrate = setTimeout(() => navigator.vibrate?.(12), 380);
    return () => clearTimeout(vibrate);
  }, []);

  return createPortal(
    <div role="status" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 pointer-events-none animate-saved-veil">
      <div className="popup-card saved-tile text-center">
        <svg className="saved-ring mx-auto mb-3 h-20 w-20" viewBox="0 0 84 84" aria-hidden="true">
          <circle cx="42" cy="42" r="36" transform="rotate(-90 42 42)" />
          <path d="M27 43l11 11 20-22" />
        </svg>
        <span className="block text-[1.0625rem] font-bold tracking-tight text-foreground">Séance enregistrée</span>
        {detail && <span className="mt-0.5 block text-xs text-muted-foreground">{detail}</span>}
      </div>
    </div>,
    document.body,
  );
};

export default SavedCheckOverlay;
