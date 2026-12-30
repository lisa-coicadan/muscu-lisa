import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, Maximize, Minus, Plus, Share2 } from 'lucide-react';
import type { AppData } from '@/lib/types';
import { isSimpleMode } from '@/lib/experienceMode';
import { todayIso } from '@/lib/today';
import { loadShareFonts } from '@/hooks/useSessionShare';
import {
  datesOfYear, filterYear, isCurrentMonth, monthColumns, yearCell, yearColumns, yearDays, yearRange, yearTotals,
  type YearFilter,
} from '@/lib/yearView';
import CalendarHeader from './CalendarHeader';
import YearFullScreen from './YearFullScreen';
import YearShare from './YearShare';
import { dotStyle } from './yearDot';

interface YearViewProps { data: AppData; onClose: () => void }

const MONTHS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const FILTERS: { id: YearFilter; label: string; off: string; on: string }[] = [
  { id: 'all', label: 'Tout', off: 'border-border text-muted-foreground', on: 'border-foreground/70 text-foreground' },
  // Leur couleur sert de légende aux points.
  { id: 'strength', label: 'Muscu', off: 'border-primary/45 text-primary', on: 'border-primary bg-primary/20 text-primary' },
  { id: 'cardio', label: 'Cardio', off: 'border-accent-blue/45 text-accent-blue', on: 'border-accent-blue bg-accent-blue/20 text-accent-blue' },
];

// Largeur d'une semaine, en px. La plus petite montre l'année entière, quel que soit l'écran.
const DEFAULT_SIZE = 22;
const MAX_SIZE = 32;
const STEPS = [12.5, DEFAULT_SIZE, MAX_SIZE];
const HEAD = 44; // noms des mois
const EDGE = 16; // marge droite de la page, que la bande recouvre
/** En dessous, il n'y a la place que pour l'initiale du mois. */
const ROOMY = 11;

