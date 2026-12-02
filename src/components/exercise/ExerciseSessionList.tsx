import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, CirclePlay, Pencil } from 'lucide-react';
import { EQUIPMENT_LABELS, ExerciseEquipment, SessionLog } from '@/lib/types';
import { formatWeightDisplayFor } from '@/lib/exerciseNormalize';
import { formatRpe } from '@/lib/effort';
import { RPE_TONE_COLOR, formatTonnage, rpeTone } from '@/lib/exerciseProgress';
import FeelingLine from '../FeelingLine';
import { isWeakSession } from '@/lib/feeling';
import { HistoryEntry, LIVE_SESSION_ID } from './types';

interface Props {
  entries: HistoryEntry[];
  /** Pour rappeler la forme du jour dans la séance ouverte. */
  sessions: SessionLog[];
  bodyweightOptional: boolean;
  /** Tonnage de chaque séance, en petit et en gris. Faux pour un 5/3/1 : le volume y varie exprès d'une semaine à l'autre. */
  showTonnage?: boolean;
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

const ExerciseSessionList = ({ entries, sessions, bodyweightOptional, showTonnage = false, focusDate, onUpdateSetVariant }: Props) => {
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
        // Les séries ratées et l'échauffement ne comptent pas dans le volume.
        const tonnage = working.filter(s => !s.failed).reduce((sum, s) => sum + (s.tonnage || 0), 0);
        const done = working.filter(s => !s.failed);
        const best = done.length > 0 ? done.reduce((top, s) => (s.e1rm > top.e1rm ? s : top), done[0]) : undefined;
        const missed = working.length - done.length;
        const toggle = () => setOpenDate(isOpen ? null : date);

        return (
          <div
            key={date}
            role="listitem"
            ref={isFocus ? focusRef : undefined}
            data-session-date={date}
            className={`rounded-xl px-3 ${isFocus ? 'bg-white/[0.06]' : 'bg-card'}`}
          >
            <div className="flex min-h-11 items-center gap-2 pt-1">
              <button
                type="button"
                onClick={toggle}
                aria-expanded={isOpen}
                className="flex min-h-11 items-center gap-1.5 text-left"
              >
                {isLive
                  ? <CirclePlay size={14} aria-label="Séance en cours" className="shrink-0 text-primary" />
                  : <CalendarDays size={14} aria-hidden className="shrink-0 text-muted-foreground" />}
                <span className="text-sm font-semibold text-foreground">{dateLabel}</span>
              </button>
              <span className="ml-auto flex flex-wrap items-center justify-end gap-1" onClick={toggle}>
                {tags.params.map(t => <span key={t} className={PARAM_TAG}>{t}</span>)}
                {tags.equipment && <span className={EQUIPMENT_TAG}>{tags.equipment}</span>}
              </span>
              {!isLive && (
                <button
                  type="button"
                  onClick={() => setEditingDate(isEditing ? null : date)}
                  aria-pressed={isEditing}
                  aria-label="Corriger l'équipement et l'unilatéral"
                  className={`-mx-1.5 flex min-h-11 min-w-9 shrink-0 items-center justify-center ${isEditing ? 'text-accent-blue' : 'text-muted-foreground'}`}
                >
                  <Pencil size={13} />
                </button>
              )}
              <button type="button" onClick={toggle} tabIndex={-1} aria-hidden className="-mr-1 flex min-h-11 min-w-9 shrink-0 items-center justify-center">
                <ChevronDown size={14} className={`text-accent-blue transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>
            {working.length > 0 && (
              <div className="flex cursor-pointer items-baseline gap-2 pb-2.5 text-xs text-muted-foreground" onClick={toggle}>
                <span className="min-w-0 flex-1">
                  {working.length} série{working.length > 1 ? 's' : ''}
                  {best && <> · meilleure <span className="font-mono text-foreground">{pillLabel(best, bodyweightOptional)}</span></>}
                  {missed > 0 && <span className="text-destructive"> · {missed} raté{missed > 1 ? 's' : ''}</span>}
                </span>
                {showTonnage && tonnage > 0 && (
                  <span className="shrink-0 whitespace-nowrap text-[10px] tabular-nums" title="Tonnage des séries de travail">
                    {formatTonnage(tonnage)}
                  </span>
                )}
              </div>
            )}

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

              </div>
            )}

        {isEditing && (
          <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg bg-secondary/40 px-2.5 py-2">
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
        );
      })}
    </div>
  );
};

export default ExerciseSessionList;
