// Briques de la page Statistiques. Graphiques maison : sans animation, et chaque colonne est
// un vrai bouton — plus facile à toucher qu'un point de courbe.
import { ReactNode, useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { PERIOD_LABELS, Period } from '@/lib/statsPage';

// Couleurs : bleu = la donnée, vert = réussi ou en progrès, rouge = en baisse, orange = sauté,
// incomplet ou deload. Le magenta reste à « où je suis ».
export type Tone = 'blue' | 'planned' | 'success' | 'danger' | 'warning' | 'muted' | 'neutral';

const TONE_VAR: Record<Tone, string> = {
  blue: '--accent-blue', planned: '--accent-blue', success: '--success', danger: '--destructive', warning: '--warning', muted: '--muted-foreground', neutral: '--foreground',
};
// « prévu » est le même bleu, en retrait, derrière le réalisé.
const color = (tone: Tone, alpha = 1) => `hsl(var(${TONE_VAR[tone]}) / ${tone === 'planned' ? alpha * 0.45 : alpha})`;

// Barre d'objectif, comme dans le Calendrier.
export const GoalBar = ({ done, goal, fill }: { done: number; goal: number; fill: 'bg-primary' | 'bg-accent-blue' }) => (
  <span aria-hidden className="mt-1 block h-2 overflow-hidden rounded-full bg-progress-track">
    <span className={`block h-full rounded-full ${fill}`} style={{ width: `${goal ? Math.min(done / goal, 1) * 100 : 0}%` }} />
  </span>
);

export const Tile = ({ label, value, hint, onClick, expanded, tone, progress, progressFill = 'bg-primary' }: {
  label: string; value: ReactNode; hint: ReactNode; onClick?: () => void; expanded?: boolean; tone?: 'success' | 'danger' | 'warning'; progress?: { done: number; goal: number }; progressFill?: 'bg-primary' | 'bg-accent-blue';
}) => {
  const body = (
    <>
      <span className="block text-[11px] leading-tight text-muted-foreground">{label}</span>
      {/* Un mot long (« Intermédiaire ») rétrécit au lieu d'être coupé. */}
      <span className={`block font-bold leading-tight text-foreground mt-1 tabular-nums ${typeof value === 'string' && value.length > 8 ? 'text-[13px]' : 'text-xl tracking-tight'}`}>
        {value}
      </span>
      {progress && <GoalBar done={progress.done} goal={progress.goal} fill={progressFill} />}
      <span className={`block text-[10px] leading-snug mt-1 ${tone === 'success' ? 'text-success' : tone === 'danger' ? 'text-destructive' : tone === 'warning' ? 'text-warning' : onClick ? 'text-accent-blue' : 'text-muted-foreground'}`}>{hint}</span>
    </>
  );
  const box = 'min-w-0 rounded-xl border border-border/70 bg-card/80 px-2.5 py-2 text-left';
  return onClick
    ? <button type="button" onClick={onClick} aria-expanded={expanded} className={`${box} active:scale-[0.97] transition-transform`}>{body}</button>
    : <div className={box}>{body}</div>;
};

// « 22/26 » : le réalisé en couleur, l'objectif en blanc.
export const Ratio = ({ done, goal, className }: { done: ReactNode; goal?: ReactNode; className: string }) => (
  <><span className={className}>{done}</span>{goal !== undefined && `/${goal}`}</>
);

export const Tiles = ({ children, columns = 3 }: { children: ReactNode; columns?: 2 | 3 }) => (
  <div className={`grid gap-2 ${columns === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>{children}</div>
);

export const ChartsLater = () => <Empty>Les graphiques s'affichent sur 30 jours ou Tout.</Empty>;

const COMPACT_MENU = "rounded-xl bg-secondary text-sm font-semibold text-accent-blue";

// Menu natif : sur iPhone il ouvre la roue système, facile d'une main.
export const Picker = <T extends string>({ label, value, options, onChange, compact }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; compact?: boolean;
}) => (
  <label className={`relative block ${compact ? 'w-28 shrink-0' : 'w-full'}`}>
    <span className="sr-only">{label}</span>
    <select
      value={value}
      onChange={e => onChange(e.target.value as T)}
      className={`w-full min-h-11 appearance-none pl-3 pr-8 ${compact ? COMPACT_MENU : 'rounded-lg border border-accent-blue/40 bg-background/60 text-sm font-medium text-foreground'}`}
    >
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
    <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-accent-blue" />
  </label>
);

export const SectionHead = ({ title, caption, period, onPeriod }: {
  title: string; caption: string; period?: Period; onPeriod?: (p: Period) => void;
}) => (
  <div className="mb-2">
    <div className="flex items-center justify-between gap-3 min-h-11">
      <h2 className="text-xl font-bold tracking-tight text-foreground">{title}</h2>
      {period && onPeriod && (
        <Picker compact label="Période" value={period} onChange={onPeriod}
          options={(['week', 'month', 'all'] as const).map(p => ({ value: p, label: PERIOD_LABELS[p] }))} />
      )}
    </div>
    <p className="text-xs text-muted-foreground">{caption}</p>
  </div>
);

export const ChartCard = ({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) => (
  <section className="glass-card p-4">
    <h3 className="text-sm font-bold text-foreground">{title}</h3>
    {subtitle && <p className="text-[11px] text-muted-foreground mt-0.5">{subtitle}</p>}
    <div className="mt-3 space-y-3">{children}</div>
  </section>
);

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-xs leading-relaxed text-muted-foreground">{children}</p>
);

export const Readout = ({ date, value, source, tone, onOpen, note, average }: {
  date: string; value: string; source: string; tone: Tone; onOpen?: () => void; note?: ReactNode;
  average?: { value: string; source: string };
}) => (
  <div className="flex items-center gap-3 rounded-xl bg-secondary/70 px-3 py-2.5" aria-live="polite">
    <div className="min-w-0 flex-1">
      <p className="text-[11px] text-muted-foreground">{date}</p>
      <p className="text-lg font-bold leading-tight tabular-nums" style={{ color: color(tone) }}>{value}</p>
      {note}
      <p className="text-[11px] text-muted-foreground">{source}</p>
    </div>
    {average && (
      <div className="min-w-0 flex-1 self-stretch border-l border-border pl-3 text-right">
        <p className="text-[11px] text-muted-foreground">Moyenne</p>
        <p className="text-lg font-bold leading-tight tabular-nums text-foreground">{average.value}</p>
        <p className="text-[11px] text-muted-foreground">{average.source}</p>
      </div>
    )}
    {onOpen && (
      <button type="button" onClick={onOpen} className="btn-secondary-outline min-h-11 shrink-0 rounded-xl px-5 text-sm font-semibold active:scale-[0.97] transition-transform">
        Voir
      </button>
    )}
  </div>
);

export type Datum = { key: string; label: string; value: number | null; tone?: Tone; square?: boolean; aria: string };

// Une semaine tient toujours entière : sinon lundi sortait de l'écran et le graphique semblait vide.
const minWidth = (length: number, column = 46) => (length > 7 ? length * column : undefined);

// Défile jusqu'à la donnée la plus récente quand tout ne tient pas à l'écran.
const useScrollToEnd = (length: number) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth; }, [length]);
  return ref;
};

const Axis = ({ top, bottom }: { top: string; bottom: string }) => (
  <div aria-hidden className="flex h-28 w-10 shrink-0 flex-col justify-between text-right text-[10px] tabular-nums text-muted-foreground">
    <span>{top}</span><span>{bottom}</span>
  </div>
);

export const Chart = ({ data, kind, selected, onSelect, format }: {
  data: Datum[]; kind: 'bar' | 'line'; selected?: string; onSelect: (key: string) => void; format: (v: number) => string;
}) => {
  const scroller = useScrollToEnd(data.length);
  const values = data.map(d => d.value).filter((v): v is number => v !== null);
  const max = Math.max(...values, 0);
  // Les barres partent de zéro ; une courbe se cadre sur ses valeurs pour que la pente se voie.
  const min = kind === 'bar' ? 0 : Math.min(...values);
  const span = max - min || 1;
  // Position verticale en % du haut, avec une marge pour que les points ne soient pas rognés.
  const y = (v: number) => (max === min ? 50 : 8 + (1 - (v - min) / span) * 84);
  const x = (i: number) => ((i + 0.5) / data.length) * 100;
  const line = data.flatMap((d, i) => (d.value === null ? [] : [`${x(i)},${y(d.value)}`])).join(' ');
  return (
    <div className="flex gap-2">
      <Axis top={values.length ? format(max) : ''} bottom={values.length ? format(min) : ''} />
      <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto">
        <div className="relative" style={{ minWidth: minWidth(data.length) }}>
          <div aria-hidden className="absolute inset-x-0 top-0 h-28 border-y border-dashed border-border" />
          {kind === 'line' && (
            <svg aria-hidden className="absolute inset-x-0 top-0 h-28 w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
              <polyline points={line} fill="none" stroke={color('blue')} strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </svg>
          )}
          <div className="relative flex">
            {data.map(d => {
              const active = d.key === selected;
              const own = d.tone ?? 'blue';
              return (
                <button key={d.key} type="button" onClick={() => onSelect(d.key)} aria-label={d.aria} aria-pressed={active}
                  className="group flex min-w-0 flex-1 flex-col items-center">
                  <span className="relative block h-28 w-full">
                    {d.value !== null && kind === 'bar' && d.value > 0 && (
                      <>
                        <span className="absolute inset-x-0 whitespace-nowrap text-center text-[9px] leading-3 tabular-nums text-foreground"
                          style={{ bottom: `${Math.max((d.value / (max || 1)) * 82, 4)}%` }}>{format(d.value)}</span>
                        <span className="absolute bottom-0 left-1/2 w-3.5 -translate-x-1/2 rounded-t-md group-active:brightness-125"
                          style={{ height: `${Math.max((d.value / (max || 1)) * 82, 4)}%`, background: color(own, active || !selected ? 1 : 0.6) }} />
                      </>
                    )}
                    {d.value !== null && kind === 'line' && (
                      <span className={`absolute left-1/2 block -translate-x-1/2 -translate-y-1/2 border-2 ${d.square ? 'rotate-45 rounded-[2px]' : 'rounded-full'}`}
                        style={{ top: `${y(d.value)}%`, width: active ? 14 : 9, height: active ? 14 : 9, borderColor: color(own), background: active ? 'hsl(var(--card))' : color(own) }} />
                    )}
                  </span>
                  <span className={`mt-1 h-4 whitespace-nowrap text-[10px] ${active ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{d.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export const Legend = ({ items }: { items: { label: string; tone: Tone }[] }) => (
  <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
    {items.map(i => (
      <span key={i.label} className="flex items-center gap-1.5">
        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: color(i.tone) }} />{i.label}
      </span>
    ))}
  </p>
);

// Prévu (gris) à côté du réalisé (vert), une paire par séance ; toucher ouvre la séance.
export const PairChart = ({ data, onSelect }: {
  data: { key: string; label: string; planned: number; done: number; aria: string }[]; onSelect: (key: string) => void;
}) => {
  const scroller = useScrollToEnd(data.length);
  const max = Math.max(...data.flatMap(d => [d.planned, d.done]), 1);
  const bar = (value: number, tone: Tone, text: string, alpha = 1) => (
    <span className="flex h-full w-[21px] flex-col items-center justify-end">
      <span className={`text-[9px] leading-3 tabular-nums ${text}`}>{value}</span>
      <span className="w-4 rounded-t-md" style={{ height: `${(value / max) * 82}%`, background: color(tone, alpha) }} />
    </span>
  );
  return (
    <>
      <div className="flex gap-2">
        <Axis top={`${max}`} bottom="0" />
        <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto">
          <div className="flex border-b border-border" style={{ minWidth: data.length > 4 ? data.length * 60 : undefined }}>
            {data.map(d => (
              <button key={d.key} type="button" onClick={() => onSelect(d.key)} aria-label={d.aria}
                className="flex min-w-0 flex-1 flex-col items-center active:brightness-125">
                <span className="flex h-28 items-end">
                  {bar(d.planned, 'muted', 'text-muted-foreground', 0.4)}
                  {bar(d.done, 'success', 'font-bold text-foreground')}
                </span>
                <span className="mt-1 h-4 whitespace-nowrap text-[10px] text-muted-foreground">{d.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <Legend items={[{ label: 'Prévu', tone: 'muted' }, { label: 'Réalisé', tone: 'success' }]} />
    </>
  );
};
