import type { AppData, SessionLog } from '@/lib/types';
import { addDays, coverage, goalWeeks, longestPauseSpan, Period, PERIOD_LABELS, plannedRows, programSplit, setsByWeek, shortDate } from '@/lib/statsPage';
import SplitPie from './SplitPie';
import { ChartCard, Empty, PairChart, Ratio, SectionHead, Tile, Tiles } from './StatsUi';

const RegularitySection = ({ data, today, period: chosen, onPeriod, onOpenSession }: {
  data: AppData; today: string; period: Period; onPeriod: (p: Period) => void; onOpenSession: (s: SessionLog) => void;
}) => {
  // Une seule semaine ne dit rien de la régularité.
  const period: Period = chosen === 'week' ? 'month' : chosen;
  const weeks = goalWeeks(data, period, today);
  const pause = longestPauseSpan(data, period, today);
  // Part des répétitions prévues réellement faites, et écart avec la période d'avant.
  const planned = plannedRows(data.sessions, period, today, data.workoutTypes);
  const share = (p: { repsDone: number; repsPlanned: number }) => (p.repsPlanned ? Math.round((p.repsDone / p.repsPlanned) * 100) : null);
  const reps = share(planned);
  const days = period === 'quarter' ? 90 : 30;
  const repsBefore = period === 'all' ? null : share(plannedRows(data.sessions, period, addDays(today, -days), data.workoutTypes));
  const repsDelta = reps === null || repsBefore === null ? null : reps - repsBefore;
  const repsTrend = period === 'all' ? 'depuis le début'
    : repsDelta === null ? 'rien à comparer'
    : `${repsDelta >= 0 ? '+' : ''}${repsDelta} pts`;
  const openById = (id: string) => {
    const s = data.sessions.find(x => x.id === id);
    if (s) onOpenSession(s);
  };
  const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;
  const split = programSplit(data, period, today);
  const programName = data.programs?.find(p => p.id === data.activeProgramId)?.name;
  const periodLabel = period === 'all' ? 'depuis le début' : `sur ${PERIOD_LABELS[period]}`;

  return (
    <div className="space-y-3">
      <div>
        <SectionHead title="Régularité" period={period} onPeriod={onPeriod} options={['month', 'quarter', 'all']} />
        <Tiles columns={3}>
          <Tile label="Semaines objectif atteint"
            value={weeks?.total ? <Ratio className="text-primary" done={weeks.hit} goal={weeks.total} /> : '—'}
            progress={weeks?.total ? { done: weeks.hit, goal: weeks.total } : undefined}
            hint={weeks ? (period === 'all' ? 'depuis le début' : period === 'quarter' ? '13 dernières semaines' : '4 dernières semaines') : 'aucun objectif défini'} />
          <Tile label="Plus longue pause" value={pause === null ? '—' : plural(pause.days, 'jour')}
            hint={!pause?.from ? periodLabel : pause.from === pause.to ? `le ${shortDate(pause.from)}` : `du ${shortDate(pause.from)} au ${shortDate(pause.to!)}`} />
          <Tile label="Répétitions faites / prévues"
            value={reps === null ? '—' : <span className="text-primary">{reps} %</span>}
            hint={reps === null ? 'pas encore de données comparables' : repsTrend}
            tone={!repsDelta ? undefined : repsDelta > 0 ? 'success' : 'danger'} />
        </Tiles>
      </div>

      <ChartCard title="Séries prévues / réalisées" subtitle={planned.rows.length > 0 && planned.rows.length < planned.total ? coverage(planned.rows.length, planned.total) : undefined}>
        {!planned.rows.length ? <Empty>Pas encore de données comparables sur cette période.</Empty> : (
          // Au-delà d'un mois, une paire par semaine : séance par séance, c'est illisible.
          period === 'month' ? (
            <PairChart onOpen={openById}
              data={planned.rows.map(({ session, comparison }) => ({
                key: session.id, label: shortDate(session.date), planned: comparison.setsPlanned, done: comparison.setsDone,
                aria: `Séance du ${shortDate(session.date)} : ${comparison.setsDone} séries faites sur ${comparison.setsPlanned} prévues`,
              }))} />
          ) : (
            <PairChart data={setsByWeek(planned.rows).map(w => ({
              key: w.start, label: shortDate(w.start), planned: w.planned, done: w.done,
              aria: `Semaine du ${shortDate(w.start)} : ${w.done} séries faites sur ${w.planned} prévues`,
            }))} />
          )
        )}
      </ChartCard>

      <ChartCard title={programName ? `Répartition du programme « ${programName} »` : 'Répartition du programme'}>
        {split.total === 0 ? <Empty>Pas encore de séance du programme actif sur cette période.</Empty> : <SplitPie rows={split.rows} total={split.total} />}
      </ChartCard>
    </div>
  );
};

export default RegularitySection;
