import { ReactNode, useState } from 'react';
import type { AppData, SessionLog } from '@/lib/types';
import { trueOneRepMaxDisplayWeight } from '@/lib/tonnage';
import { latestRecord } from '@/lib/exerciseProgress';
import { exerciseLevels, LEVEL_LABELS } from '@/lib/strengthStandards';
import { forceHistory, frWeight, inPeriod, Period, shortDate, todayIso, recordBreaks, ForcePoint } from '@/lib/statsPage';
import { Chart, ChartCard, Empty, PeriodTabs, Picker, Readout, Tile, Tiles } from './StatsUi';

const ForceSection = ({ data, movements, onOpenSession, onOpenExercise, gainTile }: {
  data: AppData; movements: string[]; onOpenSession: (s: SessionLog) => void; onOpenExercise: (name: string, focusLevel?: boolean) => void; gainTile?: ReactNode;
}) => {
  const [movement, setMovement] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | undefined>();
  const [detail, setDetail] = useState(false);
  // Fermeture animée : l'encadré reste affiché le temps de l'animation de sortie.
  const [closing, setClosing] = useState(false);
  const toggleDetail = () => {
    if (detail) { setDetail(false); setClosing(true); setTimeout(() => setClosing(false), 200); }
    else { setClosing(false); setDetail(true); }
  };
  const [span, setSpan] = useState<Period>('all');

  const histories = movements.map(name => ({ name, points: forceHistory(data, name), level: exerciseLevels(data, data.sessions, name)[0] }));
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
  // Une étoile à chaque fois que le record a été battu ; la dernière est le record actuel.
  const estimates = history.filter(p => p.kind !== 'tested');
  const records = recordBreaks(estimates, p => p.value);
  // Record égalé depuis : c'est la dernière fois qui porte « Record ».
  const latest = records.length ? latestRecord(estimates, p => p.value)?.latest.key : undefined;
  const starred = new Set([...records.map(p => p.key), latest]);

  return (
    <div className="space-y-3">
      <div>
        <h2 className="sr-only">Force</h2>
        <Tiles columns={3}>
          <Tile label="Exos en force" value={<span className="text-primary">{movements.length}</span>} hint="voir détail" expanded={detail} onClick={toggleDetail} />
          {gainTile}
          <Tile label="Meilleur e1RM" value={best ? <span>{frWeight(best.value, best.name)}</span> : '—'} hint={best ? best.name : 'pas encore de données'} />
        </Tiles>
      </div>

      {(detail || closing) && (
        <ul className={`glass-card divide-y divide-border/40 px-3 border-[hsl(var(--accent-blue)/0.45)] bg-[hsl(var(--accent-blue)/0.18)] motion-reduce:animate-none ${detail ? 'animate-panel-in' : 'animate-panel-out'}`}>
          {histories.length === 0 && <li className="py-3 text-xs text-muted-foreground">Aucun exercice suivi en Force pour le moment.</li>}
          {histories.map(h => (
            <li key={h.name}>
              <button type="button" onClick={() => onOpenExercise(h.name, true)} className="flex min-h-11 w-full items-center justify-between gap-3 py-1 text-left">
                <span className="text-sm text-foreground">{h.name}</span>
                <span className="text-xs font-semibold text-accent-blue">{h.level?.reached ? `${LEVEL_LABELS[h.level.reached.level].name}${h.level.source === 'estimated' ? ' (estimé)' : ''}` : 'niveau non disponible'} ›</span>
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
          <div className="-my-2">
            <PeriodTabs label="Période du graphique" value={span} options={['month', 'quarter', 'all']}
              onChange={p => { setSpan(p); setPicked(undefined); }} />
          </div>
        )}
        {points.length === 0 || !current || !selected ? (
          <Empty>{history.length ? 'Rien sur cette période. Essaie « Tout ».' : movements.length ? 'Pas encore de données pour cet exercice.' : 'Choisis tes exercices suivis en Force dans Réglages.'}</Empty>
        ) : (
          <>
            <Chart kind="line" axis selected={selected.key} onSelect={setPicked} format={v => `${Math.round(v)}`}
              data={points.map(p => ({
                key: p.key, date: p.date, label: shortDate(p.date), value: p.value,
                tone: 'blue',
                square: p.kind === 'tested',
                star: starred.has(p.key),
                aria: `${shortDate(p.date)} : ${frWeight(p.value, current.name)}, ${p.kind === 'tested' ? 'vrai 1RM testé' : '1RM estimé'}${starred.has(p.key) ? ', record' : ''}`,
              }))} />
            {history.length === 1 && <p className="text-[11px] text-muted-foreground">Premier repère enregistré : la courbe commence au deuxième.</p>}
            <Readout
              date={shortDate(selected.date)}
              value={frWeight(selected.value, current.name)}
              tone={selected.kind === 'tested' ? 'neutral' : 'blue'}
              source={selected.kind === 'tested'
                ? 'Vrai 1RM testé'
                : selected.key === latest
                  ? <>Estimation d'après <span className="font-semibold text-success">{selected.reps} × {frWeight(selected.weight!, current.name)}</span> <span className="whitespace-nowrap font-semibold text-success">★ Record</span></>
                  : `Estimation d'après ${selected.reps} × ${frWeight(selected.weight!, current.name)}`}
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
