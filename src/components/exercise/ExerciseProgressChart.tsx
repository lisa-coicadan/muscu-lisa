import { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, ReferenceLine } from 'recharts';
import { formatWeightDisplayFor } from '@/lib/exerciseNormalize';
import { formatRpe, clampRpe } from '@/lib/effort';
import { RPE_TONE_COLOR, RPE_TONE_LABEL, RpeTone, rpeTone } from '@/lib/exerciseProgress';
import { rangeCutoffDate, RangeFilter } from '../RangeButtons';
import { HistoryEntry } from './types';

const chartStyle = { fontSize: 10, fill: 'hsl(240 12% 72%)' };
const LINE_COLOR = 'hsl(240 8% 58%)';
const NEUTRAL_DOT = 'hsl(0 0% 92%)';

const PERIODS: { value: RangeFilter; label: string }[] = [
  { value: '1m', label: '1m' },
  { value: '3m', label: '3m' },
  { value: '1y', label: '1a' },
  { value: 'all', label: 'Tout' },
];

interface Point {
  iso: string;
  date: number;
  value: number;
  weight: number;
  reps: number;
  rpe?: number;
}

interface Props {
  /** L'historique de la variante affichée (une variante à la fois). */
  history: HistoryEntry[];
  bodyweightOptional: boolean;
  range: RangeFilter;
  onRangeChange: (r: RangeFilter) => void;
  onOpenSession: (isoDate: string) => void;
}

const ExerciseProgressChart = ({ history, bodyweightOptional, range, onRangeChange, onOpenSession }: Props) => {
  const [showRpe, setShowRpe] = useState(true);
  const [selectedIso, setSelectedIso] = useState<string | null>(null);

  // Le meilleur 1RM estimé de chaque jour (jamais une tentative ratée) ; le RPE vient de ce jour-là.
  const points = useMemo<Point[]>(() => {
    const cutoff = rangeCutoffDate(range);
    const byDate: Record<string, HistoryEntry> = {};
    const rpeByDate: Record<string, number> = {};
    history.forEach(h => {
      if (cutoff && new Date(h.date + 'T00:00:00') < cutoff) return;
      if (h.difficulty !== undefined) rpeByDate[h.date] = h.difficulty;
      if (h.failed) return;
      if (!byDate[h.date] || h.e1rm > byDate[h.date].e1rm) byDate[h.date] = h;
    });
    return Object.values(byDate)
      .map(h => ({
        iso: h.date,
        date: new Date(h.date + 'T00:00:00').getTime(),
        value: h.e1rm, weight: h.weight, reps: h.reps,
        rpe: rpeByDate[h.date] === undefined ? undefined : clampRpe(rpeByDate[h.date]),
      }))
      .sort((a, b) => a.date - b.date);
  }, [history, range]);

  // L'interrupteur n'existe que si un RPE a été noté pour cet exercice.
  const hasRpe = useMemo(() => history.some(h => h.difficulty !== undefined), [history]);
  const colorRpe = hasRpe && showRpe;
  const selected = points.find(p => p.iso === selectedIso) ?? null;
  const dotColor = (p: Point) => (colorRpe && p.rpe !== undefined ? RPE_TONE_COLOR[rpeTone(p.rpe)] : NEUTRAL_DOT);

  return (
    <div className="mb-2">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex gap-1" role="group" aria-label="Période">
          {PERIODS.map(p => (
            <button
              key={p.value}
              type="button"
              onClick={() => { onRangeChange(p.value); setSelectedIso(null); }}
              aria-pressed={range === p.value}
              className={`touch-target inline-flex items-center justify-center rounded-lg px-2.5 text-xs font-medium transition-colors ${
                range === p.value ? 'border border-accent-blue/50 bg-accent-blue/15 text-accent-blue' : 'bg-secondary text-muted-foreground'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {hasRpe && (
          <button
            type="button"
            role="switch"
            aria-checked={showRpe}
            onClick={() => setShowRpe(v => !v)}
            className="touch-target inline-flex items-center gap-2 rounded-lg px-1.5 text-xs text-muted-foreground"
          >
            <span className={`relative h-5 w-9 rounded-full transition-colors ${showRpe ? 'bg-accent-blue' : 'bg-secondary'}`}>
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${showRpe ? 'left-[18px]' : 'left-0.5'}`} />
            </span>
            RPE
          </button>
        )}
      </div>

      {points.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8">
          <p className="text-xs text-muted-foreground">Pas de séance sur cette période.</p>
          {range !== 'all' && (
            <button type="button" onClick={() => onRangeChange('all')} className="btn-secondary-outline min-h-11 rounded-lg px-4 text-xs font-medium">
              Voir tout
            </button>
          )}
        </div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={170}>
            <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(240 12% 20%)" />
              <XAxis
                dataKey="date"
                type="number"
                domain={['dataMin', 'dataMax']}
                scale="time"
                padding={{ left: 8, right: 8 }}
                tickFormatter={(ts: number) => new Date(ts).toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' })}
                tick={chartStyle} axisLine={false} tickLine={false}
              />
              <YAxis
                domain={bodyweightOptional ? [(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)] : ['auto', 'auto']}
                tick={chartStyle} axisLine={false} tickLine={false} width={40}
              />
              {bodyweightOptional && (
                <ReferenceLine y={0} stroke="hsl(240 12% 45%)" strokeDasharray="4 4" strokeWidth={1}
                  label={{ value: 'Poids de corps', position: 'insideBottomLeft', fill: 'hsl(240 12% 60%)', fontSize: 9 }} />
              )}
              <Line isAnimationActive={false}
                type="monotone"
                dataKey="value"
                stroke={LINE_COLOR}
                strokeWidth={2}
                dot={(p: { cx: number; cy: number; payload: Point }) => {
                  const on = p.payload.iso === selectedIso;
                  return (
                    <g key={p.payload.iso} onClick={() => setSelectedIso(on ? null : p.payload.iso)} style={{ cursor: 'pointer' }}>
                      {/* Grande zone invisible : le point seul est trop petit pour le pouce. */}
                      <circle cx={p.cx} cy={p.cy} r={16} fill="transparent" />
                      <circle cx={p.cx} cy={p.cy} r={on ? 5.5 : 4.2} fill={dotColor(p.payload)} stroke={on ? 'white' : dotColor(p.payload)} strokeWidth={on ? 2 : 1.7} />
                    </g>
                  );
                }}
                activeDot={false}
              />
            </LineChart>
          </ResponsiveContainer>

          {selected && (
            <div role="status" className="mt-1 flex items-center justify-between gap-3 rounded-xl border border-accent-blue/30 bg-secondary px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground">
                  {new Date(selected.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                  {' · '}{formatWeightDisplayFor(selected.weight, bodyweightOptional)}×{selected.reps}
                  {selected.rpe !== undefined && <> · RPE {formatRpe(selected.rpe)}</>}
                </p>
                <p className="text-[11px] text-muted-foreground">1RM estimé {selected.value} kg</p>
              </div>
              <button type="button" onClick={() => onOpenSession(selected.iso)} className="min-h-11 shrink-0 whitespace-nowrap text-xs font-medium text-accent-blue">
                Voir la séance ›
              </button>
            </div>
          )}

          {colorRpe && (
            <div className="mt-2 flex items-center gap-3 text-[10px] text-muted-foreground" aria-label="Légende RPE">
              {(['easy', 'medium', 'hard'] as RpeTone[]).map(t => (
                <span key={t} className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-full" style={{ background: RPE_TONE_COLOR[t] }} />
                  {RPE_TONE_LABEL[t]}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ExerciseProgressChart;
