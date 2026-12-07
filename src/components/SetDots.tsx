import { Pulse } from './CheckPulse';

interface SetDotsProps {
  /** One entry per set, true = completed. */
  states: boolean[];
  /** Position de la prochaine série à faire, au contour magenta ; -1 quand elle n'est pas ici. */
  next?: number;
  className?: string;
}

// Compact row of workflow dots summarizing an exercise's sets at a glance — the same
// orbit-dot language as BrandMark/OrbitRing, here strung along a line instead of a
// ring. Done sets glow green (the app's one "validated step" signal), the next one to do
// has a magenta outline ("you are here"), everything else stays dim.
const SetDots = ({ states, next = -1, className = '' }: SetDotsProps) => {
  if (states.length === 0) return null;
  return (
    <div className={`relative flex items-center gap-2 ${className}`}>
      <div className="absolute left-0.5 right-0.5 top-1/2 h-px bg-border -translate-y-1/2" />
      {states.map((done, i) => (
        <Pulse key={i} done={done} className="relative inline-flex shrink-0">
          <span
            className={`w-2 h-2 rounded-full transition-colors ${
              done ? 'bg-success glow-success' : i === next ? 'bg-secondary border border-primary' : 'bg-secondary border border-border'
            }`}
          />
        </Pulse>
      ))}
    </div>
  );
};

export default SetDots;
