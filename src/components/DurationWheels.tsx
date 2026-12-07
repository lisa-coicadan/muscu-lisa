import { useLayoutEffect, useRef } from 'react';

const ROW = 36;
const COPIES = 5; // la liste est répétée pour que la molette tourne sans fin
const MIDDLE = 2;

// Une molette à la façon du minuteur iPhone : on fait défiler, le chiffre du milieu compte.
// Le champ masqué reste la porte d'entrée des lecteurs d'écran et du clavier.
const Wheel = ({ label, unit, max, value, onChange }: { label: string; unit: string; max: number; value: number; onChange: (v: number) => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  const count = max + 1;
  const indexOf = () => Math.round((ref.current?.scrollTop ?? 0) / ROW);

  useLayoutEffect(() => {
    // Au premier affichage aussi (index 0) : sans ça, rien au-dessus du 0.
    if (ref.current && (indexOf() % count !== value || indexOf() === 0)) ref.current.scrollTop = (MIDDLE * count + value) * ROW;
  }, [value, count]);

  const settle = useRef<number>();
  const handleScroll = () => {
    const next = indexOf() % count;
    if (next !== value) onChange(next);
    window.clearTimeout(settle.current);
    // Une fois arrêtée, on la replace sans que ça se voie sur la copie du milieu.
    settle.current = window.setTimeout(() => {
      if (ref.current) ref.current.scrollTop = (MIDDLE * count + (indexOf() % count)) * ROW;
    }, 150);
  };

  return (
    <div className="relative flex-1">
      <div
        ref={ref}
        onScroll={handleScroll}
        aria-hidden="true"
        data-wheel={label}
        className="h-[180px] w-full touch-pan-y overflow-y-auto overscroll-contain snap-y snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(transparent,black_38%,black_62%,transparent)]"
      >
        <div className="py-[72px]">
          {Array.from({ length: count * COPIES }, (_, i) => (
            <div
              key={i}
              onClick={() => ref.current?.scrollTo?.({ top: i * ROW, behavior: 'smooth' })}
              className="h-9 snap-center flex items-center justify-center font-mono text-xl text-foreground"
            >
              {i % count}
            </div>
          ))}
        </div>
      </div>
      <span className="pointer-events-none absolute left-[calc(50%+1rem)] top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">{unit}</span>
      <input
        type="number"
        aria-label={label}
        min={0}
        max={max}
        value={value}
        onChange={e => onChange(Math.min(max, Math.max(0, parseInt(e.target.value, 10) || 0)))}
        className="sr-only"
      />
    </div>
  );
};

interface DurationWheelsProps {
  totalSeconds: number;
  onChange: (totalSeconds: number) => void;
  withSeconds?: boolean;
}

const DurationWheels = ({ totalSeconds, onChange, withSeconds }: DurationWheelsProps) => {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return (
    <div className="relative flex rounded-xl">
      <div className="pointer-events-none absolute inset-x-0 top-[72px] h-9 rounded-lg bg-secondary" />
      <div className="relative flex w-full">
        <Wheel label="Heures" unit="h" max={23} value={h} onChange={v => onChange(v * 3600 + m * 60 + s)} />
        <Wheel label="Minutes" unit="min" max={59} value={m} onChange={v => onChange(h * 3600 + v * 60 + s)} />
        {withSeconds && <Wheel label="Secondes" unit="s" max={59} value={s} onChange={v => onChange(h * 3600 + m * 60 + v)} />}
      </div>
    </div>
  );
};

export default DurationWheels;
