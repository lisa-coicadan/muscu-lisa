import { useState } from 'react';
import type { AppData, CardioActivityType } from '@/lib/types';
import { formatPace } from '@/lib/cardio';
import { addDays, cardioStats, formatHours, recordBreaks, Period, shortDate } from '@/lib/statsPage';
import { CardioEntry, finisherEntries } from '@/lib/sessionCardio';
import { USUAL_COUNT, withUsualPace } from '@/lib/cardioUsual';
import DistanceDurationChart from './DistanceDurationChart';
import { gainText, gainTone, shortDistance } from './cardioGain';
import { Chart, ChartCard, Empty, Legend, Picker, Readout, roundTicks, SectionHead, Tile, Tiles } from './StatsUi';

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
  const [pickedPace, setPickedPace] = useState<string | undefined>();
  // Sorties, et cardio fait en fin de séance de muscu : mêmes totaux, mais jamais la même allure.
  const alone: CardioEntry[] = data.cardioSessions ?? [];
  const finishers = finisherEntries(data.sessions);
  const types = Array.from(new Set(alone.map(s => s.activityType)));
  const active = filter !== 'all' && filter !== 'finisher' && types.includes(filter) ? filter : null;
  const onlyFinishers = filter === 'finisher' && finishers.length > 0;
  const all = active ? alone : onlyFinishers ? finishers : [...alone, ...finishers];
  const stats = cardioStats(all, active, period, today);
  const kpi = stats;
  // Une étoile à chaque meilleure allure battue, sur tout l'historique de l'activité (plus bas = mieux).
  // Une sortie sans date (ancien défaut) ne peut pas être placée dans le temps.
  const history = cardioStats(all, stats.paceType, 'all', today).paced.filter(p => p.session.date);
  const records = recordBreaks(history, p => p.pace, true);
  const starred = new Set(records.map(p => p.session.id));
  const latest = records[records.length - 1]?.session.id;
  // Les deux graphiques par sortie montrent les mêmes, et partagent la sortie choisie.
  // La moyenne se calcule sur tout l'historique : la première sortie affichée a aussi un « avant ».
  const shown = new Set(stats.paced.map(p => p.session.id));
  const compared = withUsualPace(history, stats.paceType).filter(p => shown.has(p.session.id));
  const pace = compared.find(p => p.session.id === pickedPace) ?? compared[compared.length - 1];
  const verdict = pace && `hsl(var(${pace.gain === null ? '--accent-blue' : gainTone(pace.gain)}))`;
  // La droite des deux graphiques est aujourd'hui : du temps sans sortie se voit comme un espace.
  const first = compared[0]?.session.date ?? today;
  const last = compared[compared.length - 1]?.session.date ?? today;
  const end = last > today ? last : today;
  const domain: [string, string] = [first < end ? first : addDays(end, -7), end];
  const outing = pace ? `${shortDistance(pace.session.distanceKm!, pace.session.activityType)} en ${formatHours(pace.session.durationMinutes)}` : '';
  // Dès qu'une fin de séance entre dans le compte, « sortie » ne serait plus juste.
  const word = stats.list.some(s => s.finisher) ? 'activité' : 'sortie';
  const outings = (n: number) => `${n} ${word}${n > 1 ? 's' : ''}`;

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

      <ChartCard title="Distance et durée par sortie" subtitle={stats.paceType ?? undefined}>
        {!pace ? <Empty>Non comparable : il faut une distance renseignée en course, natation ou vélo.</Empty> : (
          <>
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
            {compared.some(p => p.usual !== null) && <Legend items={[{ label: `Allure moyenne des ${USUAL_COUNT} sorties précédentes`, tone: 'neutral', dashed: true }]} />}
            <Readout date={shortDate(pace.session.date)} tone="blue" value={<span style={{ color: verdict }}>{paceFull(pace.pace, stats.paceType)}</span>}
              average={{ label: 'Allure moyenne', value: pace.usual === null ? '—' : paceFull(pace.usual, stats.paceType), source: pace.usual === null ? `il faut ${USUAL_COUNT} sorties avant` : `${USUAL_COUNT} sorties précédentes` }}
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
