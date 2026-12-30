import { Info } from 'lucide-react';
import { EQUIPMENT_LABELS } from '@/lib/types';
import { formatWeightDisplayFor } from '@/lib/exerciseNormalize';
import { agoLabel, formatKgNumber, latestRecord } from '@/lib/exerciseProgress';
import { ExerciseLevel, FranceRecordRow, LEVEL_LABELS, LEVEL_ORDER, LevelEquipment, LevelKey, getLevelMessage } from '@/lib/strengthStandards';
import { HistoryEntry, VariantGroup } from './types';

interface RecordCard { key: string; label: string | null; best: HistoryEntry; level?: ExerciseLevel }

/** Ce qui compte pour le niveau, puis le 1RM estimé, puis les répétitions ; vraiment à égalité, la dernière fois. */
function bestOf(history: HistoryEntry[]): HistoryEntry {
  const top = (list: HistoryEntry[], value: (h: HistoryEntry) => number) => { const max = Math.max(...list.map(value)); return list.filter(h => value(h) === max); };
  return latestRecord(top(top(history, h => h.levelValue ?? h.e1rm), h => h.e1rm), h => h.reps)!.latest;
}

/** Une carte par matériel, le plus pratiqué d'abord. « Barre » et sans précision vont ensemble quand le niveau les réunit. */
function recordCards(groups: VariantGroup[], levels: ExerciseLevel[]): RecordCard[] {
  const found = new Map<string, { label: string | null; history: HistoryEntry[] }>();
  for (const g of groups) for (const h of g.history) {
    if (h.isWarmup || h.failed || h.timed) continue;
    const key = h.levelEquipment ?? g.key ?? g.label ?? '';
    const card = found.get(key) ?? { label: h.levelEquipment ? EQUIPMENT_LABELS[h.levelEquipment] : g.label, history: [] };
    card.history.push(h);
    found.set(key, card);
  }
  return [...found]
    .sort(([, a], [, b]) => Number(!!a.history[0].otherMachine) - Number(!!b.history[0].otherMachine) || b.history.length - a.history.length)
    .map(([key, { label, history }]) => ({
      key, label, best: bestOf(history), level: levels.find(l => l.equipment === key),
    }));
}

/** Les records de l'exercice, dans l'esprit de l'image « Record » des stories : trophée, grand chiffre, puis le niveau. */
const ExerciseRecords = ({ groups, levels, base, bodyweightOptional, profileReady, targetOf, franceRecord, today, highlight, onOpenLevels }: {
  groups: VariantGroup[]; levels: ExerciseLevel[]; base: string; bodyweightOptional: boolean;
  /** Sexe et poids renseignés : sans eux, pas de niveau. */
  profileReady: boolean;
  targetOf: (equipment: LevelEquipment, level: LevelKey) => number | null;
  /** `undefined` : exercice sans record de France ; `null` : aucun pour sa catégorie. */
  franceRecord: FranceRecordRow | null | undefined;
  today: Date; highlight?: boolean; onOpenLevels: (equipment: LevelEquipment) => void;
}) => {
  const cards = recordCards(groups, levels);
  return (
    <section aria-label={levels.length ? 'Niveau' : undefined} className="space-y-3">
      {levels.length > 0 && !profileReady && (
        <p className="glass-card p-4 text-xs text-muted-foreground">
          Renseigne ton sexe et ton poids dans Réglages pour voir ton niveau{franceRecord !== undefined && ' et ta comparaison au record de France'}.
        </p>
      )}
      {!cards.length && <p className="glass-card p-4 text-xs text-muted-foreground">Pas encore de record sur cet exercice.</p>}
      {cards.map(({ key, label, best, level }) => {
        const reached = level?.reached;
        const rank = reached ? LEVEL_ORDER.indexOf(reached.level) : -1;
        const next = reached ? LEVEL_ORDER[rank + 1] : undefined;
        const nextKg = next && level ? targetOf(level.equipment, next) : null;
        return (
          <article key={key} aria-label={`Record${label ? ` · ${label}` : ''}`}
            className={`glass-card relative overflow-hidden bg-gradient-to-br from-primary/20 via-transparent to-transparent p-4 ${highlight && level ? 'animate-level-glow motion-reduce:animate-none' : ''}`}>
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="text-4xl leading-none">🏆</span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-muted-foreground">Record{label && ` · ${label}`}</p>
                <p className="text-3xl font-bold leading-tight tabular-nums text-foreground">{best.reps} × {formatWeightDisplayFor(best.weight, bodyweightOptional)}</p>
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {/* Muscle-up sans lest : c'est le geste qui compte, pas une charge estimée. */}
              {!(base === 'Muscle up' && best.weight <= 0) && <>1RM estimé : <strong className="font-semibold text-foreground">{formatKgNumber(best.levelValue ?? best.e1rm)} kg</strong> · </>}{agoLabel(best.date, today)}
            </p>
            {level && reached && (
              <div className="relative mt-3 border-t border-border/40 pt-3">
                <button type="button" onClick={() => onOpenLevels(level.equipment)}
                  aria-label={`Voir tous les niveaux${levels.length > 1 ? ` · ${EQUIPMENT_LABELS[level.equipment]}` : ''}`}
                  className="absolute -right-3 top-1 flex h-11 w-11 items-center justify-center text-accent-blue active:brightness-125">
                  <Info size={18} />
                </button>
                <p className="text-xs text-muted-foreground">{level.source === 'estimated' ? 'Niveau estimé' : 'Niveau'}</p>
                <p className="text-2xl font-bold leading-tight text-foreground">{LEVEL_LABELS[reached.level].name}</p>
                <p className="text-sm font-semibold text-success">{reached.kept ? 'Rang déjà atteint, tu le gardes' : getLevelMessage(reached.level, level.source, base)}</p>
                <div aria-hidden="true" className="mt-3 grid grid-cols-5 gap-1">
                  {LEVEL_ORDER.map((l, i) => <span key={l} className={`h-1.5 rounded-full ${i <= rank ? 'bg-success' : 'bg-secondary'}`} />)}
                </div>
                {next && nextKg !== null && (
                  <p className="mt-2 text-xs text-muted-foreground">{LEVEL_LABELS[next].name} à <strong className="font-semibold text-foreground">{formatWeightDisplayFor(nextKg, bodyweightOptional).replace('.', ',')}</strong></p>
                )}
                {level.source !== 'estimated' && franceRecord !== undefined && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {franceRecord ? (
                      <>Record de France {franceRecord.categoryLabel} : <strong className="font-semibold text-foreground">{franceRecord.recordKg} kg</strong><span className="block">{franceRecord.holder}, {franceRecord.year}</span></>
                    ) : 'Pas de record de France référencé pour ta catégorie de poids sur cet exercice.'}
                  </p>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
};

export default ExerciseRecords;
