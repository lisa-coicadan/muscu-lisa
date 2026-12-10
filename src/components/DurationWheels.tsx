import { useLayoutEffect, useRef } from 'react';

const ROW = 40;
const VISIBLE = 5; // lignes visibles : 2 au-dessus, la choisie au milieu, 2 en dessous
const PAD = ((VISIBLE - 1) / 2) * ROW;

// Une molette à la façon du minuteur iPhone : le chiffre choisi est au milieu, les autres
// s'estompent et se courbent comme sur un cylindre. Elle ne tourne pas en rond : on part du
// 0 tout en haut, et rien n'apparaît au-dessus. Le champ masqué reste la porte d'entrée des
// lecteurs d'écran et du clavier.
const Wheel = ({ label, unit, max, value, onChange }: { label: string; unit: string; max: number; value: number; onChange: (v: number) => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  const indexOf = () => Math.min(max, Math.max(0, Math.round((ref.current?.scrollTop ?? 0) / ROW)));

  // Chaque chiffre s'incline, rapetisse et pâlit selon sa distance au milieu.
  const paint = () => {
    const el = ref.current;
    if (!el) return;
    const top = el.scrollTop;
    Array.from(el.querySelectorAll<HTMLElement>('[data-row]')).forEach(row => {
      const d = (Number(row.dataset.row) * ROW - top) / ROW;
      const a = Math.min(Math.abs(d), 3);
      row.style.transform = `rotateX(${Math.max(-70, Math.min(70, -d * 26))}deg) scale(${1 - a * 0.08})`;
      row.style.opacity = String(Math.max(0, 1 - a * 0.42));
      row.style.fontWeight = a < 0.5 ? '500' : '400';
    });
  };

  useLayoutEffect(() => {
    if (ref.current && indexOf() !== value) ref.current.scrollTop = value * ROW;
    paint();
  }, [value, max]);

  const handleScroll = () => {
    paint();
    const next = indexOf();
    if (next !== value) onChange(next);
  };

  return (
    <div className="relative flex-1">
      <div
        ref={ref}
        onScroll={handleScroll}
        aria-hidden="true"
        data-wheel={label}
        style={{ height: ROW * VISIBLE, perspective: 400 }}
        className="w-full touch-pan-y overflow-y-auto overscroll-contain snap-y snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div style={{ paddingTop: PAD, paddingBottom: PAD }}>
          {Array.from({ length: max + 1 }, (_, i) => (
            <div
              key={i}
              data-row={i}
              onClick={() => ref.current?.scrollTo?.({ top: i * ROW, behavior: 'smooth' })}
              style={{ height: ROW }}
              className="snap-center flex items-center justify-end pr-1 w-1/2 text-[22px] tabular-nums text-foreground/70 will-change-transform"
            >
              {i}
            </div>
          ))}
        </div>
      </div>
      <span className="pointer-events-none absolute left-1/2 ml-1.5 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">{unit}</span>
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
      <div className="pointer-events-none absolute inset-x-0 rounded-xl bg-secondary" style={{ top: PAD, height: ROW }} />
      <div className="relative flex w-full">
        <Wheel label="Heures" unit="h" max={23} value={h} onChange={v => onChange(v * 3600 + m * 60 + s)} />
        <Wheel label="Minutes" unit="min" max={59} value={m} onChange={v => onChange(h * 3600 + v * 60 + s)} />
        {withSeconds && <Wheel label="Secondes" unit="s" max={59} value={s} onChange={v => onChange(h * 3600 + m * 60 + v)} />}
      </div>
    </div>
  );
};

export default DurationWheels;
