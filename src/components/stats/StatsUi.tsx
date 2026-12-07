// Briques de la page Statistiques. Graphiques maison : chaque colonne est un vrai bouton, plus
// facile à toucher qu'un point de courbe. Mouvements courts, voir « Statistiques » dans index.css.
import { ReactNode, useState } from 'react';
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
    <span className={`stats-fill block h-full rounded-full ${fill}`} style={{ width: `${goal ? Math.min(done / goal, 1) * 100 : 0}%` }} />
  </span>
);

export const Tile = ({ label, value, hint, onClick, expanded, tone, progress, progressFill = 'bg-primary' }: {
  label: string; value: ReactNode; hint: ReactNode; onClick?: () => void; expanded?: boolean; tone?: 'success' | 'danger' | 'warning'; progress?: { done: number; goal: number }; progressFill?: 'bg-primary' | 'bg-accent-blue';
}) => {
  const body = (
    <>
      {/* Deux lignes réservées : les chiffres d'une rangée restent alignés. */}
      <span className="block min-h-7 text-[11px] leading-tight text-muted-foreground">{label}</span>
      {/* Un mot long (« Intermédiaire ») rétrécit au lieu d'être coupé. */}
      <span className={`block font-bold leading-tight text-foreground mt-1 tabular-nums ${typeof value === 'string' && value.length > 8 ? 'text-[13px]' : 'text-xl tracking-tight'}`}>
        {value}
      </span>
      {progress && <GoalBar done={progress.done} goal={progress.goal} fill={progressFill} />}
      <span className={`block text-[10px] leading-snug mt-1 ${tone === 'success' ? 'text-success' : tone === 'danger' ? 'text-destructive' : tone === 'warning' ? 'text-warning' : onClick ? 'text-accent-blue' : 'text-muted-foreground'}`}>{hint}</span>
    </>
  );
  // En colonne : un <button> centrerait son contenu et décalerait le chiffre de ses voisins.
  const box = 'flex min-w-0 flex-col items-stretch justify-start rounded-xl border border-border/70 bg-card/80 px-2.5 py-2 text-left';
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

export const ChartsLater = () => <Empty>Les graphiques s'affichent à partir de 1 mois.</Empty>;

const ALL_PERIODS: Period[] = ['week', 'month', 'quarter', 'all'];

// Choix de période en petit, le même sur toute la page.
export const PeriodTabs = ({ value, onChange, options = ALL_PERIODS, label = 'Période' }: {
  value: Period; onChange: (p: Period) => void; options?: Period[]; label?: string;
}) => (
  <div role="group" aria-label={label} className="flex justify-end">
    {options.map(p => (
      <button key={p} type="button" aria-pressed={value === p} onClick={() => onChange(p)}
        className="flex min-h-11 min-w-11 items-center justify-center px-1 text-[11px] font-semibold">
        <span className={`rounded-full px-2 py-0.5 transition-colors duration-200 ${value === p ? 'bg-accent-blue/15 text-accent-blue' : 'text-muted-foreground'}`}>{PERIOD_LABELS[p]}</span>
      </button>
    ))}
  </div>
);

// Menu natif : sur iPhone il ouvre la roue système, facile d'une main.
export const Picker = <T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) => (
  <label className="relative block w-full">
    <span className="sr-only">{label}</span>
    <select
      value={value}
      onChange={e => onChange(e.target.value as T)}
      className="w-full min-h-11 appearance-none rounded-lg border border-accent-blue/40 bg-background/60 pl-3 pr-8 text-sm font-medium text-foreground"
    >
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
    <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-accent-blue" />
  </label>
);

