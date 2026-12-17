import { Smartphone } from 'lucide-react';

// L'iPhone ignore l'orientation « portrait » du manifest : un site ne peut pas bloquer la
// rotation. Téléphone couché, on couvre donc l'app (qui reste en marche dessous, chrono
// compris). Affichage piloté par la règle `.rotate-notice` d'index.css.
const RotateNotice = () => (
  <div className="rotate-notice fixed inset-0 z-[9999] flex-col items-center justify-center gap-3 bg-background text-foreground">
    <Smartphone size={40} className="text-accent-blue" aria-hidden="true" />
    <p className="text-sm font-semibold">Remets ton téléphone à la verticale</p>
  </div>
);

export default RotateNotice;
