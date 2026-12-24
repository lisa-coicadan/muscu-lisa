import { useMemo, useState } from 'react';
import { ChevronDown, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import type { AppData } from '@/lib/types';
import { formatLoad } from '@/lib/formatLoad';
import { inPeriod, Period, shortDate } from '@/lib/statsPage';
import { lastVersusOthers, sessionLines, SessionPoint } from '@/lib/sessionFamily';
import { Chart, ChartCard, Empty, Readout, roundTicks } from './StatsUi';

const SPAN: Record<Period, string> = { week: 'sur 1 semaine', month: 'sur 1 mois', quarter: 'sur 3 mois', all: 'depuis le début' };

// Graduations en kg, ou toutes en tonnes dès que la courbe y arrive.
const tonTicks = (min: number, max: number) => {
  const inTons = max >= 1000;
  const ticks = roundTicks(min, max, [...(inTons ? [] : [50]), 100, 200, 500, 1000, 2000, 5000, 10000]);
  return ticks.map(at => ({ at, label: inTons ? `${(at / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} t` : String(at) }));
};

// La courbe en tout petit, pour voir d'un coup d'œil si ça monte.
const Spark = ({ points }: { points: SessionPoint[] }) => {
  const values = points.map(p => p.tonnage);
  const times = points.map(p => Date.parse(p.date));
  const min = Math.min(...values), span = Math.max(...values) - min;
  const start = times[0], range = times[times.length - 1] - start;
  const at = points.map((_, i) => [
    4 + (range ? (times[i] - start) / range : 1) * 84,
    span ? 28 - ((values[i] - min) / span) * 24 : 16,
  ]);
  const [x, y] = at[at.length - 1];
  return (
    <svg aria-hidden viewBox="0 0 92 32" className="h-8 w-[92px] shrink-0 text-foreground/85">
      <polyline points={at.map(p => p.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x} cy={y} r={3.5} fill="currentColor" />
    </svg>
  );
};

const Trend = ({ pct }: { pct: number | null }) => {
  if (pct === null) return <span className="text-[11px] text-muted-foreground">1 séance</span>;
  const Arrow = pct === 0 ? Minus : pct > 0 ? TrendingUp : TrendingDown;
  return (
    <span className={`flex items-center justify-end gap-1 whitespace-nowrap text-sm font-bold tabular-nums ${pct > 0 ? 'text-success' : pct < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
      <Arrow size={14} aria-hidden />{pct === 0 ? 'Stable' : `${pct > 0 ? '+' : '−'}${Math.abs(pct)}\u00a0%`}
    </span>
  );
};

const SessionLines = ({ data, today, period, onOpen }: {
  data: AppData; today: string; period: Period; onOpen: (sessionId: string) => void;
}) => {
  // undefined : pas encore touché, la première ligne est ouverte. null : tout est replié.
  const [open, setOpen] = useState<string | null | undefined>();
  const [picked, setPicked] = useState<string | undefined>();
  const all = useMemo(() => sessionLines(data), [data]);
  const lines = all.map(l => ({ ...l, shown: l.points.filter(p => inPeriod(p.date, period, today)) })).filter(l => l.shown.length);
  const openKey = open === undefined ? lines[0]?.key : open;

  return (
    <ChartCard title="Évolution par séance" subtitle={`Poids total soulevé : ta dernière séance face à la moyenne des précédentes ${SPAN[period]}`}>
      {!lines.length ? (
        <Empty>{all.length ? 'Pas encore de données sur cette période. Essaie « Tout ».' : 'Pas encore de données.'}</Empty>
      ) : (
        <ul className="divide-y divide-border/60">
          {lines.map(l => {
            const expanded = l.key === openKey;
            const pct = lastVersusOthers(l.shown);
            const last = l.shown[l.shown.length - 1];
            const selected = l.shown.find(p => p.sessionId === picked) ?? last;
            // La fois d'avant peut être plus vieille que la période affichée.
            const before = l.points[l.points.findIndex(p => p.sessionId === selected.sessionId) - 1];
            const diff = before && Math.round(selected.tonnage - before.tonnage);
            const marked = l.shown.some((p, i) => i > 0 && p.newProgram);
            return (
              <li key={l.key}>
                <button type="button" aria-expanded={expanded} onClick={() => { setOpen(expanded ? null : l.key); setPicked(undefined); }}
                  className="flex min-h-16 w-full items-center gap-2 py-2 text-left active:brightness-125">
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold leading-tight text-foreground">{l.label}</span>
                    <span className="block text-[11px] tabular-nums text-muted-foreground">{formatLoad(last.tonnage)} kg</span>
                  </span>
                  <Spark points={l.shown} />
                  <span className="w-[68px] shrink-0 text-right"><Trend pct={pct} /></span>
                  <ChevronDown size={14} aria-hidden className={`shrink-0 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>
                {expanded && (
                  <div className="space-y-3 pb-3 pt-1">
                    <Chart kind="line" axis lineTone="neutral" ticksOf={tonTicks} selected={selected.sessionId} onSelect={setPicked} format={v => `${formatLoad(v)} kg`}
                      data={l.shown.map((p, i) => ({
                        key: p.sessionId, label: shortDate(p.date), date: p.date, value: p.tonnage, tone: 'neutral', mark: i > 0 && p.newProgram,
                        aria: `${shortDate(p.date)} : ${formatLoad(p.tonnage)} kg${i > 0 && p.newProgram ? ', nouveau programme' : ''}`,
                      }))} />
                    {marked && (
                      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span aria-hidden className="h-3 w-px bg-muted-foreground" />Changement de programme
                      </p>
                    )}
                    <Readout date={shortDate(selected.date)} value={`${formatLoad(selected.tonnage)} kg`} tone="neutral"
                      note={before && (
                        <p className="text-[11px] text-foreground/85">
                          {diff === 0 ? 'Pareil que la fois d\'avant' : `${diff > 0 ? '+' : '−'}${formatLoad(Math.abs(diff))} kg par rapport à la fois d'avant`}
                        </p>
                      )}
                      source={selected.programName ? `${selected.typeName} · ${selected.programName}` : selected.typeName}
                      onOpen={() => onOpen(selected.sessionId)} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </ChartCard>
  );
};

export default SessionLines;
