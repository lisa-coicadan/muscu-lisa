import { ReactNode, useState } from 'react';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import type { AppData, SessionLog } from '@/lib/types';
import { formatLoad } from '@/lib/formatLoad';
import { addDays, coverage, equipmentChanges, inPeriod, Period, PERIOD_LABELS, plannedRows, setsByWeek, shortDate, tonnageComparison, volumeSegments } from '@/lib/statsPage';
import { Chart, ChartCard, ChartsLater, Empty, Legend, PairChart, Picker, Readout, SectionHead, Tile, Tiles } from './StatsUi';

const tons = (kg: number) => (kg >= 1000 ? `${(kg / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} t` : `${Math.round(kg)} kg`);

const NO_PLAN = 'Pas encore de données comparables sur cette période.';

const VolumeSection = ({ data, today, period, onPeriod, onOpenSession, recordsTile }: {
  data: AppData; today: string; period: Period; onPeriod: (p: Period) => void; onOpenSession: (s: SessionLog) => void; recordsTile?: ReactNode;
}) => {
  const [key, setKey] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | undefined>();
  const segments = volumeSegments(data);
  const segment = segments.find(s => s.key === key) ?? segments[0];
  const comparison = tonnageComparison(segment, period, today);
  const points = (segment?.points ?? []).filter(p => inPeriod(p.date, period, today));
  const selected = points.find(p => p.sessionId === picked) ?? points[points.length - 1];
  // Prévu / réalisé se compare à soi-même : toutes les séances, quel que soit leur type.
  const planned = plannedRows(data.sessions, period, today, data.workoutTypes);
  const has = planned.rows.length > 0;
  const openById = (id: string) => {
    const s = data.sessions.find(x => x.id === id);
    if (s) onOpenSession(s);
  };
  const segmentLabel = (s: { typeName: string; programName?: string }) => (s.programName ? `${s.typeName} · ${s.programName}` : s.typeName);

  const span = PERIOD_LABELS[period];
  const days = period === 'week' ? 7 : period === 'quarter' ? 90 : 30;
  const trend = !comparison ? 'aucune séance sur la période'
    : period === 'all' ? 'depuis le début'
    : comparison.deltaPct === null ? `rien à comparer ${span} avant`
    : `${comparison.deltaPct >= 0 ? '+' : ''}${Math.round(comparison.deltaPct)}\u00a0% vs ${span} d'avant`;
  // Part des répétitions prévues réellement faites, et écart avec la période d'avant.
  const share = (p: { repsDone: number; repsPlanned: number }) => (p.repsPlanned ? Math.round((p.repsDone / p.repsPlanned) * 100) : null);
  const reps = share(planned);
  const repsBefore = period === 'all' ? null : share(plannedRows(data.sessions, period, addDays(today, -days), data.workoutTypes));
  const repsDelta = reps === null || repsBefore === null ? null : reps - repsBefore;
  const repsTrend = period === 'all' ? 'depuis le début'
    : repsDelta === null ? 'rien à comparer avant'
    : `${repsDelta >= 0 ? '+' : ''}${repsDelta} pts vs ${span} d'avant`;
  // Séance comparée juste avant la barre touchée, pour signaler un matériel différent.
  const sessionOf = (id?: string) => data.sessions.find(x => x.id === id);
  const all = segment?.points ?? [];
  const here = sessionOf(selected?.sessionId);
  const before = sessionOf(all[all.findIndex(p => p.sessionId === selected?.sessionId) - 1]?.sessionId);
  const changes = here && before ? equipmentChanges(here, before) : [];
  // Évolution de la barre touchée depuis la séance ordinaire d'avant : mêmes flèches que le
  // récap de séance.
  const ordinary = all.filter(p => !p.isDeload && !p.isTest && p.tonnage > 0);
  const at = ordinary.findIndex(p => p.sessionId === selected?.sessionId);
  const pct = at > 0 ? Math.round(((ordinary[at].tonnage - ordinary[at - 1].tonnage) / ordinary[at - 1].tonnage) * 100) : null;
  const Arrow = pct === null || pct === 0 ? Minus : pct > 0 ? TrendingUp : TrendingDown;
  const evolution = pct === null ? undefined : (
    <p role="img" aria-label={pct === 0 ? 'Stable' : `${pct > 0 ? 'Hausse' : 'Baisse'} de ${Math.abs(pct)} %`}
      className={`flex items-center gap-1 text-xs font-semibold ${pct > 0 ? 'text-success' : pct < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
      <Arrow size={12} aria-hidden />{Math.abs(pct)} %
    </p>
  );

  const picker = segment && (
    <Picker label="Séance comparée" value={segment.key}
      onChange={k => { setKey(k); setPicked(undefined); }}
      options={segments.map(s => ({ value: s.key, label: segmentLabel(s) }))} />
  );

  return (
    <div className="space-y-3">
      <div>
        <SectionHead title="Volume" period={period} onPeriod={onPeriod} />
        {period === 'week' && segment && <div className="my-2">{picker}</div>}
        <Tiles columns={3}>
          {recordsTile}
          <Tile label="Tonnage comparable" value={comparison ? <span>{tons(comparison.total)}</span> : '—'} hint={segment ? `${segment.typeName} · ${trend}` : trend}
            tone={comparison?.deltaPct == null || Math.round(comparison.deltaPct) === 0 ? undefined : comparison.deltaPct > 0 ? 'success' : 'danger'} />
          <Tile label="Répétitions faites / prévues"
            value={reps === null ? '—' : <span className="text-primary">{reps} %</span>}
            hint={reps === null ? 'pas encore de données comparables' : <>{planned.repsDone} sur {planned.repsPlanned}<span className="block">{repsTrend}</span></>}
            tone={!repsDelta ? undefined : repsDelta > 0 ? 'success' : 'danger'} />
        </Tiles>
      </div>

      {period === 'week' ? <ChartsLater /> : (
      <>

      <ChartCard title="Tonnage par séance comparable">
        {picker}
        {!selected || !segment ? (
          <Empty>{segment ? 'Pas encore de données sur cette période. Essaie « Tout ».' : 'Pas encore de données.'}</Empty>
        ) : (
          <>
            <Chart kind="bar" selected={selected.sessionId} onSelect={setPicked} format={v => (v ? tons(v) : '0')}
              data={points.map(p => ({
                key: p.sessionId, label: shortDate(p.date), value: p.tonnage,
                tone: p.isDeload || p.isTest ? 'muted' : 'blue',
                aria: `${shortDate(p.date)} : ${formatLoad(p.tonnage)} kg${p.isDeload ? ', deload' : p.isTest ? ', test de max' : ''}`,
              }))} />
            {points.some(p => p.isDeload || p.isTest) && (
              <Legend items={[{ label: 'Deload ou test de max, non comparé', tone: 'muted' }]} />
            )}
            <Readout date={shortDate(selected.date)} value={`${formatLoad(selected.tonnage)} kg`} tone="neutral" note={evolution}
              source={`Séance ${segmentLabel(segment)}`}
              onOpen={() => {
                const s = data.sessions.find(x => x.id === selected.sessionId);
                if (s) onOpenSession(s);
              }} />
            {changes.length > 0 && (
              <p className="text-[11px] text-warning">Matériel différent : {changes.join(' · ')}</p>
            )}
          </>
        )}
      </ChartCard>

      <ChartCard title="Séries prévues / réalisées" subtitle={has && planned.rows.length < planned.total ? coverage(planned.rows.length, planned.total) : undefined}>
        {!has ? <Empty>{NO_PLAN}</Empty> : (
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
      </>
      )}
    </div>
  );
};

export default VolumeSection;
