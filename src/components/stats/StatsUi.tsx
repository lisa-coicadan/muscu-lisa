// Briques de la page Statistiques. Graphiques maison : chaque colonne est un vrai bouton, plus
// facile à toucher qu'un point de courbe. Mouvements courts, voir « Statistiques » dans index.css.
import { ReactNode, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { PERIOD_LABELS, Period, shortDate } from '@/lib/statsPage';

// Couleurs : bleu = la donnée, vert = réussi ou en progrès, rouge = en baisse, orange = sauté,
// incomplet ou deload. Le magenta reste à « où je suis ».
export type Tone = 'blue' | 'strength' | 'planned' | 'success' | 'danger' | 'warning' | 'muted' | 'neutral';

const TONE_VAR: Record<Tone, string> = {
  blue: '--accent-blue', strength: '--primary', planned: '--accent-blue', success: '--success', danger: '--destructive', warning: '--warning', muted: '--muted-foreground', neutral: '--foreground',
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

export const Readout = ({ date, value, source, tone, onOpen, note, average, bare }: {
  /** Sans fond : posé dans un cadre qui a le sien. */
  bare?: boolean;
  date: string; value: ReactNode; source: ReactNode; tone: Tone; onOpen?: () => void; note?: ReactNode;
  average?: { value: ReactNode; source: string; /** « Moyenne » par défaut. */ label?: string };
}) => (
  <div className={`flex items-center gap-3 px-3 py-2.5 ${bare ? '' : 'rounded-xl bg-secondary/70'}`} aria-live="polite">
    <div className="min-w-0 flex-1">
      <p className="text-[11px] text-muted-foreground">{date}</p>
      <p className="text-lg font-bold leading-tight tabular-nums" style={{ color: color(tone) }}>{value}</p>
      {note}
      <div className="flex items-end justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">{source}</p>
        {onOpen && (
          // Petit à l'œil, 44 px au doigt.
          <button type="button" onClick={onOpen} className="-my-3.5 -mr-1 flex min-h-11 min-w-11 shrink-0 items-center justify-end px-1 text-[11px] font-semibold text-accent-blue active:brightness-150">
            Voir ›
          </button>
        )}
      </div>
    </div>
    {average && (
      <div className="min-w-0 flex-1 self-stretch border-l border-border pl-3 text-right">
        <p className="text-[11px] text-muted-foreground">{average.label ?? 'Moyenne'}</p>
        <p className="text-lg font-bold leading-tight tabular-nums text-foreground">{average.value}</p>
        <p className="text-[11px] text-muted-foreground">{average.source}</p>
      </div>
    )}
  </div>
);

export type Datum = { key: string; label: string; value: number | null; /** Barre : part de la valeur faite en fin de séance de muscu, empilée en haut. */ extra?: number; tone?: Tone; square?: boolean; aria: string; /** Courbe : place le point à sa vraie date. */ date?: string; /** Record battu : une étoile à la place du point. */ star?: boolean; /** Courbe : trait vertical à ce point (nouveau programme). */ mark?: boolean; /** Courbe : couleur du point seul. */ dot?: string };

// Au-delà, les dates et les valeurs de chaque colonne se chevaucheraient.
const DENSE = 7;
// Au-delà, même couchées à la verticale les valeurs se toucheraient.
const CROWDED = 30;

// Graduations rondes qui encadrent les valeurs : quatre intervalles au plus.
export function roundTicks(min: number, max: number, steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500]): number[] {
  const step = steps.find(s => Math.ceil(max / s) - Math.floor(min / s) <= 4) ?? 1000;
  const low = Math.floor(min / step) * step;
  const high = Math.max(Math.ceil(max / step) * step, low + step);
  return Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step);
}

