import { memo } from 'react';
import { BODY } from '@/lib/bodyPaths';
import type { Muscle } from '@/lib/muscles';

// Face et dos (ou un seul côté avec `only`, sans légende). `fill` donne la couleur d'un muscle travaillé ; sans `onSelect`, rien n'est touchable.
const BodyMap = ({ female, fill, selected, onSelect, height = 'h-[21rem]', only }: {
  only?: 'front' | 'back';
  height?: string;
  female: boolean; fill: (m: Muscle) => string | undefined; selected?: Muscle; onSelect?: (m: Muscle) => void;
}) => (
  <div role="img" aria-label={only ? (only === 'front' ? 'Corps de face' : 'Corps de dos') : 'Corps de face et de dos'} className="flex gap-2">
    {(only ? [only] : ['front', 'back'] as const).map(side => {
      const view = BODY[female ? 'female' : 'male'][side];
      return (
        <figure key={side} className="m-0 flex-1 text-center">
          <svg viewBox={view.viewBox} className={`block ${height} w-full`} aria-hidden>
            {view.parts.map((p, i) => (
              // Chaque tracé reste séparé : mis bout à bout, leurs départs relatifs se décalent.
              <g key={i} data-muscle={p.muscle ?? undefined}
                onClick={onSelect && p.muscle ? () => onSelect(p.muscle!) : undefined}
                // Planche de salle : corps clair, muscles travaillés en couleur.
                style={{ fill: (p.muscle && fill(p.muscle)) || `hsl(var(--body) / ${p.hair ? 0.45 : 1})` }}
                stroke={p.muscle && selected === p.muscle ? '#fff' : undefined} strokeWidth={8}
                className={[onSelect && p.muscle ? 'cursor-pointer' : '', p.muscle && selected === p.muscle ? 'muscle-tapped' : ''].join(' ').trim() || undefined}>
                {p.d.map((d, j) => <path key={j} d={d} />)}
              </g>
            ))}
          </svg>
          {!only && <figcaption className="text-[11px] text-muted-foreground">{side === 'front' ? 'Face' : 'Dos'}</figcaption>}
        </figure>
      );
    })}
  </div>
);

export default memo(BodyMap);
