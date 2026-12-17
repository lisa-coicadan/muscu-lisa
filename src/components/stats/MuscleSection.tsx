import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { AppData } from '@/lib/types';
import { Muscle, MusclePeriod, MUSCLES, mostWorked, muscleTarget, muscleVolume, MuscleVolume, lastActiveWeek, plannedVolume, unknownExercises } from '@/lib/muscles';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { shortDate } from '@/lib/statsPage';
import BodyMap from './BodyMap';
import ClassifyExercises from './ClassifyExercises';
import { focusPopup, POPUP } from './popup';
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

// Jauge : rose plein dans le repère, transparent en dessous et au-dessus. Le trait marque ce que
// prévoit le programme ; son étiquette reste dans la largeur, même aux deux bouts.
const Gauge = ({ value, planned, target: [lo, hi] }: { value: number; planned?: number; target: [number, number] }) => {
  const scale = Math.max(hi * 4 / 3, planned ?? 0);
  const at = ((planned ?? 0) / scale) * 100;
  return (
    <span className="block">
      {planned !== undefined && (
        <span className="relative mt-0.5 block h-4 text-[11px] tabular-nums text-foreground">
          <span className="absolute whitespace-nowrap" style={{ left: `${at}%`, transform: `translateX(-${at}%)` }}>Prévu {num(planned)}</span>
        </span>
      )}
      <span className="relative mt-1 block h-2 rounded bg-secondary" aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${Math.min(value / scale, 1) * 100}%`, background: pink(value >= lo && value <= hi ? 1 : 0.38) }} />
        <span className="absolute -inset-y-0.5 rounded border border-foreground/25"
          style={{ left: `${(lo / scale) * 100}%`, width: `${((hi - lo) / scale) * 100}%` }} />
        {planned !== undefined && (
          <span className="absolute -inset-y-1 w-0.5 rounded bg-foreground" style={{ left: `${at}%`, transform: `translateX(-${at}%)` }} />
        )}
      </span>
    </span>
  );
};

// Au-dessus de la jauge : ce qui est fait et le repère conseillé.
const Figures = ({ done, target: [lo, hi] }: { done: number; target: [number, number] }) => (
  <span className="mt-0.5 flex justify-between gap-2 text-xs tabular-nums text-muted-foreground">
    <span>Fait <span className="text-foreground">{num(done)}</span></span>
    <span>Conseillé {lo}–{hi}</span>
  </span>
);

/** Mode Complet : corps touchable, détail du muscle en fenêtre, liste repliable. */
type Save = (partial: Partial<AppData>) => void;

const MuscleSection = ({ data, today, onUpdateData }: { data: AppData; today: string; onUpdateData: Save }) => {
  const [days, setDays] = useState<MusclePeriod>(7);
  const [picked, setPicked] = useState<Muscle | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const volume = useMemo(() => muscleVolume(data, today, days), [data, today, days]);
  const goal = data.weeklyGoal;
  const planned = useMemo(() => plannedVolume(data), [data]);
  const fill = useMemo(() => bodyFill(volume, goal), [volume, goal]);
  const order = [...MUSCLES].sort((a, b) => volume.sets[b] - volume.sets[a]);
  const span = days === 7 ? '7 derniers jours'
    : `moyenne sur ${volume.weeks} semaine${volume.weeks > 1 ? 's' : ''} d’entraînement`;

  return (
    <section id="muscles" aria-label="Muscles" className="scroll-mt-3 space-y-3">
      <div className="glass-card space-y-3 p-3">
      <div role="group" aria-label="Période des muscles" className="flex rounded-2xl bg-secondary p-1">
        {PERIODS.map(([d, label]) => (
          <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
            className={`min-h-11 flex-1 rounded-xl text-xs font-semibold transition-transform active:scale-[0.97] ${days === d ? 'bg-card text-foreground' : 'text-muted-foreground'}`}>
            {label}
          </button>
        ))}
      </div>

      <div>
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">Muscles</h3>
          <span className="text-right text-[11px] text-muted-foreground">{span}</span>
        </div>
        <BodyMap female={data.gender === 'F'} fill={fill} selected={picked ?? undefined} onSelect={setPicked} />
      </div>

      <div className="border-t border-border/40 pt-1">
        <button type="button" aria-expanded={listOpen} onClick={() => setListOpen(o => !o)}
          className="flex min-h-11 w-full items-center justify-between gap-2 text-left active:brightness-125">
          <span className="text-sm font-semibold text-foreground">Tous les muscles</span>
          <ChevronDown aria-hidden className={`h-4 w-4 text-muted-foreground transition-transform motion-reduce:transition-none ${listOpen ? 'rotate-180' : ''}`} />
        </button>
        {listOpen && (
          <>
            <p className="text-[11px] text-muted-foreground">séries par semaine</p>
            <ul className="divide-y divide-border/40">
              {order.map(m => (
                <li key={m}>
                  <button type="button" onClick={() => setPicked(m)}
                    className="block min-h-11 w-full py-2 text-left active:brightness-125">
                    <span className="block text-sm text-foreground">{m}</span>
                    <Figures done={volume.sets[m]} target={muscleTarget(m, goal)} />
                    <Gauge value={volume.sets[m]} planned={planned?.[m]} target={muscleTarget(m, goal)} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      </div>

      <ClassifyExercises data={data} onUpdateData={onUpdateData} />

      <Dialog open={!!picked} onOpenChange={o => { if (!o) setPicked(null); }}>
        {picked && (
          <DialogContent onOpenAutoFocus={focusPopup} className={POPUP}>
            <DialogTitle className="pr-10 text-sm font-bold leading-snug text-foreground">{picked}</DialogTitle>
            <DialogDescription className="text-[11px] text-muted-foreground">{span}</DialogDescription>
            <div>
              <Figures done={volume.sets[picked]} target={muscleTarget(picked, goal)} />
              <Gauge value={volume.sets[picked]} planned={planned?.[picked]} target={muscleTarget(picked, goal)} />
            </div>
            <ul className="divide-y divide-border/40">
              {volume.exercises[picked].map(e => (
                <li key={e.name} className="flex justify-between gap-3 py-2 text-sm text-foreground">
                  <span className="min-w-0 break-words">{e.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{num(e.sets)} série{e.sets > 1 ? 's' : ''}</span>
                </li>
              ))}
              {!volume.exercises[picked].length && <li className="py-2 text-xs text-muted-foreground">Aucun exercice sur la période.</li>}
            </ul>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
};

/** Case « Muscle le plus travaillé » (7 derniers jours). En Simple elle ouvre les deux corps ;
 *  en Complet elle descend jusqu'au corps de la page. */
export const MostWorkedTile = ({ data, today, simple, onUpdateData }: { data: AppData; today: string; simple: boolean; onUpdateData: Save }) => {
  const [open, setOpen] = useState(false);
  const volume = useMemo(() => lastActiveWeek(data, today), [data, today]);
  const current = volume.until === today;
  const period = current ? '7 jours' : `au ${shortDate(volume.until)}`;
  const best = mostWorked(volume.sets);
  // Des exercices tous inconnus : la fenêtre doit quand même s'ouvrir pour les classer.
  const openable = best.length > 0 || unknownExercises(data).length > 0;
  const fill = useMemo(() => bodyFill(volume, data.weeklyGoal), [volume, data.weeklyGoal]);
  const goDown = () => document.getElementById('muscles')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  return (
    <>
      <Tile label="Muscle le plus travaillé"
        value={!best.length ? '—' : <span className="block break-words text-base leading-tight">{best.length < 3 ? best.join(' et ') : `${best.length} muscles`}</span>}
        hint={best.length ? `${period} ${simple ? '›' : '↓'}` : openable ? 'à classer' : 'aucune séance'}
        onClick={!simple ? goDown : openable ? () => setOpen(true) : undefined} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent onOpenAutoFocus={focusPopup} className={POPUP}>
          <DialogTitle className="pr-10 text-sm font-bold leading-snug text-foreground">{current ? 'Muscles des 7 derniers jours' : `Ta dernière semaine, au ${shortDate(volume.until)}`}</DialogTitle>
          <DialogDescription className="sr-only">Les muscles les plus travaillés sont les plus foncés.</DialogDescription>
          <BodyMap female={data.gender === 'F'} fill={fill} />
          <div>
            <p className="text-[11px] text-muted-foreground">{best.length > 1 ? 'Les plus travaillés' : 'Le plus travaillé'}</p>
            <p className="text-base text-foreground">{best.join(', ') || '—'}</p>
          </div>
          <div><ClassifyExercises data={data} onUpdateData={onUpdateData} /></div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default MuscleSection;
