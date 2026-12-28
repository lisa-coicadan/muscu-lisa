import { useState } from 'react';
import type { AppData, CardioActivityType } from '@/lib/types';
import { formatCardioDistance, formatPace } from '@/lib/cardio';
import { addDays, bucketByDayOrWeek, cardioStats, formatHours, PERIOD_LABELS, recordBreaks, Period, shortDate } from '@/lib/statsPage';
import { CardioEntry, finisherEntries } from '@/lib/sessionCardio';
import { UsualCount, withUsualPace } from '@/lib/cardioUsual';
import DistanceDurationChart from './DistanceDurationChart';
import { gainText, gainTone, shortDistance } from './cardioGain';
import { Chart, ChartCard, Empty, Legend, Picker, Readout, roundTicks, SectionHead, Tile, Tiles } from './StatsUi';

const weekday = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('fr-FR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '');
const km = (v: number) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`;
// La natation se lit aux 100 m (sa distance est en mètres), le reste au kilomètre.
const perUnit = (v: number, type: CardioActivityType | null) => (type === 'Natation' ? v / 10 : v);
const paceUnit = (type: CardioActivityType | null) => (type === 'Natation' ? 'min/100 m' : 'min/km');
const paceShort = (v: number, type: CardioActivityType | null) => formatPace(perUnit(v, type)).replace(/\s*\/\s*km|\s*min\/km/i, '');
const paceFull = (v: number, type: CardioActivityType | null) => `${paceShort(v, type)}${type === 'Natation' ? '/100 m' : '/km'}`;

// Graduations rondes en minutes:secondes, dans l'unité affichée.
const paceTicks = (type: CardioActivityType | null) => (min: number, max: number) => {
  const factor = (type === 'Natation' ? 0.1 : 1) * 60;
  return roundTicks(min * factor, max * factor, [5, 10, 15, 30, 60, 120, 300])
    .map(s => ({ at: s / factor, label: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }));
};

const CardioSection = ({ data, today }: { data: AppData; today: string }) => {
  // Une seule période pour les cases et les graphiques : elles parlent des mêmes sorties.
  const [period, setPeriod] = useState<Period>('month');
  const [filter, setFilter] = useState<CardioActivityType | 'all' | 'finisher'>('all');
  const [pickedDuration, setPickedDuration] = useState<string | undefined>();
  const [pickedDistance, setPickedDistance] = useState<string | undefined>();
  const [pickedPace, setPickedPace] = useState<string | undefined>();
  const [usualCount, setUsualCount] = useState<UsualCount>(3);
  // Sorties, et cardio fait en fin de séance de muscu : mêmes totaux, mais jamais la même allure.
  const alone: CardioEntry[] = data.cardioSessions ?? [];
  const finishers = finisherEntries(data.sessions);
  const types = Array.from(new Set(alone.map(s => s.activityType)));
  const active = filter !== 'all' && filter !== 'finisher' && types.includes(filter) ? filter : null;
  const onlyFinishers = filter === 'finisher' && finishers.length > 0;
  const all = active ? alone : onlyFinishers ? finishers : [...alone, ...finishers];
  const title = active ?? (onlyFinishers ? 'En fin de séance muscu' : undefined);
  const stats = cardioStats(all, active, period, today);
  const kpi = stats;
  const byDay = period === 'week';
  const bucketLabel = (start: string) => (byDay ? weekday(start) : shortDate(start));
  const bucketTitle = (start: string) => (byDay ? shortDate(start) : `Semaine du ${shortDate(start)}`);

  // Les barres couvrent des semaines entières, même la première, entamée avant les 30 jours.
  const whole = cardioStats(all, active, 'all', today);
  const durations = bucketByDayOrWeek(whole.list, s => s.durationMinutes, period, today);
  const duration = durations.find(b => b.start === pickedDuration) ?? [...durations].reverse().find(b => b.count);
  const distances = bucketByDayOrWeek(whole.withDistance, s => s.distanceKm!, period, today);
  const distance = distances.find(b => b.start === pickedDistance) ?? [...distances].reverse().find(b => b.count);
  // Une étoile à chaque meilleure allure battue, sur tout l'historique de l'activité (plus bas = mieux).
  // Une sortie sans date (ancien défaut) ne peut pas être placée dans le temps.
  const history = cardioStats(all, stats.paceType, 'all', today).paced.filter(p => p.session.date);
  const records = recordBreaks(history, p => p.pace, true);
  const starred = new Set(records.map(p => p.session.id));
  const latest = records[records.length - 1]?.session.id;
  // Les deux graphiques par sortie montrent les mêmes, et partagent la sortie choisie.
  // La moyenne se calcule sur tout l'historique : la première sortie affichée a aussi un « avant ».
  const shown = new Set(stats.paced.map(p => p.session.id));
  const compared = withUsualPace(history, stats.paceType, usualCount).filter(p => shown.has(p.session.id));
  const pace = compared.find(p => p.session.id === pickedPace) ?? compared[compared.length - 1];
  const verdict = pace && `hsl(var(${pace.gain === null ? '--accent-blue' : gainTone(pace.gain)}))`;
  // La droite des deux graphiques est aujourd'hui : du temps sans sortie se voit comme un espace.
  const first = compared[0]?.session.date ?? today;
  const last = compared[compared.length - 1]?.session.date ?? today;
  const end = last > today ? last : today;
  const domain: [string, string] = [first < end ? first : addDays(end, -7), end];
  // Moyennes de la période affichée, dans la même unité que le chiffre d'à côté ; une semaine sans sortie ne compte pas.
  const mean = (list: { value: number; count: number }[]) => {
    const used = list.filter(b => b.count);
    return used.reduce((a, b) => a + b.value, 0) / (used.length || 1);
  };
  const span = period === 'all' ? 'depuis le début' : `sur ${PERIOD_LABELS[period]}`;
  const perBar = `par ${byDay ? 'jour' : 'semaine'} · ${span}`;
  const outing = pace ? `${shortDistance(pace.session.distanceKm!, pace.session.activityType)} en ${formatHours(pace.session.durationMinutes)}` : '';
  // Dès qu'une fin de séance entre dans le compte, « sortie » ne serait plus juste.
  const word = stats.list.some(s => s.finisher) ? 'activité' : 'sortie';
  const outings = (n: number, w = word) => `${n} ${w}${n > 1 ? 's' : ''}`;
  const nextStart = (start: string) => durations.find(b => b.start > start)?.start ?? '9999';
  // Part d'une barre faite en fin de séance de muscu : en minutes, ou en kilomètres.
  const partOf = (start: string, value: (f: CardioEntry) => number) => (active ? 0 : finishers.filter(f => f.date >= start && f.date < nextStart(start)).reduce((n, f) => n + value(f), 0));
  const extraOf = (start: string) => partOf(start, f => f.durationMinutes);
  const extraKmOf = (start: string) => partOf(start, f => f.distanceKm ?? 0);
  // Légende dès qu'une part rose est visible, même dans la première semaine entamée avant la période.
  const mixed = !onlyFinishers && durations.some(b => extraOf(b.start) > 0);
  const mixedKm = !onlyFinishers && distances.some(b => extraKmOf(b.start) > 0);
  const legend = <Legend items={[{ label: 'Sorties cardio', tone: 'blue' }, { label: 'En fin de séance muscu', tone: 'strength' }]} />;

  return (
    <div className="space-y-3">
      <div>
        <SectionHead title="Cardio" period={period} onPeriod={setPeriod} />
        {types.length + (finishers.length ? 1 : 0) > 1 && (
          <div className="my-2">
            <Picker label="Activité" value={active ?? (onlyFinishers ? 'finisher' : 'all')} onChange={v => setFilter(v as typeof filter)}
              options={[{ value: 'all' as const, label: 'Toutes les activités' }, ...types.map(t => ({ value: t, label: t })), ...(finishers.length ? [{ value: 'finisher' as const, label: 'En fin de séance muscu' }] : [])]} />
          </div>
        )}
        <Tiles>
          <Tile label="Durée" value={kpi.minutes === null ? '—' : formatHours(kpi.minutes)}
            hint={kpi.list.length ? `sur ${outings(kpi.list.length)}` : 'pas encore de données'} />
          <Tile label="Distance" value={kpi.distanceKm === null ? '—' : km(kpi.distanceKm)}
            hint={kpi.distanceKm === null ? 'non renseignée' : kpi.withDistance.length === kpi.list.length ? `sur ${outings(kpi.list.length)}` : `sur ${kpi.withDistance.length} / ${outings(kpi.list.length)}`} />
          <Tile label="Allure" value={kpi.pace === null ? '—' : paceShort(kpi.pace, kpi.paceType)}
            hint={kpi.paceType ? `${paceUnit(kpi.paceType)} · ${kpi.paceType}` : 'non comparable'} />
        </Tiles>
      </div>

      <ChartCard title={byDay ? 'Durée cardio par jour' : 'Durée cardio par semaine'} subtitle={title}>
        {!stats.list.length || !duration ? <Empty>Pas encore de données sur cette période.</Empty> : (
          <>
            <Chart kind="bar" selected={duration.start} onSelect={setPickedDuration} format={v => (v ? formatHours(v) : '0')}
              data={durations.map(b => ({ key: b.start, label: bucketLabel(b.start), value: b.value, extra: extraOf(b.start), aria: `${bucketTitle(b.start)} : ${b.count ? formatHours(b.value) : `aucune ${word}`}${mixed && extraOf(b.start) ? `, dont ${formatHours(extraOf(b.start))} en fin de séance muscu` : ''}` }))} />
            {mixed && legend}
            <Readout average={{ value: formatHours(mean(durations)), source: perBar }} date={bucketTitle(duration.start)} value={duration.count ? formatHours(duration.value) : '—'} tone="blue"
              source={duration.count ? `${outings(duration.count)}${mixed && extraOf(duration.start) ? ` · dont ${formatHours(extraOf(duration.start))} en fin de séance` : ''}` : `Aucune ${word}`} />
          </>
        )}
      </ChartCard>

      <ChartCard title={byDay ? 'Distance par jour' : 'Distance par semaine'}
        subtitle={stats.withDistance.length < stats.list.length ? `Distance renseignée pour ${outings(stats.withDistance.length)} sur ${stats.list.length}` : undefined}>
        {!distance || !stats.withDistance.length ? <Empty>Pas de distance renseignée sur cette période.</Empty> : (
          <>
            <Chart kind="bar" selected={distance.start} onSelect={setPickedDistance} format={v => (v ? km(v) : '0')} shortFormat={v => km(v).replace(' km', '')}
              data={distances.map(b => ({ key: b.start, label: bucketLabel(b.start), value: b.count ? b.value : null, extra: extraKmOf(b.start), aria: `${bucketTitle(b.start)} : ${b.count ? formatCardioDistance(b.value, active ?? 'Course à pied').replace('.', ',') : 'aucune distance'}${mixedKm && extraKmOf(b.start) ? `, dont ${km(extraKmOf(b.start))} en fin de séance muscu` : ''}` }))} />
            {mixedKm && legend}
            <Readout average={{ value: km(mean(distances)), source: perBar }} date={bucketTitle(distance.start)} value={distance.count ? km(distance.value) : '—'} tone="blue"
              source={distance.count ? `${outings(distance.count)}${mixedKm && extraKmOf(distance.start) ? ` · dont ${km(extraKmOf(distance.start))} en fin de séance` : ''}` : 'Aucune distance renseignée'} />
          </>
        )}
      </ChartCard>

      <ChartCard title="Distance et durée par sortie" subtitle={stats.paceType ?? undefined}>
        {!pace ? <Empty>Non comparable : il faut une distance renseignée en course, natation ou vélo.</Empty> : (
          <>
            <div className="-my-2 flex items-center text-[11px] text-muted-foreground">
              <span className="mr-1">Allure moyenne des</span>
              {([3, 5] as const).map(n => (
                <button key={n} type="button" aria-pressed={usualCount === n} aria-label={`${n} sorties précédentes`} onClick={() => setUsualCount(n)}
                  className="flex min-h-11 min-w-11 items-center justify-center font-semibold">
                  <span className={`rounded-full px-3 py-1 ${usualCount === n ? 'bg-accent-blue/15 text-accent-blue' : 'text-muted-foreground'}`}>{n}</span>
                </button>
              ))}
              <span className="ml-1">sorties précédentes</span>
            </div>
            <DistanceDurationChart domain={domain} data={compared} type={stats.paceType} selected={pace.session.id} onSelect={setPickedPace} />
            <Legend items={[
              { label: 'Minutes', tone: 'neutral' }, { label: stats.paceType === 'Natation' ? 'Mètres' : 'Km', tone: 'blue' }, { label: 'Plus vite', tone: 'success' }, { label: 'Moins vite', tone: 'warning' },
              ...(compared.some(p => p.gain === null) ? [{ label: 'Pas encore comparable', tone: 'muted' as const }] : []),
            ]} />
            <div className="border-t border-border pt-3">
              <h3 className="text-sm font-bold text-foreground">Allure par sortie</h3>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{paceUnit(stats.paceType)}</p>
            </div>
            <div className="pr-5">
            <Chart kind="line" axis inverted domain={domain} reference={compared.map(p => p.usual)} ticksOf={paceTicks(stats.paceType)} selected={pace.session.id} onSelect={setPickedPace} format={v => paceShort(v, stats.paceType)}
              data={compared.map(p => ({ star: starred.has(p.session.id), dot: `hsl(var(${gainTone(p.gain)}))`, key: p.session.id, date: p.session.date, label: shortDate(p.session.date), value: p.pace, aria: `${shortDate(p.session.date)} : ${paceFull(p.pace, stats.paceType)}` }))} />
            </div>
            {compared.some(p => p.usual !== null) && <Legend items={[{ label: 'Allure moyenne', tone: 'neutral', dashed: true }]} />}
            <Readout date={shortDate(pace.session.date)} tone="blue" value={<span style={{ color: verdict }}>{paceFull(pace.pace, stats.paceType)}</span>}
              average={{ label: 'Allure moyenne', value: pace.usual === null ? '—' : paceFull(pace.usual, stats.paceType), source: pace.usual === null ? `il faut ${usualCount} sorties avant` : `${usualCount} sorties précédentes` }}
              source={pace.session.id === latest
                ? <><span className="font-semibold text-success">{outing}</span> <span className="whitespace-nowrap font-semibold text-success">★ Record</span></>
                : outing} />
            {pace.gain !== null && <p className="text-xs font-semibold" style={{ color: verdict }}>{gainText(pace, stats.paceType).replace(/^./, c => c.toUpperCase())}</p>}
          </>
        )}
      </ChartCard>
    </div>
  );
};

export default CardioSection;
