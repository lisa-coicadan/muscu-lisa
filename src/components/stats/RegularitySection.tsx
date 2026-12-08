import type { AppData } from '@/lib/types';
import { goalWeeks, longestPause, neglectedType, Period, PERIOD_LABELS, programSplit } from '@/lib/statsPage';
import SplitPie from './SplitPie';
import { ChartCard, Empty, Ratio, SectionHead, Tile, Tiles } from './StatsUi';

const RegularitySection = ({ data, today, period: chosen, onPeriod }: {
  data: AppData; today: string; period: Period; onPeriod: (p: Period) => void;
}) => {
  // Une seule semaine ne dit rien de la régularité.
  const period: Period = chosen === 'week' ? 'month' : chosen;
  const weeks = goalWeeks(data, period, today);
  const pause = longestPause(data, period, today);
  const neglected = neglectedType(data, today);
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
          <Tile label="Plus longue pause" value={pause === null ? '—' : plural(pause, 'jour')}
            hint={periodLabel} />
          <Tile label="Séance non réalisée depuis"
            value={!neglected ? '—' : neglected.days === null ? 'jamais' : neglected.days === 0 ? "aujourd'hui" : `${neglected.days} j`}
            hint={neglected ? <span className="block break-words text-xl font-bold leading-tight text-destructive">{neglected.name}</span> : 'pas encore de données'} />
        </Tiles>
      </div>

      <ChartCard title={programName ? `Répartition du programme « ${programName} »` : 'Répartition du programme'}>
        {split.total === 0 ? <Empty>Pas encore de séance du programme actif sur cette période.</Empty> : <SplitPie rows={split.rows} total={split.total} />}
      </ChartCard>
    </div>
  );
};

export default RegularitySection;
