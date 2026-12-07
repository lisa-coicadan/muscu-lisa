import { BarChart3 } from 'lucide-react';

// L'onglet Statistiques est suspendu dans la version de tout le monde (demande de Lisa, 07/12/2026) pendant que
// la nouvelle page se termine sur « Muscu DEV ». Les données ne sont pas touchées : seul l'affichage attend.
const StatsSoon = () => (
  <div className="px-4 pt-screen pb-24 max-w-lg mx-auto min-h-[100dvh] flex flex-col items-center justify-center text-center gap-3">
    <div className="w-20 h-20 rounded-full bg-accent-blue/10 border border-accent-blue/30 flex items-center justify-center text-accent-blue" aria-hidden="true">
      <BarChart3 size={36} />
    </div>
    <h1 className="text-xl font-bold text-foreground">Statistiques</h1>
    <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">À venir : mise à jour en cours. Tes séances sont bien gardées.</p>
  </div>
);

export default StatsSoon;
