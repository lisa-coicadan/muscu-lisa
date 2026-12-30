import { ChevronRight } from 'lucide-react';
import { EQUIPMENT_LABELS } from '@/lib/types';
import { formatWeightDisplayFor, isBodyweightOptionalExercise } from '@/lib/exerciseNormalize';
import { LEVEL_LABELS, LEVEL_ORDER, type LevelKey, type MyLevel } from '@/lib/strengthStandards';

const small = 'text-[13px] text-muted-foreground';
const card = 'rounded-3xl bg-card border border-border/60';
const link = 'inline-flex min-h-11 items-center text-accent-blue underline';
// D'Élite à Novice : plus le niveau est haut, plus le vert est franc.
const SHADES: Record<LevelKey, string> = { elite: 'bg-success', avance: 'bg-success/60', intermediaire: 'bg-success/35', debutant: 'bg-success/20', novice: 'bg-foreground/15' };
const ORDER = [...LEVEL_ORDER].reverse();
const kg = (name: string, value: number) => formatWeightDisplayFor(value, isBodyweightOptionalExercise(name)).replace('.', ',');
const byLevel = (levels: MyLevel[]) => ORDER.map((level) => ({ level, rows: levels.filter((l) => l.level === level) })).filter((g) => g.rows.length);

/** Résumé en haut de Moi, partie Records. `null` : sexe ou poids à renseigner. Rien du tout sans exercice à niveau. */
export const MyLevelsCard = ({ levels, onOpen }: { levels: MyLevel[] | null; onOpen: () => void }) => {
  if (levels && !levels.length) return null;
  if (!levels) return (
    <section aria-label="Mes niveaux" className={`${card} mb-5 p-4`}>
      <h2 className="text-base font-bold text-foreground">Mes niveaux</h2>
      <p className={`mt-1 ${small}`}>Renseigne ton sexe et ton poids dans Réglages pour les voir.</p>
    </section>
  );
  const groups = byLevel(levels);
  return (
    <button type="button" onClick={onOpen} aria-label={`Mes niveaux, voir tout : ${groups.map((g) => `${g.rows.length} ${LEVEL_LABELS[g.level].name}`).join(', ')}`}
      className={`${card} mb-5 block w-full p-4 text-left transition-transform active:scale-[0.98]`}>
      <span className="flex items-center justify-between gap-2">
        <span className="text-base font-bold text-foreground">Mes niveaux</span>
        <span className="flex items-center text-sm font-semibold text-accent-blue">Voir tout<ChevronRight size={16} aria-hidden="true" /></span>
      </span>
      <span className="my-3 flex gap-1" aria-hidden="true">
        {groups.map((g) => <span key={g.level} style={{ flexGrow: g.rows.length }} className={`h-2 basis-0 rounded-full ${SHADES[g.level]}`} />)}
      </span>
      <span className="block text-sm text-foreground">
        {groups.map((g, i) => <span key={g.level}>{i > 0 && ' · '}<span className="whitespace-nowrap"><b className="tabular-nums">{g.rows.length}</b> {LEVEL_LABELS[g.level].name}</span></span>)}
      </span>
    </button>
  );
};

/** Page « Mes niveaux » : tous les exercices qui ont un niveau, d'Élite à Novice. */
export const MyLevelsPage = ({ levels, onOpen }: { levels: MyLevel[]; onOpen: (exercise: string) => void }) => (
  <>
    <p className={`mb-4 px-1 ${small}`}>À droite : le 1RM estimé à atteindre.</p>
    {byLevel(levels).map((g) => (
      <section key={g.level} aria-label={LEVEL_LABELS[g.level].name} className="mb-5">
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 className="text-lg font-bold text-foreground">{LEVEL_LABELS[g.level].name}</h2>
          <span className={small}>{g.rows.length} exercice{g.rows.length > 1 ? 's' : ''}</span>
        </div>
        <ul className={`${card} divide-y divide-border/60 px-4`}>
          {g.rows.map((l) => (
            <li key={`${l.name}/${l.equipment}`}>
              <button type="button" onClick={() => onOpen(l.name)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left active:opacity-60">
                <span className="min-w-0 flex-1">
                  <b className="block text-[15px] text-foreground">{l.name}</b>
                  <span className={`block ${small}`}>
                    {!isBodyweightOptionalExercise(l.name) && `${EQUIPMENT_LABELS[l.equipment]} · `}{l.best.reps} × {kg(l.name, l.best.weight)}{l.source === 'estimated' && ' · estimé'}
                  </span>
                </span>
                {l.next && <span className={`shrink-0 text-right ${small}`}>{LEVEL_LABELS[l.next.level].name} à<b className="block font-semibold tabular-nums text-foreground">{kg(l.name, l.next.kg)}</b></span>}
                <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    ))}
    <p className="text-center text-[11px] text-muted-foreground">
      Repères : <a className={link} href="https://www.openpowerlifting.org" target="_blank" rel="noopener noreferrer">OpenPowerlifting</a> et <a className={link} href="https://ranking.officialstreetlifting.com" target="_blank" rel="noopener noreferrer">Official Streetlifting</a>
    </p>
  </>
);
