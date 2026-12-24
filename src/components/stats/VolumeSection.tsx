import { ReactNode, useState } from 'react';
import type { AppData, SessionLog } from '@/lib/types';
import { formatLoad } from '@/lib/formatLoad';
import { addDays, inPeriod, Period, totalTonnage, volumeSegments } from '@/lib/statsPage';
import { isSimpleMode } from '@/lib/experienceMode';
import MuscleSection, { MostWorkedTile } from './MuscleSection';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import SessionLines from './SessionLines';
import { SectionHead, Tile, Tiles } from './StatsUi';

const tons = (kg: number) => (kg >= 1000 ? `${(kg / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} t` : `${Math.round(kg)} kg`);

const VolumeSection = ({ data, today, period, onPeriod, onOpenSession, recordsTile, onUpdateData }: {
  data: AppData; today: string; period: Period; onPeriod: (p: Period) => void; onOpenSession: (s: SessionLog) => void; recordsTile?: ReactNode; onUpdateData: (partial: Partial<AppData>) => void;
}) => {
  const [detail, setDetail] = useState(false);
  const [opened, setOpened] = useState<string[]>([]);
  const simple = isSimpleMode(data);
  const segments = volumeSegments(data);
  const comparison = totalTonnage(segments, period, today);
  const openById = (id: string) => {
    const s = data.sessions.find(x => x.id === id);
    if (s) onOpenSession(s);
  };

  const days = period === 'week' ? 7 : period === 'quarter' ? 90 : 30;
  const trend = !comparison ? 'aucune séance sur la période'
    : period === 'all' ? 'depuis le début'
    : comparison.deltaPct === null ? 'rien à comparer'
    : `${comparison.deltaPct >= 0 ? '+' : ''}${Math.round(comparison.deltaPct)}\u00a0%`;

  // Détail du tonnage : les séances de la période, puis celles de la période d'avant.
  const inDetail = (end: string) => segments.flatMap(s => s.points.map(p => ({ ...p, name: s.typeName })))
    .filter(p => inPeriod(p.date, period, end)).sort((a, b) => b.date.localeCompare(a.date));
  const groups = period === 'all' ? [] : [
    { title: { week: 'Sur les 7 derniers jours', month: 'Sur les 30 derniers jours', quarter: 'Sur les 3 derniers mois' }[period], rows: inDetail(today) },
    { title: { week: "La semaine d'avant", month: "Le mois d'avant", quarter: "Les 3 mois d'avant" }[period], rows: inDetail(addDays(today, -days)) },
  ];
  const isOpen = (title: string) => period === 'week' || opened.includes(title);

  return (
    <div className="space-y-3">
      <div>
        <SectionHead title="Volume" period={period} onPeriod={onPeriod} />
        <Tiles columns={3}>
          {recordsTile}
          <Tile label="Tonnage total" value={comparison ? <span>{tons(comparison.total)}</span> : '—'}
            hint={comparison && period !== 'all' ? `${trend}\u00a0›` : trend}
            onClick={comparison && period !== 'all' ? () => setDetail(true) : undefined}
            tone={comparison?.deltaPct == null || Math.round(comparison.deltaPct) === 0 ? undefined : comparison.deltaPct > 0 ? 'success' : 'danger'} />
          <MostWorkedTile period={period} data={data} today={today} simple={simple} onUpdateData={onUpdateData} />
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

      {!simple && <MuscleSection period={period} data={data} today={today} onUpdateData={onUpdateData} />}

      {period !== 'week' && <SessionLines data={data} today={today} period={period} onOpen={openById} />}
    </div>
  );
};

export default VolumeSection;
