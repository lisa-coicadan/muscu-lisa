import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown, CirclePlay } from 'lucide-react';
import { PopoverAnchor } from '@radix-ui/react-popover';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { EQUIPMENT_LABELS, ExerciseEquipment, SessionLog } from '@/lib/types';
import { formatWeightDisplayFor } from '@/lib/exerciseNormalize';
import { formatRpe } from '@/lib/effort';
import { countRows } from '@/lib/seriesCount';
import { RPE_TONE_COLOR, formatTonnage, rpeTone } from '@/lib/exerciseProgress';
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
  /** Séance du record affiché en haut de la fiche : sur fond vert. */
  recordDate?: string;
  onUpdateSetVariant: (targets: Map<string, number[]>, patch: { equipment?: ExerciseEquipment; unilateral?: boolean; otherMachine?: boolean }) => void;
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
    equipment: rep.otherMachine ? [rep.machineLabel, rep.machineNumber].filter(Boolean).join(' ') : rep.equipment ? EQUIPMENT_LABELS[rep.equipment] : null,
  };
};

// Dans une pastille, l'unité est sous-entendue : « 100×5 », comme sur la maquette.
const pillLabel = (s: HistoryEntry, bodyweightOptional: boolean) => `${s.reps}×${formatWeightDisplayFor(s.weight, bodyweightOptional).replace(/ kg$/, '')}`;

const setLabel = (s: HistoryEntry, bodyweightOptional: boolean) => `${s.reps} × ${formatWeightDisplayFor(s.weight, bodyweightOptional)}`;

