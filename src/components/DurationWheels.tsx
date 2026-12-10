import { useEffect, useLayoutEffect, useRef } from 'react';

const ROW = 40;
const VISIBLE = 5; // lignes visibles : 2 au-dessus, la choisie au milieu, 2 en dessous
const PAD = ((VISIBLE - 1) / 2) * ROW;

// Une molette à la façon du minuteur iPhone : le chiffre choisi est au milieu, les autres
// s'estompent et se courbent comme sur un cylindre. Elle ne tourne pas en rond : on part du
// 0 tout en haut, et rien n'apparaît au-dessus. Le champ masqué reste la porte d'entrée des
// lecteurs d'écran et du clavier.
const Wheel = ({ label, unit, max, value, onChange }: { label: string; unit: string; max: number; value: number; onChange: (v: number) => void }) => {
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const wheelTimer = useRef(0);
  const pos = useRef(value * ROW); // position en pixels, de 0 (tout en haut) à max × ROW
  const anim = useRef<number>();
  const drag = useRef<{ y: number; moved: number; samples: { t: number; y: number }[] } | null>(null);
  const shown = useRef(value);
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  const clamp = (p: number) => Math.min(max * ROW, Math.max(0, p));

  // Chaque chiffre s'incline, rapetisse et pâlit selon sa distance au milieu.
  const paint = () => {
    if (strip.current) strip.current.style.transform = `translateY(${-pos.current}px)`;
    box.current?.querySelectorAll<HTMLElement>('[data-row]').forEach(row => {
      const d = (Number(row.dataset.row) * ROW - pos.current) / ROW;
      const a = Math.min(Math.abs(d), 3);
      row.style.transform = `rotateX(${Math.max(-70, Math.min(70, -d * 26))}deg) scale(${1 - a * 0.08})`;
      row.style.opacity = String(Math.max(0, 1 - a * 0.42));
      row.style.fontWeight = a < 0.5 ? '500' : '400';
    });
  };

  const moveTo = (p: number) => {
    pos.current = clamp(p);
    paint();
    const idx = Math.round(pos.current / ROW);
    if (idx !== shown.current) { shown.current = idx; latest.current.onChange(idx); }
  };

  const stop = () => { if (anim.current) cancelAnimationFrame(anim.current); anim.current = undefined; };

  // Glisse jusqu'à un cran, en ralentissant comme le minuteur d'Apple : plus le geste est
  // vif, plus la molette file loin et longtemps.
  const glideTo = (target: number) => {
    stop();
    const from = pos.current, dist = target - from;
    if (Math.abs(dist) < 0.5) { moveTo(target); return; }
    const duration = Math.min(2600, 380 + Math.abs(dist) * 1.6);
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      moveTo(from + dist * (1 - Math.pow(1 - t, 4)));
      anim.current = t < 1 ? requestAnimationFrame(step) : undefined;
    };
    anim.current = requestAnimationFrame(step);
  };

  useLayoutEffect(() => {
    // Valeur changée de l'extérieur (champ clavier, autre type de sport…) : on se replace.
    if (!drag.current && !anim.current && Math.round(pos.current / ROW) !== value) { pos.current = value * ROW; shown.current = value; }
    paint();
  }, [value, max]);
  useEffect(() => stop, []);

  const onPointerDown = (e: React.PointerEvent) => {
    stop();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { y: e.clientY, moved: 0, samples: [{ t: performance.now(), y: e.clientY }] };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    d.y = e.clientY;
    d.moved += Math.abs(dy);
    d.samples.push({ t: performance.now(), y: e.clientY });
    if (d.samples.length > 6) d.samples.shift();
    moveTo(pos.current - dy);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved < 6) {
      // Un simple toucher sur un chiffre : la molette vient s'y poser.
      const rect = box.current!.getBoundingClientRect();
      const offset = e.clientY - rect.top - (PAD + ROW / 2);
      glideTo(clamp(Math.round((pos.current + offset) / ROW) * ROW));
      return;
    }
    const first = d.samples[0], last = d.samples[d.samples.length - 1];
    const dt = Math.max(1, last.t - first.t);
    const velocity = performance.now() - last.t > 80 ? 0 : -(last.y - first.y) / dt; // px/ms, vers le bas = positif
    glideTo(clamp(Math.round((pos.current + velocity * 1000) / ROW) * ROW));
  };
  // Souris / pavé tactile (ordinateur)
  const onWheel = (e: React.WheelEvent) => {
    stop();
    moveTo(pos.current + e.deltaY);
    window.clearTimeout(wheelTimer.current);
    wheelTimer.current = window.setTimeout(() => glideTo(Math.round(pos.current / ROW) * ROW), 120);
  };

  return (
    <div className="relative flex-1">
      <div
        ref={box}
        aria-hidden="true"
        data-wheel={label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        style={{ height: ROW * VISIBLE, perspective: 400, touchAction: 'none' }}
        className="w-full cursor-grab select-none overflow-hidden"
      >
        <div ref={strip} style={{ paddingTop: PAD, paddingBottom: PAD }}>
          {Array.from({ length: max + 1 }, (_, i) => (
            <div
              key={i}
              data-row={i}
              style={{ height: ROW }}
              className="flex items-center justify-end pr-1 w-1/2 text-[22px] tabular-nums text-foreground/70 will-change-transform"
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
