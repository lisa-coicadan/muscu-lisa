import BodyMap from '@/components/stats/BodyMap';
import type { Muscle } from '@/lib/muscles';

// Petit corps de face et de dos : les muscles travaillés pendant UNE séance, d'autant plus foncés
// qu'ils ont fait de séries (4 séries et plus : pleine couleur). Rien si la séance n'en a pas.
const SessionBody = ({ muscles, female }: { muscles?: Partial<Record<string, number>>; female?: boolean }) => {
  if (!muscles || !Object.values(muscles).some((n) => (n ?? 0) > 0)) return null;
  const fill = (m: Muscle) => {
    const n = muscles[m] ?? 0;
    return n > 0 ? `color-mix(in srgb, hsl(var(--muscle)) ${Math.round(40 + 60 * Math.min(n / 4, 1))}%, hsl(var(--body)))` : undefined;
  };
  return (
    <div className="mx-auto mt-3 w-40" aria-label="Muscles travaillés">
      <BodyMap female={!!female} fill={fill} height="h-32" />
      <p className="mt-1 text-center text-[11px] text-muted-foreground">Muscles travaillés</p>
    </div>
  );
};

export default SessionBody;
