import { useMemo, useState } from 'react';
import type { AppData } from '@/lib/types';
import { Muscle, MusclePeriod, MUSCLES, mostWorked, muscleTarget, muscleVolume, MuscleVolume } from '@/lib/muscles';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import BodyMap from './BodyMap';
import { Tile } from './StatsUi';

const PERIODS: [MusclePeriod, string][] = [[7, '7 jours'], [30, '1 mois'], [90, '3 mois']];
const num = (n: number) => n.toLocaleString('fr-FR');
const pink = (alpha: number) => `hsl(var(--muscle) / ${alpha.toFixed(2)})`;

// Corps : plus foncé = plus travaillé, jusqu'au bas du repère. Couleurs opaques : sur un corps
// clair, une transparence ferait paraître un muscle peu travaillé plus sombre que les autres.
const bodyFill = (volume: MuscleVolume, goal: number) => (m: Muscle) =>
  volume.sets[m]
    ? `color-mix(in srgb, hsl(var(--muscle)) ${Math.round(35 + 65 * Math.min(volume.sets[m] / muscleTarget(m, goal)[0], 1))}%, hsl(var(--body)))`
    : undefined;

// Jauge : rose plein dans le repère, transparent en dessous et au-dessus.
const Gauge = ({ value, target: [lo, hi] }: { value: number; target: [number, number] }) => {
  const scale = hi * 4 / 3;
  return (
    <span className="relative mt-1.5 block h-2 rounded bg-secondary" aria-hidden>
      <span className="absolute inset-y-0 left-0 rounded transition-[width] duration-300 motion-reduce:transition-none"
        style={{ width: `${Math.min(value / scale, 1) * 100}%`, background: pink(value >= lo && value <= hi ? 1 : 0.38) }} />
      <span className="absolute -inset-y-0.5 rounded border border-foreground/25"
        style={{ left: `${(lo / scale) * 100}%`, width: `${((hi - lo) / scale) * 100}%` }} />
    </span>
  );
};

const Count = ({ value, target }: { value: number; target: [number, number] }) => (
  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{num(value)} / {target[0]}–{target[1]}</span>
);

/** Mode Complet : corps touchable, détail du muscle, jauges. */
const MuscleSection = ({ data, today }: { data: AppData; today: string }) => {
  const [days, setDays] = useState<MusclePeriod>(7);
  const [picked, setPicked] = useState<Muscle | null>(null);
  const volume = useMemo(() => muscleVolume(data, today, days), [data, today, days]);
  const goal = data.weeklyGoal;
  const fill = useMemo(() => bodyFill(volume, goal), [volume, goal]);
  const order = [...MUSCLES].sort((a, b) => volume.sets[b] - volume.sets[a]);
  const selected = picked ?? order[0];
  const span = days === 7 ? '7 derniers jours' : `moyenne par semaine, ${days === 30 ? '1 mois' : '3 mois'}`;

  return (
    <section aria-label="Muscles" className="space-y-3">
      <div role="group" aria-label="Période des muscles" className="flex rounded-2xl bg-secondary p-1">
        {PERIODS.map(([d, label]) => (
          <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
            className={`min-h-11 flex-1 rounded-xl text-xs font-semibold transition-transform active:scale-[0.97] ${days === d ? 'bg-card text-foreground' : 'text-muted-foreground'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="glass-card p-3">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">Muscles</h3>
          <span className="text-[11px] text-muted-foreground">{span}</span>
        </div>
        <BodyMap female={data.gender === 'F'} fill={fill} selected={selected} onSelect={setPicked} />
      </div>

      <div className="glass-card p-3" aria-live="polite" role="region" aria-label="Détail du muscle">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">{selected}</h3>
          <Count value={volume.sets[selected]} target={muscleTarget(selected, goal)} />
        </div>
        <Gauge value={volume.sets[selected]} target={muscleTarget(selected, goal)} />
        <ul className="mt-2 divide-y divide-border/40">
          {volume.exercises[selected].map(e => (
            <li key={e.name} className="flex justify-between gap-3 py-2 text-sm text-foreground">
              <span className="min-w-0 break-words">{e.name}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{num(e.sets)} série{e.sets > 1 ? 's' : ''}</span>
            </li>
          ))}
          {!volume.exercises[selected].length && <li className="py-2 text-xs text-muted-foreground">Aucun exercice sur la période.</li>}
        </ul>
      </div>

      <div className="glass-card p-3">
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">Tous les muscles</h3>
          <span className="text-[11px] text-muted-foreground">séries par semaine / objectif</span>
        </div>
        <ul className="divide-y divide-border/40">
          {order.map(m => (
            <li key={m}>
              <button type="button" aria-pressed={m === selected} onClick={() => setPicked(m)}
                className="block min-h-11 w-full py-2 text-left active:brightness-125">
                <span className="flex items-baseline justify-between gap-2 text-sm text-foreground">
                  {m}<Count value={volume.sets[m]} target={muscleTarget(m, goal)} />
                </span>
                <Gauge value={volume.sets[m]} target={muscleTarget(m, goal)} />
              </button>
            </li>
          ))}
        </ul>
        {volume.unknown.length > 0 && (
          <p className="pt-2 text-[11px] text-muted-foreground">Exercices non reconnus, non comptés : {volume.unknown.join(', ')}</p>
        )}
      </div>
    </section>
  );
};

/** Mode Simple : une case, et les deux corps sur les 7 derniers jours. */
export const MostWorkedTile = ({ data, today }: { data: AppData; today: string }) => {
  const [open, setOpen] = useState(false);
  const volume = useMemo(() => muscleVolume(data, today, 7), [data, today]);
  const best = mostWorked(volume.sets);
  const fill = useMemo(() => bodyFill(volume, data.weeklyGoal), [volume, data.weeklyGoal]);
  return (
    <>
      <Tile label="Muscle le plus travaillé"
        value={!best.length ? '—' : <span className="block break-words text-base leading-tight">{best.length < 3 ? best.join(' et ') : `${best.length} muscles`}</span>}
        hint={best.length ? '7 jours ›' : 'rien sur 7 jours'}
        onClick={best.length ? () => setOpen(true) : undefined} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
          className="outline-none max-h-[90vh] w-[calc(100%-2rem)] max-w-sm gap-3 overflow-y-auto rounded-2xl bg-card p-4 [&>button]:right-1 [&>button]:top-1 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center">
          <DialogTitle className="pr-10 text-sm font-bold leading-snug text-foreground">Muscles des 7 derniers jours</DialogTitle>
          <DialogDescription className="sr-only">Les muscles les plus travaillés sont les plus foncés.</DialogDescription>
          <BodyMap female={data.gender === 'F'} fill={fill} />
          <div>
            <p className="text-[11px] text-muted-foreground">{best.length > 1 ? 'Les plus travaillés' : 'Le plus travaillé'}</p>
            <p className="text-base text-foreground">{best.join(', ')}</p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default MuscleSection;
