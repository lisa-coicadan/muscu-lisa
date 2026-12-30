import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { AppData } from '@/lib/types';
import { Muscle, MusclePeriod, MUSCLES, mostWorked, MUSCLE_GOALS, MuscleGoal, muscleGoal, LOW_RETURN_SETS, muscleVolume, MuscleVolume, lastActiveWeek, plannedVolume, unknownExercises } from '@/lib/muscles';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Period, PERIOD_LABELS, shortDate } from '@/lib/statsPage';
import BodyMap from './BodyMap';
import ClassifyExercises from './ClassifyExercises';
import { focusPopup, POPUP } from './popup';
import { Tile } from './StatsUi';

const DAYS: Record<Period, MusclePeriod> = { week: 7, month: 30, quarter: 90, all: 'all' };
const num = (n: number) => n.toLocaleString('fr-FR');
const pink = (alpha: number) => `hsl(var(--muscle) / ${alpha.toFixed(2)})`;

// Corps : plus foncé = plus travaillé, jusqu'à 10 séries, quel que soit l'objectif : sinon tout serait vite foncé en Maintenir. Couleurs opaques : sur un corps
// clair, une transparence ferait paraître un muscle peu travaillé plus sombre que les autres.
const FULL_BODY_SETS = 10;
const bodyFill = (volume: MuscleVolume) => (m: Muscle) =>
  volume.sets[m]
    ? `color-mix(in srgb, hsl(var(--muscle)) ${Math.round(35 + 65 * Math.min(volume.sets[m] / FULL_BODY_SETS, 1))}%, hsl(var(--body)))`
    : undefined;

// Jauge : rose plein dans le repère, transparent en dessous et au-dessus. Le trait marque ce que
// prévoit le programme ; son étiquette reste dans la largeur, même aux deux bouts.
const Gauge = ({ value, planned, goal }: { value: number; planned?: number; goal: MuscleGoal }) => {
  const [lo, hi] = MUSCLE_GOALS[goal].range;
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
const Figures = ({ done, goal }: { done: number; goal: MuscleGoal }) => (
  <span className="mt-0.5 flex justify-between gap-2 text-xs tabular-nums text-muted-foreground">
    <span>Fait <span className="text-foreground">{num(done)}</span></span>
    <span>Conseillé {MUSCLE_GOALS[goal].advice}</span>
  </span>
);

const goalText = (g: MuscleGoal) => <>{MUSCLE_GOALS[g].label} <span className="text-muted-foreground">{MUSCLE_GOALS[g].advice} par semaine</span></>;

// Objectif du muscle, enregistré dès qu'on le touche. Même menu que le matériel d'une séance passée.
const GoalPicker = ({ value, onChange }: { value: MuscleGoal; onChange: (g: MuscleGoal) => void }) => {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <p id="muscle-goal" className="mb-1 text-xs text-muted-foreground">Choisir mon objectif (en séries)</p>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" id="muscle-goal-value" aria-labelledby="muscle-goal muscle-goal-value"
            className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-accent-blue/40 bg-background/60 px-3 text-left text-sm font-medium text-foreground">
            <span>{goalText(value)}</span>
            <ChevronDown size={14} aria-hidden className={`shrink-0 text-accent-blue transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
          </button>
        </PopoverTrigger>
        <PopoverContent aria-label="Objectif" collisionPadding={16}
          className="goal-menu w-[var(--radix-popover-trigger-width)] rounded-xl border-border bg-secondary p-1 shadow-[0_12px_32px_-8px_hsl(0_0%_0%/0.7)]">
          {(Object.keys(MUSCLE_GOALS) as MuscleGoal[]).map(g => (
            <button key={g} type="button" aria-pressed={g === value} onClick={() => { onChange(g); setOpen(false); }}
              className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm active:bg-accent-blue/20 ${g === value ? 'text-accent-blue' : 'text-foreground'}`}>
              <span>{goalText(g)}</span>
              {g === value && <Check size={16} aria-hidden className="shrink-0" />}
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </div>
  );
};

/** Mode Complet : corps touchable, détail du muscle en fenêtre, liste repliable. */
type Save = (partial: Partial<AppData>) => void;

