import { Activity, Bike, Flame, Footprints, Sparkles, TrendingUp, Waves } from 'lucide-react';

// Une activité ou une machine de cardio, une icône : la même partout dans l'onglet Amis.
const ICONS: Record<string, typeof Bike> = {
  'Course à pied': Footprints, Natation: Waves, Vélo: Bike, Hyrox: Flame,
  Tapis: Footprints, Escaliers: TrendingUp, Rameur: Waves, Elliptique: Activity,
};

const CardioIcon = ({ activity, size, className }: { activity?: string; size: number; className?: string }) => {
  const Icon = ICONS[activity ?? ''] ?? Sparkles;
  return <Icon size={size} className={className} aria-hidden="true" />;
};

export default CardioIcon;
