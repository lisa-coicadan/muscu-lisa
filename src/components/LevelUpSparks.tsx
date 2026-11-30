import { CSSProperties, ReactNode, useEffect, useState } from 'react';

export const SPARKS_MS = 1200;
const SPARK_COUNT = 14;
const COLORS = ['hsl(var(--accent-blue))', 'hsl(var(--accent-purple))', 'hsl(var(--primary))'];

// Célébration d'un nouveau niveau : l'encart rebondit et des éclats aux trois couleurs
// jaillissent, une seule fois. Tout est retiré ensuite — l'écran de fin de séance vit dans
// WorkoutTab (display:none au changement d'onglet), une animation laissée là rejouerait.
const LevelUpSparks = ({ children }: { children: ReactNode }) => {
  const [celebrating, setCelebrating] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setCelebrating(false), SPARKS_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="relative">
      <div className={celebrating ? 'animate-level-pop' : ''}>{children}</div>
      {celebrating && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 motion-reduce:hidden">
          {Array.from({ length: SPARK_COUNT }, (_, i) => {
            const angle = (i / SPARK_COUNT) * 2 * Math.PI;
            return (
              <span
                key={i}
                data-spark
                className="absolute left-1/2 top-1/2 h-2 w-2 rounded-full opacity-0 animate-spark"
                style={{
                  '--spark-x': `${Math.round(Math.cos(angle) * 150)}px`,
                  '--spark-y': `${Math.round(Math.sin(angle) * 80)}px`,
                  backgroundColor: COLORS[i % COLORS.length],
                } as CSSProperties}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

export default LevelUpSparks;
