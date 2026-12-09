import { useEffect, useRef } from 'react';

interface LeaveConfirmDialogProps {
  /** Ce qui sera perdu en quittant. */
  description: string;
  onLeave: () => void;
  onCancel: () => void;
}

// Confirmation avant de quitter une page dont la saisie n'est pas enregistrée, sur le modèle
// de celle qui s'affiche quand on quitte une séance. Le choix sans risque a le focus et la
// touche Échap annule.
const LeaveConfirmDialog = ({ description, onLeave, onCancel }: LeaveConfirmDialogProps) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    cancelRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancelRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-6 animate-fade-in" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="leave-confirm-title"
        className="popup-card"
        onClick={e => e.stopPropagation()}
      >
        <h3 id="leave-confirm-title" className="popup-title">
          Veux-tu vraiment quitter sans enregistrer ?
        </h3>
        <p className="popup-text">{description}</p>
        <div className="popup-actions">
          <button ref={cancelRef} onClick={onCancel} className="popup-main btn-neon">
            Annuler
          </button>
          <button onClick={onLeave} className="popup-quiet danger">
            Oui, quitter sans enregistrer
          </button>
        </div>
      </div>
    </div>
  );
};

export default LeaveConfirmDialog;
