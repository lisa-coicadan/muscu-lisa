import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { EQUIPMENT_LABELS } from '@/lib/types';
import { agoLabel } from '@/lib/exerciseProgress';
import { formatWeightDisplayFor, isBodyweightOptionalExercise } from '@/lib/exerciseNormalize';
import { LEVEL_HSL, sortLevels, type LevelSort } from '@/lib/levelStyle';
import { LEVEL_LABELS, LEVEL_ORDER, getLevelMessage, type LevelKey, type MyLevel } from '@/lib/strengthStandards';
import type { StoryCard } from '@/lib/storyCards';
import LevelBars from '../exercise/LevelBars';
import { ShareImages } from '../ShareScreen';
import { BTN_GREY } from './FriendCards';

const small = 'text-[13px] text-muted-foreground';
const link = 'inline-flex min-h-11 items-center text-muted-foreground underline';
const color = (level: LevelKey, alpha = 1) => `hsl(${LEVEL_HSL[level]} / ${alpha})`;
const tinted = (level: LevelKey) => ({ borderColor: color(level, 0.45), backgroundImage: `linear-gradient(115deg, ${color(level, 0.24)}, ${color(level, 0.06)})` });
const kg = (name: string, value: number) => formatWeightDisplayFor(value, isBodyweightOptionalExercise(name)).replace('.', ',');
const series = (l: MyLevel) => `${l.best.reps} × ${kg(l.name, l.best.weight)}`;
/** Rien pour les tractions, dips et muscle-up : le poids du corps n'a pas de matériel à préciser. */
const equipmentOf = (l: MyLevel) => (isBodyweightOptionalExercise(l.name) ? null : EQUIPMENT_LABELS[l.equipment]);

const Tag = ({ l }: { l: MyLevel }) => {
  const label = equipmentOf(l);
  return label && <span className="shrink-0 rounded-full bg-foreground/15 px-2 py-0.5 text-xs font-semibold text-foreground/80">{label}</span>;
};

/** Moi, partie Records : une carte par exercice et matériel, à la couleur de son niveau. `null` : sexe ou poids à renseigner. */
export const MyLevels = ({ levels, onOpen }: { levels: MyLevel[] | null; onOpen: (level: MyLevel) => void }) => {
  const [sort, setSort] = useState<LevelSort>('niveau');
  if (levels && !levels.length) return null;
  if (!levels) return (
    <section aria-label="Mes niveaux" className="mt-5 rounded-3xl border border-border/60 bg-card p-4">
      <h2 className="text-base font-bold text-foreground">Mes niveaux</h2>
      <p className={`mt-1 ${small}`}>Renseigne ton sexe et ton poids dans Réglages pour les voir.</p>
    </section>
  );
  const today = new Date();
  return (
    <section aria-label="Mes niveaux" className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-foreground">Mes niveaux</h2>
        <div role="group" aria-label="Trier mes niveaux" className="flex rounded-full bg-secondary px-1">
          {([['niveau', 'Niveau'], ['date', 'Date']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)} className="flex min-h-11 items-center">
              <span className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${sort === id ? 'bg-foreground/15 text-foreground' : 'text-muted-foreground'}`}>{label}</span>
            </button>
          ))}
        </div>
      </div>
      <ul className="space-y-2">
        {sortLevels(levels, sort).map((l) => (
          <li key={`${l.name}/${l.equipment}`}>
            <button type="button" onClick={() => onOpen(l)} style={tinted(l.level)}
              className="flex min-h-16 w-full items-center gap-3 rounded-2xl border bg-card px-4 py-3 text-left transition-transform active:scale-[0.98]">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="text-[15px] leading-tight text-foreground">{l.name}</b><Tag l={l} /></span>
                <span className="mt-1 block text-[13px] text-foreground/75"><b className="font-semibold tabular-nums text-foreground">{series(l)}</b> · {agoLabel(l.best.date, today)}</span>
              </span>
              <b className="shrink-0 text-sm" style={{ color: color(l.level) }}>{LEVEL_LABELS[l.level].name}</b>
              <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-center text-[11px] text-muted-foreground">
        Repères : <a className={link} href="https://www.openpowerlifting.org" target="_blank" rel="noopener noreferrer">OpenPowerlifting</a> et <a className={link} href="https://ranking.officialstreetlifting.com" target="_blank" rel="noopener noreferrer">Official Streetlifting</a>
      </p>
    </section>
  );
};

/** Un record en grand, avec son niveau. */
export const MyLevelBig = ({ level: l, onHistory }: { level: MyLevel; onHistory: () => void }) => (
  <>
    <article aria-label={`Record · ${l.name}`} style={tinted(l.level)} className="rounded-3xl border bg-card p-6">
      <span aria-hidden="true" className="block text-6xl leading-none">🏆</span>
      <div className="mt-5 flex flex-wrap items-center gap-2"><h1 className="text-xl font-bold leading-tight text-foreground">{l.name}</h1><Tag l={l} /></div>
      <p className={`mt-1 whitespace-nowrap font-bold leading-tight tabular-nums text-foreground ${series(l).length > 12 ? 'text-[32px]' : 'text-[44px]'}`}>{series(l)}</p>
      <p className="mt-1 text-sm text-foreground/75">
        {/* Muscle-up sans lest : c'est le geste qui compte, pas une charge estimée. */}
        {!(l.name === 'Muscle up' && l.best.weight <= 0) && <>1RM estimé : <b className="font-semibold text-foreground">{kg(l.name, Math.round(l.best.value * 10) / 10)}</b> · </>}{agoLabel(l.best.date, new Date())}
      </p>
      <p className="mt-6 text-sm text-foreground/75">{l.source === 'estimated' ? 'Niveau estimé' : 'Niveau'}</p>
      <p className="text-4xl font-bold leading-tight" style={{ color: color(l.level) }}>{LEVEL_LABELS[l.level].name}</p>
      <p className="mt-1 text-sm font-semibold text-foreground">{l.kept ? 'Rang déjà atteint, tu le gardes' : getLevelMessage(l.level, l.source, l.name)}</p>
      <LevelBars level={l.level} target={l.next && kg(l.name, l.next.kg)} />
    </article>
    <button type="button" onClick={onHistory} className={`${BTN_GREY} mt-3 w-full`}>Voir l’exercice</button>
  </>
);

/** L'image du record à coller dans une story, sans fond comme les autres. */
export const ShareLevel = ({ level: l, onClose }: { level: MyLevel; onClose: () => void }) => {
  const [cards] = useState<StoryCard[]>(() => [{
    kind: 'niveau', name: 'Record', exercise: l.name, equipment: equipmentOf(l), series: series(l),
    level: LEVEL_LABELS[l.level].name, estimated: l.source === 'estimated', rank: LEVEL_ORDER.indexOf(l.level), color: LEVEL_HSL[l.level],
  }]);
  return <ShareImages cards={cards} female={false} accent={LEVEL_HSL[l.level]} filename={`record-${l.name}.png`} label="Partager mon record" onClose={onClose} />;
};
