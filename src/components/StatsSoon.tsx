import type { ComponentProps } from 'react';
import { BarChart3 } from 'lucide-react';
import StatsTabClassic from './StatsTabClassic';

// Version de tout le monde, en attendant la nouvelle page Statistiques (demande de Lisa, 07/12/2026) :
// l'ancienne page dès 2 séances enregistrées (muscu ou cardio), une invitation à revenir avant.
const StatsSoon = (props: ComponentProps<typeof StatsTabClassic>) => {
  if (props.data.sessions.length + (props.data.cardioSessions?.length ?? 0) >= 2) return <StatsTabClassic {...props} />;
  return (
    <div className="px-4 pt-screen pb-24 max-w-lg mx-auto min-h-[100dvh] flex flex-col items-center justify-center text-center gap-3">
      <div className="w-20 h-20 rounded-full bg-accent-blue/10 border border-accent-blue/30 flex items-center justify-center text-accent-blue" aria-hidden="true">
        <BarChart3 size={36} />
      </div>
      <h1 className="text-xl font-bold text-foreground">Statistiques</h1>
      <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">Reviens ici quand tu auras enregistré plus de séances.</p>
    </div>
  );
};

export default StatsSoon;
