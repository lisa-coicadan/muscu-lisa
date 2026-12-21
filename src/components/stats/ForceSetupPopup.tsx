import { ReactNode, useState } from 'react';
import ForceExercisesPicker from '../ForceExercisesPicker';

// Onglet Force sans aucun exercice choisi : la page reste visible mais floue derrière une
// pop-up qu'on ne peut pas fermer, la même que « Exercices en Force » dans Réglages. On peut
// toujours passer aux autres onglets ; « Terminé » enregistre le choix (au moins un exercice).
const ForceSetupPopup = ({ onSave, children }: { onSave: (list: string[]) => void; children: ReactNode }) => {
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <div className="grid">
      <div aria-hidden className="col-start-1 row-start-1 pointer-events-none select-none opacity-40 blur-[2px]">{children}</div>
      <section aria-label="Choisir les exercices en Force"
        className="col-start-1 row-start-1 self-start glass-card bg-card/95 p-4 shadow-2xl animate-fade-in motion-reduce:animate-none">
        <ForceExercisesPicker value={picked} onChange={setPicked} onDone={() => onSave(picked)} doneDisabled={picked.length === 0} />
      </section>
    </div>
  );
};

export default ForceSetupPopup;
