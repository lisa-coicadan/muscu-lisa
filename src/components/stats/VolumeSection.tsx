import { useState } from 'react';
import type { AppData, SessionLog } from '@/lib/types';
import { formatLoad } from '@/lib/formatLoad';
import { coverage, inPeriod, Period, plannedRows, shortDate, tonnageComparison, trendTones, volumeSegments } from '@/lib/statsPage';
import { Chart, ChartCard, ChartsLater, Empty, Legend, PairChart, Picker, Ratio, Readout, SectionHead, Tile, Tiles } from './StatsUi';

const tons = (kg: number) => (kg >= 1000 ? `${(kg / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} t` : `${Math.round(kg)} kg`);

const NO_PLAN = 'Pas encore de données comparables : seules les séances démarrées à partir de maintenant gardent ce qui était prévu.';

const VolumeSection = ({ data, today, period, onPeriod, onOpenSession }: {
  data: AppData; today: string; period: Period; onPeriod: (p: Period) => void; onOpenSession: (s: SessionLog) => void;
}) => {
  const [key, setKey] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | undefined>();
  const segments = volumeSegments(data);
  const segment = segments.find(s => s.key === key) ?? segments[0];
  const comparison = tonnageComparison(segment, period, today);
  const points = (segment?.points ?? []).filter(p => inPeriod(p.date, period, today));
  const selected = points.find(p => p.sessionId === picked) ?? points[points.length - 1];
  // Prévu / réalisé se compare à soi-même : toutes les séances, quel que soit leur type.
  const planned = plannedRows(data.sessions, period, today);
  const has = planned.rows.length > 0;
  const gaps = [
    planned.replaced ? `${planned.replaced} remplacé${planned.replaced > 1 ? 's' : ''}` : '',
    planned.skipped ? `${planned.skipped} sauté${planned.skipped > 1 ? 's' : ''}` : '',
  ].filter(Boolean).join(' · ');
  const openById = (id: string) => {
    const s = data.sessions.find(x => x.id === id);
    if (s) onOpenSession(s);
  };
  const tones = trendTones(points.map(p => (p.isDeload || p.isTest ? null : p.tonnage)));
  const toneOf = (id: string) => {
    const i = points.findIndex(p => p.sessionId === id);
    return points[i].isDeload ? 'warning' : tones[i];
  };
  const segmentLabel = (s: { typeName: string; programName?: string }) => (s.programName ? `${s.typeName} · ${s.programName}` : s.typeName);

  const trend = !comparison ? 'aucune séance sur la période'
    : comparison.deltaPct === null ? 'premier repère enregistré'
    : `${comparison.deltaPct >= 0 ? '+' : ''}${Math.round(comparison.deltaPct)} % vs ${period === 'all' ? 'séance d\'avant' : comparison.compared > 1 ? `${comparison.compared} d'avant` : 'séance d\'avant'}`;

  const picker = segment && (
    <Picker label="Séance comparée" value={segment.key}
      onChange={k => { setKey(k); setPicked(undefined); }}
      options={segments.map(s => ({ value: s.key, label: segmentLabel(s) }))} />
  );

  return (
    <div className="space-y-3">
      <div>
        <SectionHead title="Volume" caption="Repères de volume" period={period} onPeriod={onPeriod} />
        {period === 'week' && segment && <div className="my-2">{picker}</div>}
        <Tiles columns={2}>
          <Tile label="Tonnage comparable" value={comparison ? <span className="text-success">{tons(comparison.total)}</span> : '—'} hint={segment ? `${segment.typeName} · ${trend}` : trend}
            tone={comparison?.deltaPct == null || Math.round(comparison.deltaPct) === 0 ? undefined : comparison.deltaPct > 0 ? 'success' : 'danger'} />
          <Tile label="Séries faites / prévues" value={has ? <Ratio className="text-primary" done={planned.setsDone} goal={planned.setsPlanned} /> : '—'}
            progress={has ? { done: planned.setsDone, goal: planned.setsPlanned } : undefined}
            hint={has ? coverage(planned.rows.length, planned.total) : 'pas encore de données comparables'}
            tone={!has ? undefined : planned.setsDone >= planned.setsPlanned ? 'success' : 'warning'} />
          <Tile label="Exercices faits / prévus" value={has ? <Ratio className="text-primary" done={planned.exercisesDone} goal={planned.exercisesPlanned} /> : '—'}
            progress={has ? { done: planned.exercisesDone, goal: planned.exercisesPlanned } : undefined}
            hint={has ? gaps || 'tous faits' : 'pas encore de données comparables'}
            tone={!has ? undefined : planned.skipped ? 'warning' : planned.replaced ? undefined : 'success'} />
          <Tile label="Répétitions faites / prévues"
            value={planned.repsPlanned ? <span className="text-primary">{Math.round((planned.repsDone / planned.repsPlanned) * 100)} %</span> : '—'}
            progress={planned.repsPlanned ? { done: planned.repsDone, goal: planned.repsPlanned } : undefined}
            hint={planned.repsPlanned ? `${planned.repsDone} sur ${planned.repsPlanned}` : 'pas encore de données comparables'} />
        </Tiles>
      </div>

      {period === 'week' ? <ChartsLater /> : (
      <>

      <ChartCard title="Tonnage par séance comparable" subtitle="Même type de séance, même programme">
        {picker}
        {!selected || !segment ? (
          <Empty>{segment ? 'Pas encore de données sur cette période. Essaie « Tout ».' : 'Pas encore de données.'}</Empty>
        ) : (
          <>
            <Chart kind="bar" selected={selected.sessionId} onSelect={setPicked} format={v => (v ? tons(v) : '0')}
              data={points.map(p => ({
                key: p.sessionId, label: shortDate(p.date), value: p.tonnage,
                tone: toneOf(p.sessionId),
                aria: `${shortDate(p.date)} : ${formatLoad(p.tonnage)} kg${p.isDeload ? ', deload' : p.isTest ? ', test de max' : ''}`,
              }))} />
            {points.length > 1 && (
              <Legend items={[
                { label: 'En progrès', tone: 'success' }, { label: 'En baisse', tone: 'danger' },
                ...(points.some(p => p.isDeload) ? [{ label: 'Deload, non comparé', tone: 'warning' as const }] : []),
                ...(points.some(p => p.isTest) ? [{ label: 'Test de max, non comparé', tone: 'blue' as const }] : []),
              ]} />
            )}
            <Readout date={shortDate(selected.date)} value={`${formatLoad(selected.tonnage)} kg`} tone={toneOf(selected.sessionId)}
              source={`Séance ${segmentLabel(segment)}`}
              onOpen={() => {
                const s = data.sessions.find(x => x.id === selected.sessionId);
                if (s) onOpenSession(s);
              }} />
          </>
        )}
      </ChartCard>

      <ChartCard title="Séries prévues / réalisées" subtitle={has ? coverage(planned.rows.length, planned.total) : undefined}>
        {!has ? <Empty>{NO_PLAN}</Empty> : (
          <PairChart onSelect={openById}
            data={planned.rows.map(({ session, comparison }) => ({
              key: session.id, label: shortDate(session.date), planned: comparison.setsPlanned, done: comparison.setsDone,
              aria: `Séance du ${shortDate(session.date)} : ${comparison.setsDone} séries faites sur ${comparison.setsPlanned} prévues`,
            }))} />
        )}
      </ChartCard>
      </>
      )}
    </div>
  );
};

export default VolumeSection;
