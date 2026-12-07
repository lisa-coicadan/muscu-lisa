import { ReactNode, useState } from 'react';
import type { AppData, SessionLog } from '@/lib/types';
import { formatWeightDisplay } from '@/lib/exerciseNormalize';
import { trueOneRepMaxDisplayWeight } from '@/lib/tonnage';
import { LEVEL_LABELS } from '@/lib/strengthStandards';
import { forceHistory, inPeriod, movementLevel, Period, shortDate, todayIso, trendTones, ForcePoint } from '@/lib/statsPage';
import { Chart, ChartCard, Empty, Picker, Readout, Tile, Tiles } from './StatsUi';

const ForceSection = ({ data, movements, onOpenSession, onOpenExercise, gainTile }: {
  data: AppData; movements: string[]; onOpenSession: (s: SessionLog) => void; onOpenExercise: (name: string) => void; gainTile?: ReactNode;
}) => {
  const [movement, setMovement] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | undefined>();
  const [detail, setDetail] = useState(false);
  const [span, setSpan] = useState<Period>('all');

  const histories = movements.map(name => ({ name, points: forceHistory(data, name), level: movementLevel(data, name) }));
  const best = histories
    .flatMap(h => h.points.map(p => ({ ...p, name: h.name })))
    .sort((a, b) => b.value - a.value)[0];
  const current = histories.find(h => h.name === movement) ?? histories.find(h => h.points.length) ?? histories[0];

  const tested: ForcePoint[] = current
    ? (data.trueOneRepMaxes ?? [])
        .filter(t => t.exerciseName === current.name)
        .map(t => ({ date: t.date, value: trueOneRepMaxDisplayWeight(t, data.bodyWeightLogs), kind: 'tested' as const }))
    : [];
  const history = [...(current?.points ?? []), ...tested]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((p, i) => ({ ...p, key: `${p.kind}-${p.date}-${i}` }));
  const points = history.filter(p => inPeriod(p.date, span, todayIso()));
  const selected = points.find(p => p.key === picked) ?? points[points.length - 1];
  // Le vrai 1RM testé (losange) n'entre pas dans la comparaison des estimations.
  const tones = trendTones(history.map(p => (p.kind === 'tested' ? null : p.value)));
  const toneOf = (p: { kind: string; key: string }) =>
    p.kind === 'tested' ? 'success' : tones[history.findIndex(x => x.key === p.key)];

  return (
    <div className="space-y-3">
      <div>
        <h2 className="sr-only">Force</h2>
        <Tiles columns={3}>
          <Tile label="Exos en force" value={<span className="text-primary">{movements.length}</span>} hint="voir détail" expanded={detail} onClick={() => setDetail(v => !v)} />
          {gainTile}
          <Tile label="Meilleur e1RM" value={best ? <span className="text-success">{formatWeightDisplay(best.value, best.name)}</span> : '—'} hint={best ? best.name : 'pas encore de données'} />
        </Tiles>
      </div>

      {detail && (
        <ul className="glass-card divide-y divide-border/40 px-3">
          {histories.length === 0 && <li className="py-3 text-xs text-muted-foreground">Aucun exercice suivi en Force pour le moment.</li>}
          {histories.map(h => (
            <li key={h.name}>
              <button type="button" onClick={() => onOpenExercise(h.name)} className="flex min-h-11 w-full items-center justify-between gap-3 py-1 text-left">
                <span className="text-sm text-foreground">{h.name}</span>
                <span className="text-xs text-accent-blue">{h.level ? LEVEL_LABELS[h.level].name : 'niveau non disponible'} ›</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <ChartCard title="Progression 1RM estimé" subtitle="Séries à la barre ou au poids du corps">
        {current ? (
          <Picker label="Exercice affiché" value={current.name}
            onChange={name => { setMovement(name); setPicked(undefined); }}
            options={movements.map(m => ({ value: m, label: m }))} />
        ) : null}
        {history.length > 0 && (
          <div role="group" aria-label="Période du graphique" className="-my-2 flex justify-end">
            {([['month', '1 mois'], ['quarter', '3 mois'], ['all', 'Tout']] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={span === value} onClick={() => { setSpan(value); setPicked(undefined); }}
                className="flex min-h-11 min-w-11 items-center justify-center px-1 text-[11px] font-semibold">
                <span className={`rounded-full px-2 py-0.5 transition-colors duration-200 ${span === value ? 'bg-accent-blue/15 text-accent-blue' : 'text-muted-foreground'}`}>{label}</span>
              </button>
            ))}
          </div>
        )}
        {points.length === 0 || !current || !selected ? (
          <Empty>{history.length ? 'Rien sur cette période. Essaie « Tout ».' : movements.length ? 'Pas encore de données pour cet exercice.' : 'Choisis tes exercices suivis en Force dans Réglages.'}</Empty>
        ) : (
          <>
            <Chart kind="line" fit selected={selected.key} onSelect={setPicked} format={v => `${Math.round(v)}`}
              data={points.map(p => ({
                key: p.key, label: shortDate(p.date), value: p.value,
                tone: toneOf(p),
                square: p.kind === 'tested',
                aria: `${shortDate(p.date)} : ${formatWeightDisplay(p.value, current.name)}, ${p.kind === 'tested' ? 'vrai 1RM testé' : '1RM estimé'}`,
              }))} />
            {tested.length > 0 && <p className="text-[11px] text-success">◆ Vrai 1RM testé</p>}
            {history.length === 1 && <p className="text-[11px] text-muted-foreground">Premier repère enregistré : la courbe commence au deuxième.</p>}
            <Readout
              date={shortDate(selected.date)}
              value={formatWeightDisplay(selected.value, current.name)}
              tone={toneOf(selected)}
              source={selected.kind === 'tested'
                ? 'Vrai 1RM testé'
                : `Estimation d'après ${selected.reps} × ${formatWeightDisplay(selected.weight!, current.name)}`}
              onOpen={selected.sessionId ? () => {
                const s = data.sessions.find(x => x.id === selected.sessionId);
                if (s) onOpenSession(s);
              } : undefined}
            />
          </>
        )}
      </ChartCard>
    </div>
  );
};

export default ForceSection;
