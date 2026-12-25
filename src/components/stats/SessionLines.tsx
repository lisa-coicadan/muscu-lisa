import { useMemo, useState } from 'react';
import { ChevronDown, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import type { AppData } from '@/lib/types';
import { formatLoad } from '@/lib/formatLoad';
import { Period, shortDate } from '@/lib/statsPage';
import { RPE_TONE_COLOR } from '@/lib/exerciseProgress';
import { evolution, sessionForm, sessionLines, SessionPoint, shownLines } from '@/lib/sessionFamily';
import { Chart, ChartCard, Empty, Readout, roundTicks } from './StatsUi';

const percent = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}\u00a0%`;
const trendClass = (pct: number) => (pct > 0 ? 'text-success' : pct < 0 ? 'text-destructive' : 'text-muted-foreground');

// Au moins de −20 à +20 % : un petit écart reste petit à l'œil. La ligne « 0 » est toujours à l'écran.
const MIN_SCALE = 20;
const percentTicks = (min: number, max: number) =>
  roundTicks(Math.min(min, -MIN_SCALE), Math.max(max, MIN_SCALE), [5, 10, 20, 50, 100, 200, 500]).map(at => ({ at, label: percent(at) }));

type Compared = SessionPoint & { change: number };
// Une séance sans rien à comparer n'a pas de point : son changement de programme passe à la suivante.
const comparable = (points: SessionPoint[]) => {
  let pending = false;
  return points.flatMap((p): Compared[] => {
    const newProgram = pending || p.newProgram;
    pending = p.change === null && newProgram;
    return p.change === null ? [] : [{ ...p, change: p.change, newProgram }];
  });
};

// La courbe en tout petit, sur la même timeline que les autres lignes.
const Spark = ({ points, domain, dot }: { points: Compared[]; domain: [string, string]; dot?: string }) => {
  if (!points.length) return <span aria-hidden className="w-[92px] shrink-0" />;
  const values = points.map(p => p.change);
  const min = Math.min(...values, -MIN_SCALE), span = Math.max(...values, MIN_SCALE) - min;
  const start = Date.parse(domain[0]), range = Date.parse(domain[1]) - start;
  const y = (v: number) => 28 - ((v - min) / span) * 24;
  const at = points.map(p => [4 + (range ? (Date.parse(p.date) - start) / range : 1) * 84, y(p.change)]);
  const [cx, cy] = at[at.length - 1];
  return (
    <svg aria-hidden data-testid="mini-courbe" viewBox="0 0 92 32" className="h-8 w-[92px] shrink-0 text-foreground/85">
      <line x1={0} x2={92} y1={y(0)} y2={y(0)} stroke="hsl(var(--muted-foreground))" strokeWidth={1} />
      <polyline points={at.map(p => p.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={3.5} fill={dot ?? 'currentColor'} />
    </svg>
  );
};

const Trend = ({ pct, count }: { pct: number | null; count: number }) => {
  if (pct === null) return <span className="block text-[11px] leading-tight text-muted-foreground">{count === 1 ? '1 séance' : `${count} séances, exercices différents`}</span>;
  const Arrow = pct === 0 ? Minus : pct > 0 ? TrendingUp : TrendingDown;
  return (
    <span className={`flex items-center justify-end gap-1 whitespace-nowrap text-sm font-bold tabular-nums ${trendClass(pct)}`}>
      <Arrow size={14} aria-hidden />{pct === 0 ? 'Stable' : percent(pct)}
    </span>
  );
};

// « Moy. 3 dernières » seulement si c'est vrai pour tous les exercices du tableau.
const usualLabel = (times: number[]) => {
  if (new Set(times).size > 1) return 'Moy. dernières fois';
  return times[0] === 1 ? 'Dernière fois' : `Moy. ${times[0]} dernières`;
};

// D'où vient le % : les kg soulevés (poids × répétitions) de chaque exercice, face à l'habitude.
const Details = ({ point }: { point: SessionPoint }) => {
  const total = (k: 'now' | 'usual') => point.exercises.reduce((a, e) => a + e[k], 0);
  const rows = [...point.exercises, ...(point.exercises.length > 1 ? [{ name: 'Total', usual: total('usual'), now: total('now') }] : [])];
  return (
    <div className="mx-3 border-t border-border pb-2 pt-2">
      <table className="w-full text-xs tabular-nums">
        <caption className="sr-only">Kg soulevés par exercice</caption>
        <thead>
          <tr className="text-[10px] leading-tight text-muted-foreground">
            <th scope="col" className="text-left font-normal"><span className="sr-only">Exercice</span></th>
            <th scope="col" className="w-[96px] whitespace-nowrap pb-1 text-right font-normal">{usualLabel(point.exercises.map(e => e.times))}</th>
            <th scope="col" className="w-[76px] whitespace-nowrap pb-1 text-right font-normal">Cette séance</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e, i) => (
            <tr key={i} className={`border-t border-border ${i === point.exercises.length ? 'font-bold' : ''}`}>
              <th scope="row" className="break-words py-1.5 text-left font-[inherit] text-foreground">{e.name}</th>
              <td className="py-1.5 text-right text-muted-foreground">{formatLoad(Math.round(e.usual))} kg</td>
              <td className={`py-1.5 text-right font-bold ${trendClass(Math.round(e.now) - Math.round(e.usual))}`}>{formatLoad(Math.round(e.now))} kg</td>
            </tr>
          ))}
        </tbody>
      </table>
      {point.firstTimes.length > 0 && (
        <p className="pt-1 text-[11px] leading-snug text-muted-foreground">Pas comparé, première fois : {point.firstTimes.join(', ')}</p>
      )}
    </div>
  );
};

const FORM_LEGEND = [['easy', 'En forme'], ['medium', 'Moyen'], ['hard', 'À plat']] as const;

const SessionLines = ({ data, today, period, simple, onOpen }: {
  data: AppData; today: string; period: Period; simple: boolean; onOpen: (sessionId: string) => void;
}) => {
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | undefined>();
  const all = useMemo(() => sessionLines(data), [data]);
  const forms = useMemo(() => new Map(data.sessions.map(s => [s.id, sessionForm(s, simple)])), [data.sessions, simple]);
  const lines = shownLines(all, period, today);
  // Une seule timeline pour toutes les courbes : un type arrêté depuis longtemps s'arrête au début.
  const domain: [string, string] = [lines.reduce((min, l) => (l.points[0].date < min ? l.points[0].date : min), today), today];
  const dotOf = (id: string) => { const f = forms.get(id); return f ? RPE_TONE_COLOR[f.tone] : undefined; };

  return (
    <ChartCard title="Évolution par séance"
      subtitle="Le % : tes dernières séances face aux premières, sur les mêmes exercices.">
      {!lines.length ? (
        <Empty>{all.length ? 'Pas de séance depuis 3 mois. Essaie « Tout ».' : 'Pas encore de données.'}</Empty>
      ) : (
        <ul className="divide-y divide-border/60">
          {lines.map(l => {
            const expanded = l.key === open;
            const shown = comparable(l.points);
            const last = l.points[l.points.length - 1];
            const selected: SessionPoint = shown.find(p => p.sessionId === picked) ?? shown.find(p => p.sessionId === last.sessionId) ?? last;
            const form = forms.get(selected.sessionId);
            // Hors « Tout », la grande courbe commence à sa propre première séance : un type rare
            // ne tasse pas les points des autres.
            const own: [string, string] = period === 'all' ? domain : [l.points[0].date, today];
            const marked = shown.some(p => p.newProgram);
            return (
              <li key={l.key}>
                <button type="button" aria-expanded={expanded} onClick={() => { setOpen(expanded ? null : l.key); setPicked(undefined); }}
                  className="flex min-h-16 w-full items-center gap-2 py-2 text-left active:brightness-125">
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold leading-tight text-foreground">{l.label}</span>
                    <span className="block text-[11px] tabular-nums text-muted-foreground">{shortDate(last.date)} · {formatLoad(last.tonnage)} kg</span>
                  </span>
                  <Spark points={shown} domain={domain} dot={shown.length ? dotOf(shown[shown.length - 1].sessionId) : undefined} />
                  <span className="w-[68px] shrink-0 text-right"><Trend pct={evolution(l.points)} count={l.points.length} /></span>
                  <ChevronDown size={14} aria-hidden className={`shrink-0 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>
                {expanded && (
                  <div className="space-y-3 pb-3 pt-1">
                    {!shown.length ? (
                      <Empty>{l.points.length === 1 ? '1 séance faite.' : `${l.points.length} séances faites, sans exercice en commun.`} Refais les mêmes exercices pour voir ta courbe.</Empty>
                    ) : (
                      <>
                        <Chart kind="line" axis lineTone="neutral" baseline={0} domain={own} ticksOf={percentTicks} selected={selected.sessionId} onSelect={setPicked} format={percent}
                          data={shown.map(p => ({
                            key: p.sessionId, label: shortDate(p.date), date: p.date, value: p.change, tone: 'neutral', mark: p.newProgram, dot: dotOf(p.sessionId),
                            aria: `${shortDate(p.date)} : ${percent(p.change)}, ${formatLoad(p.tonnage)} kg${forms.get(p.sessionId) ? `, ${forms.get(p.sessionId)!.label}` : ''}${p.newProgram ? ', nouveau programme' : ''}`,
                          }))} />
                        <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                          <span className="font-semibold text-foreground">0 % = ton habitude</span>
                          {FORM_LEGEND.map(([tone, label]) => (
                            <span key={tone} className="flex items-center gap-1.5">
                              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: RPE_TONE_COLOR[tone] }} />{label}
                            </span>
                          ))}
                          {marked && <span className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-px bg-muted-foreground" />Changement de programme</span>}
                        </p>
                      </>
                    )}
                    <div className="rounded-xl bg-secondary/70">
                      <Readout date={shortDate(selected.date)} value={`${formatLoad(selected.tonnage)} kg`} tone="neutral" bare
                        note={(
                          <p className="flex flex-wrap gap-x-2 text-[11px] font-semibold">
                            {selected.change === null ? <span className="text-muted-foreground">Rien à comparer : exercices nouveaux</span>
                              : <span className={trendClass(selected.change)}>{selected.change === 0 ? 'Autant que d\'habitude' : `${Math.abs(selected.change)}\u00a0% de ${selected.change > 0 ? 'plus' : 'moins'} que d'habitude`}</span>}
                            {form && <span style={{ color: RPE_TONE_COLOR[form.tone] }}>Forme : {form.label}</span>}
                          </p>
                        )}
                        source={selected.programName ? `${selected.typeName} · ${selected.programName}` : selected.typeName}
                        onOpen={() => onOpen(selected.sessionId)} />
                      {selected.exercises.length > 0 && <Details point={selected} />}
                    </div>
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
