import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Repeat } from 'lucide-react';
import { EQUIPMENT_LABELS, ExerciseEquipment, SessionLog } from '@/lib/types';
import { formatWeightDisplayFor } from '@/lib/exerciseNormalize';
import { formatRpe } from '@/lib/effort';
import { RPE_TONE_COLOR, rpeTone } from '@/lib/exerciseProgress';
import FeelingLine from '../FeelingLine';
import { isWeakSession } from '@/lib/feeling';
import { HistoryEntry, LIVE_SESSION_ID } from './types';

interface Props {
  entries: HistoryEntry[];
  /** Pour rappeler la forme du jour dans la séance ouverte. */
  sessions: SessionLog[];
  bodyweightOptional: boolean;
  /** Séance mise en évidence et ouverte (venue du « Voir la séance » du graphique). */
  focusDate?: string | null;
  onUpdateSetVariant: (sessionId: string, setIndexes: number[], patch: { equipment?: ExerciseEquipment; unilateral?: boolean }) => void;
}

const METHOD_LABEL = { cluster: 'Cluster', emom: 'EMOM', '531': '5/3/1' } as const;

// Étiquettes de séance, de gauche à droite : superset · drop · unilatéral · méthode · équipement.
// Les paramètres sont en bleu, l'équipement en gris (toujours à droite, donc aligné d'une ligne à l'autre).
const PARAM_TAG = 'text-[10px] text-accent-blue bg-accent-blue/10 px-2 py-0.5 rounded-full whitespace-nowrap';
const EQUIPMENT_TAG = 'text-[10px] text-muted-foreground bg-secondary px-2 py-0.5 rounded-full whitespace-nowrap';

const sessionTags = (sets: HistoryEntry[]) => {
  const rep = sets[0];
  const method = sets.find(s => s.methodType)?.methodType;
  return {
    params: [
      sets.some(s => s.supersetGroupId) && 'Superset',
      sets.some(s => s.dropSetStage) && 'Drop',
      rep.unilateral && 'Unilatéral',
      method && METHOD_LABEL[method],
    ].filter((t): t is string => !!t),
    equipment: rep.equipment ? EQUIPMENT_LABELS[rep.equipment] : null,
  };
};

// Dans une pastille, l'unité est sous-entendue : « 100×5 », comme sur la maquette.
const pillLabel = (s: HistoryEntry, bodyweightOptional: boolean) => `${formatWeightDisplayFor(s.weight, bodyweightOptional).replace(/ kg$/, '')}×${s.reps}`;

const setLabel = (s: HistoryEntry, bodyweightOptional: boolean) => `${formatWeightDisplayFor(s.weight, bodyweightOptional)} × ${s.reps}`;

