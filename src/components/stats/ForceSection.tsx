import { useState } from 'react';
import type { AppData, SessionLog } from '@/lib/types';
import { formatWeightDisplay } from '@/lib/exerciseNormalize';
import { trueOneRepMaxDisplayWeight } from '@/lib/tonnage';
import { LEVEL_LABELS } from '@/lib/strengthStandards';
import { averageLevel, forceHistory, movementLevel, shortDate, trendTones, ForcePoint } from '@/lib/statsPage';
import { Chart, ChartCard, Empty, Legend, Picker, Readout, SectionHead, Tile, Tiles } from './StatsUi';

const ForceSection = ({ data, movements, onOpenSession, onOpenExercise }: {
  data: AppData; movements: string[]; onOpenSession: (s: SessionLog) => void; onOpenExercise: (name: string) => void;
}) => {
  const [movement, setMovement] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | undefined>();
  const [detail, setDetail] = useState(false);

  const histories = movements.map(name => ({ name, points: forceHistory(data, name), level: movementLevel(data, name) }));
  const best = histories
    .flatMap(h => h.points.map(p => ({ ...p, name: h.name })))
    .sort((a, b) => b.value - a.value)[0];
  const level = averageLevel(histories.map(h => h.level));
  const current = histories.find(h => h.name === movement) ?? histories.find(h => h.points.length) ?? histories[0];

  const tested: ForcePoint[] = current
    ? (data.trueOneRepMaxes ?? [])
        .filter(t => t.exerciseName === current.name)
        .map(t => ({ date: t.date, value: trueOneRepMaxDisplayWeight(t, data.bodyWeightLogs), kind: 'tested' as const }))
    : [];
  const points = [...(current?.points ?? []), ...tested]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((p, i) => ({ ...p, key: `${p.kind}-${p.date}-${i}` }));
  const selected = points.find(p => p.key === picked) ?? points[points.length - 1];
  // Le vrai 1RM testé (losange) n'entre pas dans la comparaison des estimations.
  const tones = trendTones(points.map(p => (p.kind === 'tested' ? null : p.value)));
  const toneOf = (p: { kind: string; key: string }) =>
    p.kind === 'tested' ? 'success' : tones[points.findIndex(x => x.key === p.key)];

  const levelHint = !data.gender || !data.bodyWeightLogs?.length
    ? 'profil et poids à renseigner'
    : 'pas encore de données';

  return (
    <div className="space-y-3">
      <div>
        <SectionHead title="Force" caption="Repères de force · état actuel" />
        <Tiles>
          <Tile label="Exos en force" value={movements.length} hint="voir détail" expanded={detail} onClick={() => setDetail(v => !v)} />
          <Tile label="Meilleur e1RM" value={best ? `${best.value} kg` : '—'} hint={best ? best.name : 'pas encore de données'} />
          <Tile label="Niveau moyen" value={level?.label ?? '—'} hint={level ? `sur ${level.count} exo${level.count > 1 ? 's' : ''} · voir` : levelHint} expanded={detail} onClick={() => setDetail(v => !v)} />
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

      <ChartCard title="Progression 1RM estimé" subtitle="Tout l'historique disponible">
        {current ? (
          <Picker label="Exercice affiché" value={current.name}
            onChange={name => { setMovement(name); setPicked(undefined); }}
            options={movements.map(m => ({ value: m, label: m }))} />
        ) : null}
        {points.length === 0 || !current || !selected ? (
          <Empty>{movements.length ? 'Pas encore de données pour cet exercice.' : 'Choisis tes exercices suivis en Force dans Réglages.'}</Empty>
        ) : (
          <>
            <Chart kind="line" selected={selected.key} onSelect={setPicked} format={v => `${Math.round(v)}`}
              data={points.map(p => ({
                key: p.key, label: shortDate(p.date), value: p.value,
                tone: toneOf(p),
                square: p.kind === 'tested',
                aria: `${shortDate(p.date)} : ${p.value} kg, ${p.kind === 'tested' ? 'vrai 1RM testé' : '1RM estimé'}`,
              }))} />
            <Legend items={[{ label: 'En progrès', tone: 'success' }, { label: 'En baisse', tone: 'danger' }]} />
            {tested.length > 0 && <p className="text-[11px] text-success">◆ Vrai 1RM testé</p>}
            {points.length === 1 && <p className="text-[11px] text-muted-foreground">Premier repère enregistré : la courbe commence au deuxième.</p>}
            <Readout
              date={shortDate(selected.date)}
              value={`${selected.value} kg`}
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
