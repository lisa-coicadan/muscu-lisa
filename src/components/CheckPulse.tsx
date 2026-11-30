import { ReactNode, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

export const PULSE_MS = 400;

// Vrai pendant un court instant quand `done` PASSE à vrai. Jamais au premier affichage (une
// séance restaurée ne clignote pas) ni à l'annulation. La classe est retirée par minuterie et
// non par `animationend` : WorkoutTab reste monté en display:none, et une classe laissée en
// place rejouerait l'animation à chaque retour sur l'onglet.
function useJustDone(done: boolean): boolean {
  const [justDone, setJustDone] = useState(false);
  const previous = useRef(done);

  useEffect(() => {
    const becameDone = done && !previous.current;
    previous.current = done;
    if (!becameDone) {
      if (!done) setJustDone(false);
      return;
    }
    setJustDone(true);
    const timer = setTimeout(() => setJustDone(false), PULSE_MS);
    return () => clearTimeout(timer);
  }, [done]);

  return justDone;
}

/** Fait pulser son contenu au moment où `done` devient vrai. */
export const Pulse = ({ done, className = 'inline-flex', children }: { done: boolean; className?: string; children: ReactNode }) => {
  const justDone = useJustDone(done);
  return <span className={`${className} ${justDone ? 'animate-set-pulse' : ''}`}>{children}</span>;
};

/** La coche de validation d'une série, commune à toutes les méthodes d'entraînement. */
const CheckPulse = ({ done, size }: { done: boolean; size: number }) => (
  <Pulse done={done}>
    <Check size={size} />
  </Pulse>
);

export default CheckPulse;