const MuscleSection = ({ data, today, period, onUpdateData }: { data: AppData; today: string; period: Period; onUpdateData: Save }) => {
  const days = DAYS[period];
  const [picked, setPicked] = useState<Muscle | null>(null);
  const [listOpen, setListOpen] = useState(false);
  // Le contour du muscle touché s'allume avant que la fenêtre le recouvre.
  const [tapped, setTapped] = useState<Muscle | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const tap = (m: Muscle) => {
    setTapped(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPicked(m), 80);
  };
  const volume = useMemo(() => muscleVolume(data, today, days), [data, today, days]);
  const goals = data.muscleGoals;
  const planned = useMemo(() => plannedVolume(data), [data]);
  const fill = useMemo(() => bodyFill(volume), [volume]);
  const order = [...MUSCLES].sort((a, b) => volume.sets[b] - volume.sets[a]);
  const span = days === 7 ? '7 derniers jours'
    : `moyenne sur ${volume.weeks} semaine${volume.weeks > 1 ? 's' : ''} d’entraînement`;

  return (
    <section id="muscles" aria-label="Muscles" className="scroll-mt-3 space-y-3">
      <div className="glass-card space-y-3 p-3">
      <div>
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">Muscles</h3>
          <span className="text-right text-[11px] text-muted-foreground">{span}</span>
        </div>
        <BodyMap female={data.gender === 'F'} fill={fill} selected={tapped ?? undefined} onSelect={tap} />
      </div>

      <div className="border-t border-border/40 pt-1">
        <button type="button" aria-expanded={listOpen} onClick={() => setListOpen(o => !o)}
          className="flex min-h-11 w-full items-center justify-between gap-2 text-left active:brightness-125">
          <span className="text-sm font-semibold text-foreground">Tous les muscles</span>
          <ChevronDown aria-hidden className={`h-5 w-5 text-accent-blue transition-transform motion-reduce:transition-none ${listOpen ? 'rotate-180' : ''}`} />
        </button>
        {listOpen && (
          <>
            <p className="text-[11px] text-muted-foreground">séries par semaine</p>
            <ul className="divide-y divide-border/40">
              {order.map(m => (
                <li key={m}>
                  <button type="button" onClick={() => setPicked(m)}
                    className="block min-h-11 w-full py-2 text-left active:brightness-125">
                    <span className="flex items-baseline justify-between gap-2 text-sm text-foreground">
                      {m} <span className="text-[11px] text-muted-foreground">{MUSCLE_GOALS[muscleGoal(m, goals)].label}</span>
                    </span>
                    <Figures done={volume.sets[m]} goal={muscleGoal(m, goals)} />
                    <Gauge value={volume.sets[m]} planned={planned?.[m]} goal={muscleGoal(m, goals)} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      </div>

      <ClassifyExercises data={data} onUpdateData={onUpdateData} />

      <Dialog open={!!picked} onOpenChange={o => { if (!o) { setPicked(null); setTapped(null); } }}>
        {picked && (
          <DialogContent onOpenAutoFocus={focusPopup} className={POPUP}>
            <DialogTitle className="pr-10 text-sm font-bold leading-snug text-foreground">{picked}</DialogTitle>
            <DialogDescription className="text-[11px] text-muted-foreground">{span}</DialogDescription>
            <div>
              <Figures done={volume.sets[picked]} goal={muscleGoal(picked, goals)} />
              <Gauge value={volume.sets[picked]} planned={planned?.[picked]} goal={muscleGoal(picked, goals)} />
              {volume.sets[picked] >= LOW_RETURN_SETS && (
                <p className="mt-2 text-xs text-muted-foreground">À ce niveau, chaque série en plus rapporte moins.</p>
              )}
            </div>
            <GoalPicker value={muscleGoal(picked, goals)} onChange={g => onUpdateData({ muscleGoals: { ...goals, [picked]: g } })} />
            <ul className="divide-y divide-border/40">
              {volume.exercises[picked].filter(e => e.sets > 0).map(e => (
                <li key={e.name} className="flex justify-between gap-3 py-2 text-sm text-foreground">
                  <span className="min-w-0 break-words">{e.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{num(e.sets)} série{e.sets > 1 ? 's' : ''}</span>
                </li>
              ))}
              {!volume.exercises[picked].some(e => e.sets) && <li className="py-2 text-xs text-muted-foreground">Aucun exercice sur la période.</li>}
            </ul>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
};

/** Case « Muscle le plus travaillé » : suit le filtre de temps du haut (choix de Lisa). En Simple elle ouvre les deux corps ;
 *  en Complet elle descend jusqu'au corps de la page. */
export const MostWorkedTile = ({ data, today, period, simple, onUpdateData }: { data: AppData; today: string; period: Period; simple: boolean; onUpdateData: Save }) => {
  const [open, setOpen] = useState(false);
  // La période du filtre ; sans rien dedans, la dernière semaine d'entraînement, avec sa date.
  const volume = useMemo(() => {
    const chosen = muscleVolume(data, today, DAYS[period]);
    return mostWorked(chosen.sets).length ? { ...chosen, until: today } : lastActiveWeek(data, today);
  }, [data, today, period]);
  const current = volume.until === today;
  const label = current ? PERIOD_LABELS[period] : `au ${shortDate(volume.until)}`;
  const best = mostWorked(volume.sets);
  // Des exercices tous inconnus : la fenêtre doit quand même s'ouvrir pour les classer.
  const openable = best.length > 0 || unknownExercises(data).length > 0;
  const fill = useMemo(() => bodyFill(volume), [volume]);
  const goDown = () => document.getElementById('muscles')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  return (
    <>
      <Tile label="Muscle le plus travaillé"
        value={!best.length ? '—' : <span className="block break-words text-base leading-tight">{best.length < 3 ? best.join(' et ') : `${best.length} muscles`}</span>}
        hint={best.length ? `${label} ${simple ? '›' : '↓'}` : openable ? 'à classer' : 'aucune séance'}
        onClick={!simple ? goDown : openable ? () => setOpen(true) : undefined} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent onOpenAutoFocus={focusPopup} className={POPUP}>
          <DialogTitle className="pr-10 text-sm font-bold leading-snug text-foreground">{current ? `Muscles : ${PERIOD_LABELS[period]}` : `Ta dernière semaine, au ${shortDate(volume.until)}`}</DialogTitle>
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