const ExerciseSessionList = ({ entries, sessions, bodyweightOptional, focusDate, onUpdateSetVariant }: Props) => {
  const [openDate, setOpenDate] = useState<string | null>(focusDate ?? null);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const focusRef = useRef<HTMLDivElement | null>(null);

  // Arrivée depuis « Voir la séance » : la séance s'ouvre et vient au centre de l'écran.
  useEffect(() => {
    if (!focusDate) return;
    setOpenDate(focusDate);
    focusRef.current?.scrollIntoView?.({ block: 'center' });
  }, [focusDate]);

  const byDate = useMemo(() => {
    const map: Record<string, HistoryEntry[]> = {};
    entries.forEach(h => { (map[h.date] ||= []).push(h); });
    return Object.entries(map).sort(([a], [b]) => b.localeCompare(a));
  }, [entries]);

  return (
    <div className="space-y-2" role="list" aria-label="Séances">
      {byDate.map(([date, sets]) => {
        const isOpen = openDate === date;
        const isFocus = focusDate === date;
        const isLive = sets.every(s => s.sessionId === LIVE_SESSION_ID);
        const working = sets.filter(s => !s.isWarmup);
        const warmups = sets.filter(s => s.isWarmup);
        const tags = sessionTags(sets);
        const rpe = sets.find(s => s.difficulty !== undefined)?.difficulty;
        // La forme n'est rappelée que si elle éclaire la perf : séance faible ou raison notée.
        const marked = sessions.filter(s => sets.some(set => set.sessionId === s.id) && (isWeakSession(s) || s.feelingReasons?.length));
        const isEditing = editingDate === date;
        // Une même date ne correspond normalement qu'à une séance ; groupé par sessionId par prudence.
        const patchAllSets = (patch: { equipment?: ExerciseEquipment; unilateral?: boolean }) => {
          const bySession = new Map<string, number[]>();
          sets.forEach(s => {
            if (s.sessionId === LIVE_SESSION_ID) return;
            if (!bySession.has(s.sessionId)) bySession.set(s.sessionId, []);
            bySession.get(s.sessionId)!.push(s.setIndex);
          });
          bySession.forEach((setIndexes, sessionId) => onUpdateSetVariant(sessionId, setIndexes, patch));
        };
        const dateLabel = isLive
          ? "Aujourd'hui (en cours)"
          : new Date(date + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

        return (
          <div
            key={date}
            role="listitem"
            ref={isFocus ? focusRef : undefined}
            data-session-date={date}
            className={`rounded-xl px-3 ${isFocus ? 'bg-white/[0.06]' : 'bg-card'}`}
          >
            <button
              type="button"
              onClick={() => setOpenDate(isOpen ? null : date)}
              aria-expanded={isOpen}
              className="flex min-h-11 w-full flex-col gap-1.5 py-2.5 text-left"
            >
              <span className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">{dateLabel}</span>
                <span className="ml-auto flex flex-wrap items-center justify-end gap-1">
                  {tags.params.map(t => <span key={t} className={PARAM_TAG}>{t}</span>)}
                  {tags.equipment && <span className={EQUIPMENT_TAG}>{tags.equipment}</span>}
                </span>
                <ChevronDown size={14} className={`shrink-0 text-accent-blue transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </span>
              {working.length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {working.map((s, i) => (
                    <span key={i} className="rounded-md bg-secondary px-2 py-0.5 font-mono text-xs text-foreground">
                      {pillLabel(s, bodyweightOptional)}
                      {s.failed && <span className="ml-1.5 font-sans text-[10px] text-destructive">Raté</span>}
                    </span>
                  ))}
                </span>
              )}
            </button>

            {isOpen && (
              <div className="border-t border-border/40 pb-3 pt-2.5 text-sm">
                {warmups.length > 0 && (
                  <div className="mb-2.5 opacity-60">
                    <p className="mb-1 text-[11px] font-semibold text-muted-foreground">Échauffement</p>
                    {warmups.map((s, i) => (
                      <p key={i} className="flex justify-between py-0.5 font-mono text-xs">
                        <span>{setLabel(s, bodyweightOptional)}</span>
                        <span className="text-muted-foreground">1RM {s.e1rm}</span>
                      </p>
                    ))}
                  </div>
                )}
                {working.length > 0 && (
                  <div className="mb-2.5">
                    <p className="mb-1 text-[11px] font-semibold text-muted-foreground">Séries de travail</p>
                    {working.map((s, i) => (
                      <p key={i} className="flex justify-between py-0.5 font-mono text-sm">
                        <span className="text-foreground">
                          {setLabel(s, bodyweightOptional)}
                          {s.failed && <span className="ml-2 font-sans text-[11px] text-destructive">Raté</span>}
                        </span>
                        <span className="text-xs text-muted-foreground">1RM {s.e1rm}</span>
                      </p>
                    ))}
                  </div>
                )}
                {rpe !== undefined && (
                  <p className="text-xs text-muted-foreground">
                    RPE de l'exercice : <strong style={{ color: RPE_TONE_COLOR[rpeTone(rpe)] }}>{formatRpe(rpe)}</strong>
                  </p>
                )}
                {marked.map(s => <FeelingLine key={s.id} record={s} className="mt-1" />)}

                {!isLive && (
                  <button
                    type="button"
                    onClick={() => setEditingDate(isEditing ? null : date)}
                    aria-pressed={isEditing}
                    className="btn-secondary-outline mt-3 flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium"
                  >
                    <Repeat size={13} /> Corriger équipement / unilatéral
                  </button>
                )}
                {isEditing && (
                  <div className="mt-2 flex flex-wrap items-center gap-3 rounded-lg bg-secondary/40 px-2.5 py-2">
                    <label className="flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={!!sets[0].unilateral}
                        onChange={e => patchAllSets({ unilateral: e.target.checked ? true : undefined })}
                        className="h-4 w-4 accent-accent-blue"
                      />
                      Unilatéral
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      Équipement
                      <select
                        value={sets[0].equipment ?? ''}
                        onChange={e => patchAllSets({ equipment: e.target.value === '' ? undefined : e.target.value as ExerciseEquipment })}
                        className="min-h-11 rounded-md bg-secondary px-2 text-xs text-foreground outline-none"
                        aria-label="Équipement utilisé ce jour-là"
                      >
                        <option value="">—</option>
                        {(Object.keys(EQUIPMENT_LABELS) as ExerciseEquipment[]).map(eq => (
                          <option key={eq} value={eq}>{EQUIPMENT_LABELS[eq]}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default ExerciseSessionList;