// Le titre reste pour la lecture vocale : à l'écran, l'onglet le dit déjà.
export const SectionHead = ({ title, period, onPeriod, options }: { title: string; period?: Period; onPeriod?: (p: Period) => void; options?: Period[] }) => (
  <div className={period ? '-mt-2 mb-1' : 'sr-only'}>
    <h2 className="sr-only">{title}</h2>
    {period && onPeriod && <PeriodTabs value={period} onChange={onPeriod} options={options} />}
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
  date: string; value: ReactNode; source: string; tone: Tone; onOpen?: () => void; note?: ReactNode;
  average?: { value: ReactNode; source: string };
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

// Au-delà, les dates et les valeurs de chaque colonne se chevaucheraient.
const DENSE = 7;

// Graduations rondes qui encadrent les valeurs : quatre intervalles au plus.
export function roundTicks(min: number, max: number): number[] {
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find(s => Math.ceil(max / s) - Math.floor(min / s) <= 4) ?? 1000;
  const low = Math.floor(min / step) * step;
  const high = Math.max(Math.ceil(max / step) * step, low + step);
  return Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step);
}

export const Chart = ({ data, kind, selected, onSelect, format, axis }: {
  /** Ordonnées et lignes pointillées (courbe de force). */
  axis?: boolean;
  data: Datum[]; kind: 'bar' | 'line'; selected?: string; onSelect: (key: string) => void; format: (v: number) => string;
}) => {
  const values = data.map(d => d.value).filter((v): v is number => v !== null);
  const ticks = axis && values.length ? roundTicks(Math.min(...values), Math.max(...values)) : [];
  const max = ticks.length ? ticks[ticks.length - 1] : Math.max(...values, 0);
  // Les barres partent de zéro ; une courbe se cadre sur ses valeurs pour que la pente se voie.
  const min = ticks.length ? ticks[0] : kind === 'bar' ? 0 : Math.min(...values);
  const span = max - min || 1;
  // Position verticale en % du haut, avec une marge pour que les points ne soient pas rognés.
  const y = (v: number) => (max === min ? 50 : 8 + (1 - (v - min) / span) * 84);
  const x = (i: number) => ((i + 0.5) / data.length) * 100;
  // Tout tient dans la largeur, sans défiler : on glisse le doigt pour choisir une colonne.
  const dense = data.length > DENSE;
  const scrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width) return;
    const i = Math.floor(((e.clientX - box.left) / box.width) * data.length);
    const found = data[Math.min(Math.max(i, 0), data.length - 1)];
    if (found && found.key !== selected) onSelect(found.key);
  };
  const line = data.flatMap((d, i) => (d.value === null ? [] : [`${x(i)},${y(d.value)}`])).join(' ');
  return (
    <div className="flex gap-1">
      {ticks.length > 0 && (
        <div aria-hidden data-testid="ordonnees" className="relative h-28 w-6 shrink-0 text-right text-[9px] tabular-nums text-muted-foreground">
          {ticks.map(t => <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>{t}</span>)}
        </div>
      )}
      <div className="min-w-0 flex-1 px-2">
        <div className="relative" style={{ touchAction: 'pan-y' }}
          onPointerMove={scrub}>
          {kind === 'line' && (
            <svg aria-hidden className="absolute inset-x-0 top-0 h-28 w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
              {ticks.map(t => (
                <line key={t} x1={0} x2={100} y1={y(t)} y2={y(t)} stroke={color('muted', 0.22)} strokeWidth={1} strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
              ))}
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
                        {(!dense || active) && (
                          <span className="absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap text-[9px] leading-3 tabular-nums text-foreground"
                            style={{ bottom: `${Math.max((d.value / (max || 1)) * 82, 4)}%` }}>{format(d.value)}</span>
                        )}
                        <span className="absolute bottom-0 left-1/2 w-[70%] max-w-3.5 -translate-x-1/2 rounded-t-md group-active:brightness-125"
                          style={{ height: `${Math.max((d.value / (max || 1)) * 82, 4)}%`, background: color(own, active || !selected ? 1 : 0.6) }} />
                      </>
                    )}
                    {d.value !== null && kind === 'line' && (
                      // Centré par la boîte, sans décalage en % : sur iPhone, le point partait à droite en grossissant.
                      <span className="absolute inset-x-0 flex h-0 items-center justify-center" style={{ top: `${y(d.value)}%` }}>
                        <span className={`block shrink-0 border-2 ${active ? 'stats-pulse' : ''} ${d.square ? 'rotate-45 rounded-[2px]' : 'rounded-full'}`}
                          style={{ width: active ? 14 : dense && data.length > 20 && !d.square ? 5 : 9, height: active ? 14 : dense && data.length > 20 && !d.square ? 5 : 9, borderColor: color(own), background: active ? 'hsl(var(--card))' : color(own) }} />
                      </span>
                    )}
                  </span>
                  {!dense && <span className={`mt-1 h-4 whitespace-nowrap text-[10px] ${active ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{d.label}</span>}
                </button>
              );
            })}
          </div>
          {dense && (
            <p aria-hidden className="mt-1 flex h-4 justify-between text-[10px] text-muted-foreground">
              <span>{data[0].label}</span><span>{data[data.length - 1].label}</span>
            </p>
          )}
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

// Prévu (gris) à côté du réalisé (vert), une paire par séance. Peu de séances : toucher ouvre la
// séance. Beaucoup : les paires s'affinent pour tenir à l'écran, toucher affiche le détail.
const pair = (done: number, planned: number) => (
  <><span className="text-success">{done.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}</span> / {planned.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}</>
);

export const PairChart = ({ data, onOpen }: {
  data: { key: string; label: string; planned: number; done: number; aria: string }[]; onOpen?: (key: string) => void;
}) => {
  const [picked, setPicked] = useState<string | undefined>();
  const dense = data.length > DENSE;
  const selected = data.find(d => d.key === picked) ?? data[data.length - 1];
  const max = Math.max(...data.flatMap(d => [d.planned, d.done]), 1);
  const mean = (k: 'planned' | 'done') => data.reduce((sum, d) => sum + d[k], 0) / data.length;
  const bar = (value: number, tone: Tone, text: string, alpha = 1) => (
    <span className={`flex h-full flex-col items-center justify-end ${dense ? 'min-w-0 flex-1' : 'w-[21px]'}`}>
      {!dense && <span className={`text-[9px] leading-3 tabular-nums ${text}`}>{value}</span>}
      <span className={`w-full rounded-t-md ${dense ? 'max-w-2' : 'max-w-4'}`} style={{ height: `${(value / max) * 82}%`, background: color(tone, alpha) }} />
    </span>
  );
  return (
    <>
      <div className="flex border-b border-border">
        {data.map(d => (
          <button key={d.key} type="button" onClick={() => setPicked(d.key)} aria-label={d.aria}
            aria-pressed={d.key === selected.key}
            className={`flex min-w-0 flex-1 flex-col items-center active:brightness-125 ${dense && d.key !== selected.key ? 'opacity-60' : ''}`}>
            <span className={`flex h-28 items-end justify-center ${dense ? 'w-full px-px' : ''}`}>
              {bar(d.planned, 'muted', 'text-muted-foreground', 0.4)}
              {bar(d.done, 'success', 'font-bold text-foreground')}
            </span>
            {!dense && <span className="mt-1 h-4 whitespace-nowrap text-[10px] text-muted-foreground">{d.label}</span>}
          </button>
        ))}
      </div>
      {dense && (
        <p aria-hidden className="flex justify-between text-[10px] text-muted-foreground">
          <span>{data[0].label}</span><span>{data[data.length - 1].label}</span>
        </p>
      )}
      <Readout date={onOpen ? selected.label : `Semaine du ${selected.label}`} value={pair(selected.done, selected.planned)} tone="neutral"
        source="séries faites / prévues" onOpen={onOpen && (() => onOpen(selected.key))}
        average={{ value: pair(mean('done'), mean('planned')), source: onOpen ? 'par séance' : 'par semaine' }} />
      <Legend items={[{ label: 'Prévu', tone: 'muted' }, { label: 'Réalisé', tone: 'success' }]} />
    </>
  );
};
