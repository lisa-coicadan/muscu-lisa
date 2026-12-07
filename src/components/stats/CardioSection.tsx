import { useState } from 'react';
import type { AppData, CardioActivityType } from '@/lib/types';
import { formatCardioDistance, formatPace } from '@/lib/cardio';
import { bucketByDayOrWeek, cardioStats, formatHours, trendTones, Period, shortDate } from '@/lib/statsPage';
import { Chart, ChartCard, Empty, Picker, Readout, SectionHead, Tile, Tiles } from './StatsUi';

const weekday = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('fr-FR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '');
const km = (v: number) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`;
const paceShort = (v: number) => formatPace(v).replace(/\s*\/\s*km|\s*min\/km/i, '');

const CardioSection = ({ data, today, period, onPeriod }: {
  data: AppData; today: string; period: Period; onPeriod: (p: Period) => void;
}) => {
  const [filter, setFilter] = useState<CardioActivityType | 'all'>('all');
  const [pickedDuration, setPickedDuration] = useState<string | undefined>();
  const [pickedDistance, setPickedDistance] = useState<string | undefined>();
  const [pickedPace, setPickedPace] = useState<string | undefined>();
  const all = data.cardioSessions ?? [];
  const types = Array.from(new Set(all.map(s => s.activityType)));
  const active = filter !== 'all' && types.includes(filter) ? filter : null;
  const stats = cardioStats(all, active, period, today);
  const byDay = period === 'week';
  const bucketLabel = (start: string) => (byDay ? weekday(start) : shortDate(start));
  const bucketTitle = (start: string) => (byDay ? shortDate(start) : `Semaine du ${shortDate(start)}`);

  const durations = bucketByDayOrWeek(stats.list, s => s.durationMinutes, period, today);
  const duration = durations.find(b => b.start === pickedDuration) ?? [...durations].reverse().find(b => b.count);
  const distances = bucketByDayOrWeek(stats.withDistance, s => s.distanceKm!, period, today);
  const distance = distances.find(b => b.start === pickedDistance) ?? [...distances].reverse().find(b => b.count);
  const pace = stats.paced.find(p => p.session.id === pickedPace) ?? stats.paced[stats.paced.length - 1];
  // Une allure plus basse est plus rapide : elle est en vert.
  const paceTones = trendTones(stats.paced.map(p => p.pace), true);
  const toneOf = (id: string) => paceTones[stats.paced.findIndex(p => p.session.id === id)];
  const outings = (n: number) => `${n} sortie${n > 1 ? 's' : ''}`;

  return (
    <div className="space-y-3">
      <div>
        <SectionHead title="Cardio" caption="Repères de cardio" period={period} onPeriod={onPeriod} />
        {types.length > 1 && (
          <div className="my-2">
            <Picker label="Activité" value={active ?? 'all'} onChange={v => setFilter(v as CardioActivityType | 'all')}
              options={[{ value: 'all' as const, label: 'Toutes les activités' }, ...types.map(t => ({ value: t, label: t }))]} />
          </div>
        )}
        <Tiles>
          <Tile label="Durée" value={stats.minutes === null ? '—' : formatHours(stats.minutes)}
            hint={stats.list.length ? `sur ${outings(stats.list.length)}` : 'pas encore de données'} />
          <Tile label="Distance" value={stats.distanceKm === null ? '—' : km(stats.distanceKm)}
            hint={stats.distanceKm === null ? 'non renseignée' : `sur ${stats.withDistance.length} / ${outings(stats.list.length)}`} />
          <Tile label="Allure" value={stats.pace === null ? '—' : paceShort(stats.pace)}
            hint={stats.paceType ? `min/km · ${stats.paceType}` : 'non comparable'} />
        </Tiles>
      </div>

      <ChartCard title={byDay ? 'Durée cardio par jour' : 'Durée cardio par semaine'} subtitle={active ?? undefined}>
        {!stats.list.length || !duration ? <Empty>Pas encore de données sur cette période.</Empty> : (
          <>
            <Chart kind="bar" selected={duration.start} onSelect={setPickedDuration} format={v => (v ? formatHours(v) : '0')}
              data={durations.map(b => ({ key: b.start, label: bucketLabel(b.start), value: b.value, aria: `${bucketTitle(b.start)} : ${b.count ? formatHours(b.value) : 'aucune sortie'}` }))} />
            <Readout date={bucketTitle(duration.start)} value={duration.count ? formatHours(duration.value) : '—'} tone="blue"
              source={duration.count ? outings(duration.count) : 'Aucune sortie'} />
          </>
        )}
      </ChartCard>

      <ChartCard title={byDay ? 'Distance par jour' : 'Distance par semaine'}
        subtitle={stats.list.length ? `Distance renseignée pour ${stats.withDistance.length} sortie${stats.withDistance.length > 1 ? 's' : ''} sur ${stats.list.length}` : undefined}>
        {!distance || !stats.withDistance.length ? <Empty>Pas de distance renseignée sur cette période.</Empty> : (
          <>
            <Chart kind="bar" selected={distance.start} onSelect={setPickedDistance} format={v => (v ? km(v) : '0')}
              data={distances.map(b => ({ key: b.start, label: bucketLabel(b.start), value: b.count ? b.value : null, aria: `${bucketTitle(b.start)} : ${b.count ? formatCardioDistance(b.value, active ?? 'Course à pied') : 'aucune distance'}` }))} />
            <Readout date={bucketTitle(distance.start)} value={distance.count ? km(distance.value) : '—'} tone="blue"
              source={distance.count ? outings(distance.count) : 'Aucune distance renseignée'} />
          </>
        )}
      </ChartCard>

      <ChartCard title="Allure par sortie" subtitle={stats.paceType ? `${stats.paceType} · min/km · une valeur plus basse est plus rapide` : undefined}>
        {!pace ? <Empty>Non comparable : il faut une distance renseignée en course, natation ou vélo.</Empty> : (
          <>
            <Chart kind="line" selected={pace.session.id} onSelect={setPickedPace} format={paceShort}
              data={stats.paced.map(p => ({ tone: toneOf(p.session.id), key: p.session.id, label: shortDate(p.session.date), value: p.pace, aria: `${shortDate(p.session.date)} : ${formatPace(p.pace)}` }))} />
            {stats.paced.length === 1 && <p className="text-[11px] text-muted-foreground">Premier repère enregistré.</p>}
            <Readout date={shortDate(pace.session.date)} value={formatPace(pace.pace)} tone={toneOf(pace.session.id)}
              source={`${formatCardioDistance(pace.session.distanceKm!, pace.session.activityType)} en ${formatHours(pace.session.durationMinutes)}`} />
          </>
        )}
      </ChartCard>
    </div>
  );
};

export default CardioSection;