export const Chart = ({ data, kind, selected, onSelect, format, axis, ticksOf, shortFormat, inverted, lineTone = 'blue', domain, baseline, reference }: {
  /** Courbe : seconde courbe, en pointillé, avec une valeur par point (null : pas de repère). */
  reference?: (number | null)[];
  /** Courbe : valeur repère, en trait plein, avec un fond vert au-dessus et rouge en dessous. */
  baseline?: number;
  /** Courbe : premier et dernier jour de l'axe, quand plusieurs courbes partagent la même timeline. */
  domain?: [string, string];
  lineTone?: Tone;
  /** Courbe à l'envers : la plus petite valeur en haut (allure : plus bas = plus rapide = mieux). */
  inverted?: boolean;
  /** Ordonnées et lignes pointillées (courbes). */
  axis?: boolean;
  /** Graduations dans une autre unité que la valeur (allure en minutes:secondes). */
  ticksOf?: (min: number, max: number) => { at: number; label: string }[];
  /** Valeur courte, couchée au-dessus des barres quand elles sont nombreuses. */
  shortFormat?: (v: number) => string;
  data: Datum[]; kind: 'bar' | 'line'; selected?: string; onSelect: (key: string) => void; format: (v: number) => string;
}) => {
  const values = data.map(d => d.value).filter((v): v is number => v !== null);
  // Les ordonnées couvrent aussi le repère en pointillé.
  const scale = [...values, ...(reference ?? []).filter((v): v is number => v !== null)];
  const marks = axis && values.length
    ? ticksOf?.(Math.min(...scale), Math.max(...scale)) ?? roundTicks(Math.min(...scale), Math.max(...scale)).map(t => ({ at: t, label: String(t) }))
    : [];
  const ticks = marks.map(m => m.at);
  const max = ticks.length ? ticks[ticks.length - 1] : Math.max(...values, 0);
  // Les barres partent de zéro ; une courbe se cadre sur ses valeurs pour que la pente se voie.
  const min = ticks.length ? ticks[0] : kind === 'bar' ? 0 : Math.min(...values);
  const span = max - min || 1;
  // Position verticale en % du haut, avec une marge pour que les points ne soient pas rognés.
  const y = (v: number) => (max === min ? 50 : 8 + (inverted ? (v - min) / span : 1 - (v - min) / span) * 84);
  // Courbe : l'abscisse suit le calendrier, une pause se voit comme un trou.
  const times = kind === 'line' && data.every(d => d.date) ? data.map(d => Date.parse(d.date!)) : null;
  const from = domain && times ? Date.parse(domain[0]) : times ? Math.min(...times) : 0;
  const range = times ? (domain ? Date.parse(domain[1]) : Math.max(...times)) - from : 0;
  const x = (i: number) => (range ? 3 + ((times![i] - from) / range) * 94 : ((i + 0.5) / data.length) * 100);
  // Tout tient dans la largeur, sans défiler : on glisse le doigt pour choisir une colonne.
  const dense = data.length > DENSE;
  const ends = dense || (range > 0 && (data.length > 1 || !!domain));
  const scrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width) return;
    const at = ((e.clientX - box.left) / box.width) * 100;
    const i = data.reduce((best, _, j) => (Math.abs(x(j) - at) < Math.abs(x(best) - at) ? j : best), 0);
    const found = data[i];
    if (found && found.key !== selected) onSelect(found.key);
  };
  const line = data.flatMap((d, i) => (d.value === null ? [] : [`${x(i)},${y(d.value)}`])).join(' ');
  return (
    <div className="flex gap-1">
      {ticks.length > 0 && (
        <div aria-hidden data-testid="ordonnees" className="relative h-28 w-6 shrink-0 text-right text-[9px] tabular-nums text-muted-foreground">
          {marks.map(m => <span key={m.at} className={`absolute right-0 -translate-y-1/2 whitespace-nowrap ${m.at === baseline ? 'text-[11px] font-bold text-foreground' : ''}`} style={{ top: `${y(m.at)}%` }}>{m.label}</span>)}
        </div>
      )}
      <div className="min-w-0 flex-1 px-2">
        <div className="relative" style={{ touchAction: 'pan-y' }}
          onPointerMove={scrub}>
          {kind === 'line' && (
            <svg aria-hidden className="absolute inset-x-0 top-0 h-28 w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
              {baseline !== undefined && (
                <>
                  <rect x={0} width={100} y={0} height={y(baseline)} fill={color('success', 0.07)} />
                  <rect x={0} width={100} y={y(baseline)} height={100 - y(baseline)} fill={color('danger', 0.07)} />
                  <line data-testid="repere" x1={0} x2={100} y1={y(baseline)} y2={y(baseline)} stroke={color('neutral', 0.75)} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                </>
              )}
              {ticks.filter(t => t !== baseline).map(t => (
                <line key={t} x1={0} x2={100} y1={y(t)} y2={y(t)} stroke={color('muted', 0.22)} strokeWidth={1} strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
              ))}
              {data.map((d, i) => d.mark && (
                <line key={d.key} data-testid="nouveau-programme" x1={x(i)} x2={x(i)} y1={0} y2={100} stroke={color('muted', 0.7)} strokeWidth={1} vectorEffect="non-scaling-stroke" />
              ))}
              {reference && (
                <polyline data-testid="habitude" points={reference.flatMap((v, i) => (v === null ? [] : [`${x(i)},${y(v)}`])).join(' ')} fill="none" stroke={color('neutral', 0.8)} strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              )}
              <polyline points={line} fill="none" stroke={color(lineTone)} strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </svg>
          )}
          <div className={range ? 'relative h-28' : 'relative flex'}>
            {data.map((d, index) => {
              const active = d.key === selected;
              const own = d.tone ?? 'blue';
              return (
                <button key={d.key} type="button" onClick={() => onSelect(d.key)} aria-label={d.aria} aria-pressed={active}
                  className={`group flex flex-col items-center ${range ? 'absolute top-0 -ml-3 w-6' : 'min-w-0 flex-1'}`}
                  style={range ? { left: `${x(index)}%`, zIndex: active ? 1 : undefined } : undefined}>
                  <span className="relative block h-28 w-full">
                    {d.value !== null && kind === 'bar' && d.value > 0 && (
                      <>
                        {(data.length <= CROWDED || active) && (
                          <span className={`absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap tabular-nums text-foreground ${dense ? 'text-[8px] leading-none [writing-mode:vertical-rl] rotate-180' : 'text-[9px] leading-3'}`}
                            style={{ bottom: `calc(${Math.max((d.value / (max || 1)) * (dense ? 70 : 82), 4)}% + 2px)` }}>{(dense && shortFormat ? shortFormat : format)(d.value)}</span>
                        )}
                        <span className="absolute bottom-0 left-1/2 w-[70%] max-w-3.5 -translate-x-1/2 rounded-t-md overflow-hidden group-active:brightness-125"
                          style={{ height: `${Math.max((d.value / (max || 1)) * (dense ? 70 : 82), 4)}%`, background: color(own, active || !selected ? 1 : 0.6) }}>
                          {!!d.extra && <span data-testid="part-muscu" className="absolute inset-x-0 top-0 bg-card" style={{ height: `${(d.extra / d.value) * 100}%` }}>
                            <span className="absolute inset-0" style={{ background: color('strength', active || !selected ? 1 : 0.6) }} />
                          </span>}
                        </span>
                      </>
                    )}
                    {d.value !== null && kind === 'line' && (
                      // Centré par la boîte, sans décalage en % : sur iPhone, le point partait à droite en grossissant.
                      <span className="absolute inset-x-0 flex h-0 items-center justify-center" style={{ top: `${y(d.value)}%` }}>
                        {d.star ? (
                          <span aria-hidden data-testid="etoile" data-dot={d.dot} className={`block shrink-0 leading-none text-warning ${active ? 'stats-pulse text-2xl' : data.length > 20 ? 'text-base' : 'text-lg'}`} style={d.dot ? { color: d.dot } : undefined}>★</span>
                        ) : (
                        <span data-dot={d.dot} className={`block shrink-0 border-2 ${active ? 'stats-pulse' : ''} ${d.square ? 'rotate-45 rounded-[2px]' : 'rounded-full'}`}
                          style={{ width: active ? 14 : dense && data.length > 20 && !d.square ? 5 : 9, height: active ? 14 : dense && data.length > 20 && !d.square ? 5 : 9, borderColor: d.dot ?? color(own), background: active ? 'hsl(var(--card))' : d.dot ?? color(own) }} />
                        )}
                      </span>
                    )}
                  </span>
                  {!ends && <span className={`mt-1 h-4 whitespace-nowrap text-[10px] ${active ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{d.label}</span>}
                </button>
              );
            })}
          </div>
          {ends && (
            <p aria-hidden className="mt-1 flex h-4 justify-between text-[10px] text-muted-foreground">
              <span>{domain ? shortDate(domain[0]) : data[0].label}</span><span>{domain ? shortDate(domain[1]) : data[data.length - 1].label}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export const Legend = ({ items }: { items: { label: string; tone: Tone; /** Trait en pointillé au lieu d'un rond. */ dashed?: boolean }[] }) => (
  <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
    {items.map(i => (
      <span key={i.label} className="flex items-center gap-1.5">
        {i.dashed
          ? <span aria-hidden className="w-4 border-t-2 border-dashed" style={{ borderColor: color(i.tone) }} />
          : <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: color(i.tone) }} />}{i.label}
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
  const mean = (k: 'planned' | 'done') => Math.round(data.reduce((sum, d) => sum + d[k], 0) / data.length);
  const bar = (value: number, tone: Tone, text: string, alpha = 1) => (
    <span className={`flex h-full flex-col items-center justify-end ${dense ? 'min-w-0 flex-1' : 'w-[21px]'}`}>
      {data.length <= CROWDED && text && <span className={`tabular-nums ${text} ${dense ? 'mb-0.5 text-[8px] leading-none [writing-mode:vertical-rl] rotate-180' : 'text-[9px] leading-3'}`}>{value}</span>}
      <span className={`w-full rounded-t-md ${dense ? 'max-w-2' : 'max-w-4'}`} style={{ height: `${(value / max) * (dense ? 70 : 82)}%`, background: color(tone, alpha) }} />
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
              {bar(d.planned, 'muted', '', 0.4)}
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