const ExerciseSessionList = ({ entries, sessions, bodyweightOptional, focusDate, recordDate, onUpdateSetVariant }: Props) => {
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
        const patchAllSets = (patch: { equipment?: ExerciseEquipment; unilateral?: boolean; otherMachine?: boolean }, only: (s: HistoryEntry) => boolean = () => true) => {
          const bySession = new Map<string, number[]>();
          sets.forEach(s => {
            if (s.sessionId === LIVE_SESSION_ID || !only(s)) return;
            if (!bySession.has(s.sessionId)) bySession.set(s.sessionId, []);
            bySession.get(s.sessionId)!.push(s.setIndex);
          });
          onUpdateSetVariant(bySession, patch);
        };
        // « Autre machine » : jamais les haltères ou la barre faits le même jour.
        const onMachine = sets.find(s => s.machineLabel);
        const dateLabel = isLive
          ? "Aujourd'hui (en cours)"
          : new Date(date + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
        // Les séries ratées et l'échauffement ne comptent pas dans le volume.
        const tonnage = working.filter(s => !s.failed).reduce((sum, s) => sum + (s.tonnage || 0), 0);
        const done = working.filter(s => !s.failed);
        const best = done.length > 0 ? done.reduce((top, s) => (s.e1rm > top.e1rm ? s : top), done[0]) : undefined;
        const missed = working.length - done.length;
        const seriesCount = countRows(sets);
        // Les meilleures séries de la séance (à égalité de 1RM estimé) : en gras. En vert seulement dans la séance
        // du record, comme « meilleure série » en haut de la fiche : un record égalé n'est vert que la dernière fois.
        const bestTone = `font-semibold ${date === recordDate ? 'text-success' : 'text-foreground'}`;
        const isBest = (s: HistoryEntry) => !s.failed && !!best && s.e1rm === best.e1rm;
        const toggle = () => setOpenDate(isOpen ? null : date);

        return (
          <div
            key={date}
            role="listitem"
            ref={isFocus ? focusRef : undefined}
            data-session-date={date}
            data-record={date === recordDate || undefined}
            className={`rounded-xl px-3 ${date === recordDate ? 'bg-success/15' : isFocus ? 'bg-white/[0.06]' : 'bg-card'}`}
          >
            <div className="flex min-h-11 items-center gap-2 pt-1">
              <button
                type="button"
                onClick={toggle}
                aria-expanded={isOpen}
                data-session-toggle
                className="flex min-h-11 items-center gap-1.5 text-left"
              >
                {isLive
                  ? <CirclePlay size={14} aria-label="Séance en cours" className="shrink-0 text-primary" />
                  : <CalendarDays size={14} aria-hidden className="shrink-0 text-muted-foreground" />}
                <span className="text-sm font-semibold text-foreground">{dateLabel}</span>
              </button>
              <span className="ml-auto flex flex-wrap items-center justify-end gap-1" onClick={toggle}>
                {tags.params.filter(t => t !== 'Unilatéral' || isLive).map(t => <span key={t} className={PARAM_TAG}>{t}</span>)}
              </span>
              {/* Une séance passée : toucher « Unilatéral » ou l'équipement ouvre la correction, sans autre bouton. */}
              {isLive ? (
                tags.equipment && <span className={EQUIPMENT_TAG}>{tags.equipment}</span>
              ) : (
                <Popover open={isEditing} onOpenChange={open => setEditingDate(open ? date : null)}>
                  <PopoverAnchor asChild>
                    <span className="flex items-center">
                      {tags.params.includes('Unilatéral') && (
                        <PopoverTrigger asChild>
                          <button type="button" aria-label="Unilatéral, modifier" className="flex min-h-11 items-center px-0.5">
                            <span className={PARAM_TAG}>Unilatéral</span>
                          </button>
                        </PopoverTrigger>
                      )}
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          aria-label={tags.equipment ? `Équipement : ${tags.equipment}, modifier` : 'Équipement : à préciser, modifier'}
                          className="flex min-h-11 items-center px-0.5"
                        >
                          <span className={`${EQUIPMENT_TAG} inline-flex items-center gap-0.5 ${isEditing ? 'ring-1 ring-accent-blue/60 text-accent-blue' : ''}`}>
                            {tags.equipment ?? 'Équipement'}
                            <ChevronDown size={10} aria-hidden className={`transition-transform ${isEditing ? 'rotate-180' : ''}`} />
                          </span>
                        </button>
                      </PopoverTrigger>
                    </span>
                  </PopoverAnchor>
                  {/* Le menu s'ouvre juste sous l'étiquette, pas plus bas dans la séance. */}
                  <PopoverContent
                    align="end"
                    aria-label="Équipement utilisé ce jour-là"
                    className="w-56 rounded-xl border-border bg-secondary p-1 shadow-[0_12px_32px_-8px_hsl(0_0%_0%/0.7)]"
                  >
                    <ul>
                      {([['', 'Non précisé'], ...(Object.keys(EQUIPMENT_LABELS) as ExerciseEquipment[]).map(eq => [eq, EQUIPMENT_LABELS[eq]])] as [string, string][]).map(([value, label]) => {
                        const selected = (sets[0].equipment ?? '') === value;
                        return (
                          <li key={value || 'none'}>
                            <button
                              type="button"
                              aria-pressed={selected}
                              onClick={() => { if (!selected) patchAllSets({ equipment: value === '' ? undefined : value as ExerciseEquipment, otherMachine: undefined }); setEditingDate(null); }}
                              className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm active:bg-accent-blue/20 ${selected ? 'text-accent-blue' : 'text-foreground'}`}
                            >
                              <span className="flex-1">{label}</span>
                              <Check size={14} className={selected ? '' : 'invisible'} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    <label className="mt-1 flex min-h-11 items-center gap-2 border-t border-border/60 px-3 text-sm text-foreground">
                      <input
                        type="checkbox"
                        checked={!!sets[0].unilateral}
                        onChange={e => patchAllSets({ unilateral: e.target.checked ? true : undefined })}
                        className="h-4 w-4 accent-accent-blue"
                      />
                      Unilatéral
                    </label>
                    {onMachine && (
                      <label className="flex min-h-11 items-center gap-2 border-t border-border/60 px-3 text-sm text-foreground">
                        <input
                          type="checkbox"
                          checked={!!onMachine.otherMachine}
                          onChange={e => patchAllSets({ otherMachine: e.target.checked }, s => !!s.machineLabel && s.equipment === onMachine.equipment)}
                          className="h-4 w-4 accent-accent-blue"
                        />
                        {onMachine.machineLabel} que d’habitude
                      </label>
                    )}
                  </PopoverContent>
                </Popover>
              )}
              <button type="button" onClick={toggle} tabIndex={-1} aria-hidden className="-mr-1 flex min-h-11 min-w-9 shrink-0 items-center justify-center">
                <ChevronDown size={14} className={`text-accent-blue transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>
            {working.length > 0 && (
              <div className="flex cursor-pointer items-baseline gap-2 pb-2.5 text-xs text-muted-foreground" onClick={toggle}>
                <span className="min-w-0 flex-1">
                  {seriesCount} série{seriesCount > 1 ? 's' : ''}
                  {best && <> · meilleure <span className={`font-mono ${bestTone}`}>{pillLabel(best, bodyweightOptional)}</span></>}
                  {missed > 0 && <span className="text-destructive"> · {missed} raté{missed > 1 ? 's' : ''}</span>}
                </span>
                {!sets.some(s => s.in531) && tonnage > 0 && (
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
                        <span className="text-foreground">1RM {s.e1rm}</span>
                      </p>
                    ))}
                  </div>
                )}
                {working.length > 0 && (
                  <div className="mb-2.5">
                    <p className="mb-1 text-[11px] font-semibold text-muted-foreground">Séries de travail</p>
                    {working.map((s, i) => (
                      <p key={i} className="flex justify-between py-0.5 font-mono text-sm">
                        <span className={isBest(s) ? bestTone : 'text-foreground'}>
                          {setLabel(s, bodyweightOptional)}
                          {s.failed && <span className="ml-2 font-sans text-[11px] text-destructive">Raté</span>}
                        </span>
                        <span className="text-xs text-foreground">1RM {s.e1rm}</span>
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
          </div>
        );
      })}
    </div>
  );
};

export default ExerciseSessionList;