/** « Mon année » : un point par jour, à faire défiler et à zoomer. */
const YearView = ({ data, onClose }: YearViewProps) => {
  const [today] = useState(() => todayIso());
  const { first, last } = yearRange(data, today);
  const [year, setYear] = useState(last);
  const [filter, setFilter] = useState<YearFilter>('all');
  const [size, setSize] = useState(DEFAULT_SIZE);
  const [fullScreen, setFullScreen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const simple = isSimpleMode(data);
  const days = useMemo(() => filterYear(yearDays(data, year, today, simple), filter), [data, year, today, simple, filter]);
  const totals = yearTotals(days);
  const columns = yearColumns(year);
  useEffect(() => { void loadShareFonts(); }, []);

  const strip = useRef<HTMLDivElement>(null);
  const smallest = () => Math.min(STEPS[0] - 1, ((strip.current?.clientWidth || 346) - EDGE) / columns);
  // Semaine à garder au même endroit de la bande pendant un zoom : { col, at (px depuis la gauche) }.
  const anchor = useRef<{ col: number; at: number } | null>(null);
  const zoomTo = (next: number, at?: number, col?: number) => {
    const el = strip.current;
    const x = at ?? (el?.clientWidth ?? 0) / 2;
    anchor.current = { col: col ?? ((el?.scrollLeft ?? 0) + x) / size, at: x };
    setSize(Math.min(MAX_SIZE, Math.max(smallest(), next)));
  };
  useLayoutEffect(() => {
    if (strip.current && anchor.current) strip.current.scrollLeft = anchor.current.col * size - anchor.current.at;
    anchor.current = null;
  }, [size]);
  // À l'ouverture : les dernières semaines, aujourd'hui à droite.
  useLayoutEffect(() => {
    const el = strip.current;
    if (el) el.scrollLeft = (year === last ? yearCell(today).col + 2 : columns) * size - el.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  // Zoom à deux doigts. Écouteurs natifs : React ne permet pas de bloquer le défilement ici.
  const pinchZoom = useRef(zoomTo);
  pinchZoom.current = zoomTo;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    let start: { gap: number; size: number; col: number } | null = null;
    const read = (e: TouchEvent) => {
      const [a, b] = [e.touches[0], e.touches[1]];
      return { gap: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), at: (a.clientX + b.clientX) / 2 - el.getBoundingClientRect().left };
    };
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) { start = null; return; }
      const { gap, at } = read(e);
      start = { gap: Math.max(gap, 1), size: sizeRef.current, col: (el.scrollLeft + at) / sizeRef.current };
    };
    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 2) return;
      e.preventDefault();
      const { gap, at } = read(e);
      pinchZoom.current((start.size * gap) / start.gap, at, start.col);
    };
    const onEnd = () => { start = null; };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  const wide = size >= ROOMY;
  const bigger = STEPS.find(s => s > size + 0.1);
  const smaller = [...STEPS].reverse().find(s => s < size - 0.1) ?? 0;
  const atSmallest = size < STEPS[0] - 0.1 && size <= smallest() + 0.1;

  // Les points ne dépendent pas du zoom (tout est en multiples de --c) : rien à redessiner en pinçant.
  const dots = useMemo(() => datesOfYear(year).map(date => {
    const { col, row } = yearCell(date);
    return (
      <i key={date} data-day={date} data-trained={[days[date]?.strength && 'muscu', days[date]?.cardio && 'cardio'].filter(Boolean).join(' ')} className="absolute rounded-full bg-secondary"
        style={{
          left: `calc(var(--c) * ${col})`, top: `calc(${HEAD}px + var(--c) * ${row})`,
          width: 'calc(var(--c) * 0.86)', height: 'calc(var(--c) * 0.86)',
          ...dotStyle(days[date], date > today),
          ...(date === today && { outline: '2px solid hsl(var(--foreground))', outlineOffset: 1 }),
        }} />
    );
  }), [year, days, today]);

  const round = 'grid h-11 w-10 place-items-center text-muted-foreground disabled:opacity-30';

  return (
    <div className="px-4 pt-screen pb-24 animate-tab-fade">
      <CalendarHeader view="year" onChange={v => { if (v === 'month') onClose(); }} />

      <div className="mb-4 flex items-end gap-3">
        <span className="text-5xl font-bold leading-none tracking-tight text-success tabular-nums">{totals.total}</span>
        <p className="text-sm font-bold text-foreground">séance{totals.total > 1 ? 's' : ''} en {year}</p>
        <span className="-mb-1.5 ml-auto flex text-foreground">
          <button type="button" onClick={() => setSharing(true)} aria-label="Partager" className="flex h-11 w-11 items-center justify-center"><Share2 size={20} /></button>
          <button type="button" onClick={() => setFullScreen(true)} aria-label="Plein écran" className="flex h-11 w-11 items-center justify-center"><Maximize size={20} /></button>
        </span>
      </div>

      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => setYear(year - 1)} disabled={year <= first} aria-label="Année précédente" className="touch-target p-2 text-muted-foreground disabled:opacity-30"><ChevronLeft size={20} /></button>
        <span className="text-lg font-semibold text-foreground">{year}</span>
        <button type="button" onClick={() => setYear(year + 1)} disabled={year >= last} aria-label="Année suivante" className="touch-target p-2 text-muted-foreground disabled:opacity-30"><ChevronRight size={20} /></button>
      </div>

      <div className="mb-4 flex items-center gap-2">
        {FILTERS.map(f => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
            className={`h-11 rounded-full border px-3.5 text-sm font-semibold ${filter === f.id ? f.on : f.off}`}>{f.label}</button>
        ))}
        <span className="ml-auto flex">
          <button type="button" onClick={() => zoomTo(smaller)} disabled={atSmallest} aria-label="Dézoomer" className={round}><Minus size={20} /></button>
          <button type="button" onClick={() => bigger && zoomTo(bigger)} disabled={!bigger} aria-label="Zoomer" className={round}><Plus size={20} /></button>
        </span>
      </div>

      <div className="-mr-4 flex" style={{ '--c': `${size}px` } as CSSProperties}>
        <div aria-hidden="true" className="relative w-[18px] shrink-0 text-[11px] leading-none text-muted-foreground">
          {WEEKDAYS.map((d, i) => (wide || i % 3 === 0) && (
            <span key={i} className="absolute" style={{ top: `calc(${HEAD}px + var(--c) * ${i + 0.43} - 5px)` }}>{d}</span>
          ))}
        </div>
        <div ref={strip} data-testid="bande" className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="relative" style={{ width: `calc(var(--c) * ${columns})`, height: `calc(${HEAD}px + var(--c) * 7 + 4px)` }}>
            {dots}
            {monthColumns(year).map(({ start }, m) => (
              <span key={m} aria-current={isCurrentMonth(year, m, today) ? 'date' : undefined}
                className={`absolute top-3.5 pl-0.5 text-[13px] font-semibold leading-none ${isCurrentMonth(year, m, today) ? 'text-primary' : 'text-foreground'}`}
                style={{ left: `calc(var(--c) * ${start})` }}>{wide ? MONTHS[m] : MONTHS[m][0]}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 flex gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full border-2 border-muted-foreground" />Prévu</span>
        {!simple && <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-warning" />Deload</span>}
      </div>

      {sharing && <YearShare year={year} days={days} female={data.gender === 'F'} onClose={() => setSharing(false)} />}
      {fullScreen && <YearFullScreen year={year} days={days} today={today} female={data.gender === 'F'} onClose={() => setFullScreen(false)} />}
    </div>
  );
};

export default YearView;
