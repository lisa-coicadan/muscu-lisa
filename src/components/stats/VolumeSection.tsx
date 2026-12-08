import { ReactNode, useState } from 'react';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import type { AppData, SessionLog } from '@/lib/types';
import { formatLoad } from '@/lib/formatLoad';
import { addDays, coverage, inPeriod, Period, PERIOD_LABELS, plannedRows, setsByWeek, shortDate, totalTonnage, volumeSegments } from '@/lib/statsPage';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { Chart, ChartCard, ChartsLater, Empty, Legend, PairChart, Picker, Readout, SectionHead, Tile, Tiles } from './StatsUi';

const tons = (kg: number) => (kg >= 1000 ? `${(kg / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} t` : `${Math.round(kg)} kg`);

const NO_PLAN = 'Pas encore de données comparables sur cette période.';

const VolumeSection = ({ data, today, period, onPeriod, onOpenSession, recordsTile }: {
  data: AppData; today: string; period: Period; onPeriod: (p: Period) => void; onOpenSession: (s: SessionLog) => void; recordsTile?: ReactNode;
}) => {
  const [key, setKey] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | undefined>();
  const [detail, setDetail] = useState(false);
  const [opened, setOpened] = useState<string[]>([]);
  const segments = volumeSegments(data);
  const segment = segments.find(s => s.key === key) ?? segments[0];
  const comparison = totalTonnage(segments, period, today);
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
    : comparison.deltaPct === null ? 'rien à comparer'
    : `${comparison.deltaPct >= 0 ? '+' : ''}${Math.round(comparison.deltaPct)}\u00a0%`;
  // Part des répétitions prévues réellement faites, et écart avec la période d'avant.
  const share = (p: { repsDone: number; repsPlanned: number }) => (p.repsPlanned ? Math.round((p.repsDone / p.repsPlanned) * 100) : null);
  const reps = share(planned);
  const repsBefore = period === 'all' ? null : share(plannedRows(data.sessions, period, addDays(today, -days), data.workoutTypes));
  const repsDelta = reps === null || repsBefore === null ? null : reps - repsBefore;
  const repsTrend = period === 'all' ? 'depuis le début'
    : repsDelta === null ? 'rien à comparer'
    : `${repsDelta >= 0 ? '+' : ''}${repsDelta} pts`;
  const all = segment?.points ?? [];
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

  // Détail du tonnage : les séances de la période, puis celles de la période d'avant.
  const inDetail = (end: string) => segments.flatMap(s => s.points.map(p => ({ ...p, name: s.typeName })))
    .filter(p => inPeriod(p.date, period, end)).sort((a, b) => b.date.localeCompare(a.date));
  const groups = period === 'all' ? [] : [
    { title: { week: 'Sur les 7 derniers jours', month: 'Sur les 30 derniers jours', quarter: 'Sur les 3 derniers mois' }[period], rows: inDetail(today) },
    { title: { week: "La semaine d'avant", month: "Le mois d'avant", quarter: "Les 3 mois d'avant" }[period], rows: inDetail(addDays(today, -days)) },
  ];
  const isOpen = (title: string) => period === 'week' || opened.includes(title);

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
          <Tile label="Tonnage total" value={comparison ? <span>{tons(comparison.total)}</span> : '—'}
            hint={comparison && period !== 'all' ? `${trend}\u00a0›` : trend}
            onClick={comparison && period !== 'all' ? () => setDetail(true) : undefined}
            tone={comparison?.deltaPct == null || Math.round(comparison.deltaPct) === 0 ? undefined : comparison.deltaPct > 0 ? 'success' : 'danger'} />
          <Tile label="Répétitions faites / prévues"
            value={reps === null ? '—' : <span className="text-primary">{reps} %</span>}
            hint={reps === null ? 'pas encore de données comparables' : repsTrend}
            tone={!repsDelta ? undefined : repsDelta > 0 ? 'success' : 'danger'} />
        </Tiles>
      </div>

      <Dialog open={detail && period !== 'all'} onOpenChange={open => { setDetail(open); setOpened([]); }}>
        <DialogContent
          onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
          className="outline-none max-h-[80vh] w-[calc(100%-2rem)] max-w-sm gap-2 overflow-y-auto rounded-2xl bg-card p-4 [&>button]:right-1 [&>button]:top-1 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center">
          <DialogTitle className="pr-10 text-sm font-bold leading-snug text-foreground">Tonnage total</DialogTitle>
          <DialogDescription className="text-[11px]">{trend}</DialogDescription>
          {groups.map(g => (
            <section key={g.title} aria-label={g.title}>
              <h4 className="flex justify-between gap-3 border-b border-border pb-1 pt-2 text-xs font-bold text-foreground">
                <span>{g.title}</span><span className="tabular-nums">{formatLoad(g.rows.reduce((a, p) => a + p.tonnage, 0))} kg</span>
              </h4>
              {!g.rows.length && <p className="py-2 text-xs text-muted-foreground">Aucune séance.</p>}
              {period !== 'week' && g.rows.length > 0 && (
                <button type="button" aria-expanded={isOpen(g.title)}
                  onClick={() => setOpened(o => (o.includes(g.title) ? o.filter(t => t !== g.title) : [...o, g.title]))}
                  className="flex min-h-11 w-full items-center text-xs font-semibold text-accent-blue active:brightness-150">
                  {isOpen(g.title) ? 'Masquer le détail ▴' : 'Voir le détail ▾'}
                </button>
              )}
              <ul className="divide-y divide-border/40" hidden={!isOpen(g.title)}>
                {g.rows.map(p => (
                  <li key={p.sessionId}>
                    <button type="button" onClick={() => { setDetail(false); openById(p.sessionId); }}
                      className="flex min-h-11 w-full items-center gap-3 py-1.5 text-left active:brightness-125">
                      <span className="min-w-0 flex-1 text-sm text-foreground">{p.name}</span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{formatLoad(p.tonnage)} kg</span>
                      <span aria-hidden className="shrink-0 text-accent-blue">›</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </DialogContent>
      </Dialog>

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
