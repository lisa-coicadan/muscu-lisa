import { useState } from 'react';
import { Check } from 'lucide-react';
import type { AppData, SessionLog } from '@/lib/types';
import { formatCardioDuration } from '@/lib/cardio';
import { activeDays, coverage, Day, Period, plannedRows, programSplit, shortDate, weekGrid } from '@/lib/statsPage';
import { ChartCard, Empty, PairChart, SectionHead, Tile, Tiles } from './StatsUi';

const LETTERS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

const RegularitySection = ({ data, today, period, onPeriod, onOpenSession }: {
  data: AppData; today: string; period: Period; onPeriod: (p: Period) => void; onOpenSession: (s: SessionLog) => void;
}) => {
  const [picked, setPicked] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const weeks = weekGrid(data, period, today);
  const shown = showAll ? weeks : weeks.slice(0, 8);
  const days = activeDays(data, period, today);
  const planned = plannedRows(data.sessions, period, today);
  const repRows = planned.rows.filter(r => r.comparison.repsPlanned > 0);
  const split = programSplit(data, period, today);
  const scale = Math.max(split.expected, ...split.rows.map(r => r.count), 1);
  const day: Day | undefined = weeks.flat().find(d => d.date === picked);
  const periodLabel = period === 'week' ? 'cette semaine' : period === 'month' ? 'sur 4 semaines' : 'depuis le début';

  return (
    <div className="space-y-3">
      <div>
        <SectionHead title="Régularité" caption="Repères de régularité" period={period} onPeriod={onPeriod} />
        <Tiles>
          <Tile label="Jours actifs" value={days} hint={periodLabel} />
          <Tile label="Répartition du programme" value={split.balance ?? '—'}
            tone={!split.balance ? undefined : split.balance === 'Équilibrée' ? 'success' : 'warning'}
            hint={split.balance ? `sur ${split.rows.length} types` : 'pas encore comparable'} />
          <Tile label="Répétitions faites / prévues"
            value={repRows.length ? `${Math.round((planned.repsDone / planned.repsPlanned) * 100)} %` : '—'}
            hint={repRows.length ? coverage(repRows.length, planned.total) : 'pas encore de données comparables'} />
        </Tiles>
      </div>

      <ChartCard title="Jours actifs" subtitle={`Touche un jour coloré pour voir son activité${shown.length > 1 ? ' · semaine en cours en bas' : ''}`}>
        {weeks.length > shown.length && (
          <button type="button" onClick={() => setShowAll(true)} className="btn-secondary-outline min-h-11 w-full rounded-xl text-xs font-semibold">
            Voir les {weeks.length - shown.length} semaines précédentes
          </button>
        )}
        <div>
          <div aria-hidden className="grid grid-cols-7 text-center text-[10px] text-muted-foreground">
            {LETTERS.map(l => <span key={l}>{l}</span>)}
          </div>
          {[...shown].reverse().map(week => (
            <div key={week[0].date} className="grid grid-cols-7">
              {week.map(d => {
                const on = d.strength.length + d.cardio.length > 0;
                const label = `${shortDate(d.date)} : ${on ? 'jour actif' : 'pas d\'activité'}`;
                const dot = (
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full ${on ? 'bg-success text-success-foreground' : 'bg-secondary'} ${picked === d.date ? 'ring-2 ring-primary ring-offset-2 ring-offset-card' : ''}`}>
                    {on && <Check size={14} strokeWidth={3} />}
                  </span>
                );
                return on ? (
                  <button key={d.date} type="button" aria-label={label} aria-pressed={picked === d.date} onClick={() => setPicked(d.date)}
                    className="flex min-h-11 items-center justify-center active:scale-95">{dot}</button>
                ) : (
                  <span key={d.date} role="img" aria-label={label} className="flex min-h-11 items-center justify-center">{dot}</span>
                );
              })}
            </div>
          ))}
        </div>
        {day && (
          <ul className="rounded-xl bg-secondary/70 px-3 py-1" aria-live="polite">
            {day.strength.map(s => (
              <li key={s.id} className="flex min-h-11 items-center justify-between gap-3">
                <span className="text-sm text-foreground">{shortDate(day.date)} · {s.workoutTypeName}</span>
                <button type="button" onClick={() => onOpenSession(s)} className="btn-secondary-outline min-h-11 rounded-xl px-5 text-sm font-semibold">Voir</button>
              </li>
            ))}
            {day.cardio.map(c => (
              <li key={c.id} className="flex min-h-11 items-center text-sm text-foreground">
                {shortDate(day.date)} · {c.activityType} · {formatCardioDuration(c.durationMinutes)}
              </li>
            ))}
          </ul>
        )}
      </ChartCard>

      <ChartCard title="Répartition du programme" subtitle="Le trait blanc marque une part égale entre les types">
        {split.total === 0 ? <Empty>Pas encore de séance du programme actif sur cette période.</Empty> : (
          <ul className="space-y-3">
            {split.rows.map(r => (
              <li key={r.id}>
                <div className="flex justify-between gap-3 text-xs">
                  <span className="min-w-0 truncate font-semibold text-foreground">{r.name}</span>
                  <span className="shrink-0 tabular-nums text-foreground">{r.count} séance{r.count > 1 ? 's' : ''}</span>
                </div>
                <div className="relative mt-1.5 h-2 rounded-full bg-secondary">
                  <div className="h-full rounded-full bg-accent-blue" style={{ width: `${(r.count / scale) * 100}%` }} />
                  <span aria-hidden className="absolute -top-0.5 h-3 w-0.5 bg-foreground" style={{ left: `calc(${(split.expected / scale) * 100}% - 1px)` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </ChartCard>

      <ChartCard title="Répétitions prévues / réalisées" subtitle={repRows.length ? coverage(repRows.length, planned.total) : undefined}>
        {!repRows.length ? (
          <Empty>Pas encore de données comparables : seules les séances démarrées à partir de maintenant gardent ce qui était prévu.</Empty>
        ) : (
          <PairChart
            onSelect={id => { const s = data.sessions.find(x => x.id === id); if (s) onOpenSession(s); }}
            data={repRows.map(({ session, comparison }) => ({
              key: session.id, label: shortDate(session.date), planned: comparison.repsPlanned, done: comparison.repsDone,
              aria: `Séance du ${shortDate(session.date)} : ${comparison.repsDone} répétitions faites sur ${comparison.repsPlanned} prévues`,
            }))} />
        )}
      </ChartCard>
    </div>
  );
};

export default RegularitySection;
