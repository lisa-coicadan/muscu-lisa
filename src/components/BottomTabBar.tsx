import { Calendar, Dumbbell, BarChart3, UserRound, Users } from 'lucide-react';

interface BottomTabBarProps {
  activeTab: number;
  onTabChange: (tab: number) => void;
  // Completed-sets fraction (0-1) of the live session, or null/undefined when none is in
  // progress — shown as a thin fill along the top edge of the bar, visible from any tab.
  sessionProgress?: number | null;
  // Version d'essai : un cinquième onglet « Moi » (compte, notifications, réglages avancés).
  withMe?: boolean;
}

// Séance (index 1) est l'action principale : toujours en magenta, comme le bouton
// d'enregistrement de Strava. Les autres onglets s'allument en cyan quand ils sont actifs.
// Avec l'onglet Moi, Séance passe au milieu : Calendrier, Stats, Séance, Amis, Moi.
const MIDDLE_SEANCE = [0, 2, 1, 3, 4];
const tabs = [
  { icon: Calendar, label: 'Calendrier' },
  { icon: Dumbbell, label: 'Séance', primary: true },
  { icon: BarChart3, label: 'Stats' },
  { icon: Users, label: 'Amis' },
  { icon: UserRound, label: 'Moi' },
];

const BottomTabBar = ({ activeTab, onTabChange, sessionProgress, withMe }: BottomTabBarProps) => {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-card/90 backdrop-blur-xl border-t border-border safe-bottom">
      {sessionProgress != null && (
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-secondary/50 overflow-hidden">
          <div
            className="h-full bg-success transition-all duration-300"
            style={{ width: `${Math.round(sessionProgress * 100)}%`, boxShadow: '0 0 6px hsl(var(--success) / 0.7)' }}
          />
        </div>
      )}
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto">
        {(withMe ? MIDDLE_SEANCE : [0, 1, 2, 3]).map((i) => {
          const tab = tabs[i];
          const active = activeTab === i;
          const color = tab.primary ? 'text-primary' : active ? 'text-accent-blue' : 'text-tab-inactive';
          const glow = tab.primary
            ? 'drop-shadow-[0_0_6px_hsl(var(--primary)/0.7)]'
            : 'drop-shadow-[0_0_6px_hsl(var(--accent-blue)/0.7)]';
          return (
            <button
              key={tab.label}
              onClick={() => onTabChange(i)}
              aria-current={active ? 'page' : undefined}
              className="touch-target flex flex-col items-center justify-center gap-0.5 flex-1 transition-colors"
            >
              <tab.icon
                size={22}
                className={`${color} ${active ? glow : ''}`}
                strokeWidth={active ? 2.5 : 1.8}
              />
              <span className={`text-[10px] ${active ? 'font-bold' : 'font-medium'} ${color}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomTabBar;
