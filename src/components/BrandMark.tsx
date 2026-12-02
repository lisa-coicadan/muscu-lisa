import { useId } from 'react';
import { BRAND_GRADIENT, BRAND_RECTS, BRAND_ROTATION, BRAND_STOPS } from '@/lib/brandMark';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

// Le logo de l'app (dessin défini dans src/lib/brandMark.ts), avec un halo discret.
const BrandMark = ({ size = 96, className = '' }: BrandMarkProps) => {
  const flowId = `bm-flow-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} role="img" aria-label="Muscu Lisa">
      <defs>
        <linearGradient id={flowId} {...BRAND_GRADIENT} gradientUnits="userSpaceOnUse">
          {BRAND_STOPS.map(s => <stop key={s.offset} offset={s.offset} stopColor={s.color} />)}
        </linearGradient>
      </defs>
      <g style={{ filter: 'drop-shadow(0 0 6px hsl(262 83% 66% / 0.45))' }}>
        <g transform={BRAND_ROTATION}>
          {BRAND_RECTS.map(r => <rect key={`${r.x}-${r.y}`} {...r} fill={`url(#${flowId})`} />)}
        </g>
      </g>
    </svg>
  );
};

export default BrandMark;
