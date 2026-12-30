import { useState } from 'react';
import { agoLabel } from '@/lib/exerciseProgress';
import { formatWeightDisplayFor, isBodyweightOptionalExercise } from '@/lib/exerciseNormalize';
import { LEVEL_HSL, fromLevel, recordKey, sortLevels, type LevelSort, type MyRecord } from '@/lib/levelStyle';
import { LEVEL_LABELS, LEVEL_ORDER, getLevelMessage, type LevelKey, type MyLevel, type OtherRecord } from '@/lib/strengthStandards';
import type { StoryCard } from '@/lib/storyCards';
import LevelBars from '../exercise/LevelBars';
import { ShareImages } from '../ShareScreen';
import { BTN_GREY } from './FriendCards';

const small = 'text-[13px] text-muted-foreground';
const link = 'inline-flex min-h-11 items-center text-muted-foreground underline';
const color = (level: LevelKey, alpha = 1) => `hsl(${LEVEL_HSL[level]} / ${alpha})`;
const tinted = (l: MyRecord) => (l.level ? { borderColor: color(l.level.level, 0.5), backgroundImage: `linear-gradient(145deg, ${color(l.level.level, 0.3)}, ${color(l.level.level, 0.06)})` } : undefined);
const kg = (name: string, value: number) => formatWeightDisplayFor(value, isBodyweightOptionalExercise(name)).replace('.', ',');
const series = (r: MyRecord) => `${r.best.reps} × ${kg(r.name, r.best.weight)}`;

const Tag = ({ children }: { children: string | null }) => children && <span className="shrink-0 rounded-full bg-foreground/15 px-2 py-0.5 text-xs font-semibold text-foreground/80">{children}</span>;

/** Trois cartes par ligne, comme les photos d'un profil. */
const Grid = ({ records, onOpen }: { records: MyRecord[]; onOpen: (key: string) => void }) => (
  <ul className="grid grid-cols-3 gap-1.5">
    {records.map((r) => (
      <li key={recordKey(r)} className="min-w-0">
        <button type="button" onClick={() => onOpen(recordKey(r))} style={tinted(r)}
          className="flex h-full min-h-[136px] w-full flex-col items-start rounded-2xl border border-border/60 bg-card p-2.5 text-left transition-transform active:scale-[0.97]">
          <b className="line-clamp-2 w-full break-words text-[13px] leading-tight text-foreground">{r.name}</b>
          {r.tag && <span className="mt-1.5 max-w-full truncate rounded-full bg-foreground/15 px-2 py-0.5 text-[11px] font-semibold text-foreground/80">{r.tag}</span>}
          {/* « pdc +12,5 kg », « pdc -20 kg » : le lest ou l’aide passe entier à la ligne, jamais « kg » tout seul. */}
          <span className="mt-auto block w-full whitespace-pre pt-2 text-[15px] font-bold leading-tight tracking-tight tabular-nums text-foreground">{series(r).replace(/ ([+-])/, '\n$1')}</span>
          {r.level && <b className="mt-0.5 block text-xs" style={{ color: color(r.level.level) }}>{LEVEL_LABELS[r.level.level].name}</b>}
        </button>
      </li>
    ))}
  </ul>
);

/** Moi, partie Records : une carte par exercice et matériel, à la couleur de son niveau. `null` : sexe ou poids à renseigner. */
export const MyLevels = ({ levels, onOpen }: { levels: MyLevel[] | null; onOpen: (key: string) => void }) => {
  const [sort, setSort] = useState<LevelSort>('niveau');
  if (levels && !levels.length) return null;
  if (!levels) return (
    <section aria-label="Mes niveaux" className="mt-5 rounded-3xl border border-border/60 bg-card p-4">
      <h2 className="text-base font-bold text-foreground">Mes niveaux</h2>
      <p className={`mt-1 ${small}`}>Renseigne ton sexe et ton poids dans Réglages pour les voir.</p>
    </section>
  );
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
      <Grid records={sortLevels(levels, sort).map(fromLevel)} onOpen={onOpen} />
    </section>
  );
};

/** Les records sans niveau, dans les mêmes cartes. */
export const OtherRecords = ({ records, onOpen }: { records: OtherRecord[]; onOpen: (key: string) => void }) => records.length > 0 && (
  <section aria-label="Autres records" className="mt-6">
    <h2 className="mb-2 text-base font-bold text-foreground">Autres records</h2>
    <Grid records={records.map((o) => ({ ...o, level: null }))} onOpen={onOpen} />
  </section>
);

/** D'où viennent les niveaux : tout en bas de la page. */
export const LevelSources = () => (
  <p className="mt-6 text-center text-[11px] text-muted-foreground">
    Repères : <a className={link} href="https://www.openpowerlifting.org" target="_blank" rel="noopener noreferrer">OpenPowerlifting</a> et <a className={link} href="https://ranking.officialstreetlifting.com" target="_blank" rel="noopener noreferrer">Official Streetlifting</a>
  </p>
);

/** Un record en grand, avec son niveau s'il en a un. */
export const RecordBig = ({ record: r, onHistory }: { record: MyRecord; onHistory: () => void }) => {
  const l = r.level;
  return (
    <>
      <article aria-label={`Record · ${r.name}`} style={tinted(r)} className="rounded-3xl border border-border/60 bg-card p-6">
        <span aria-hidden="true" className="block text-6xl leading-none">🏆</span>
        <div className="mt-5 flex flex-wrap items-center gap-2"><h1 className="text-xl font-bold leading-tight text-foreground">{r.name}</h1><Tag>{r.tag}</Tag></div>
        <p className={`mt-1 whitespace-nowrap font-bold leading-tight tabular-nums text-foreground ${series(r).length > 12 ? 'text-[32px]' : 'text-[44px]'}`}>{series(r)}</p>
        <p className="mt-1 text-sm text-foreground/75">
          {/* Muscle-up sans lest : c'est le geste qui compte, pas une charge estimée. Assisté : pas de 1RM. */}
          {!(!r.level && r.best.weight < 0) && !(r.name === 'Muscle up' && r.best.weight <= 0) && <>1RM estimé : <b className="font-semibold text-foreground">{kg(r.name, Math.round(r.best.value * 10) / 10)}</b> · </>}{agoLabel(r.best.date, new Date())}
        </p>
        {l && <>
          <p className="mt-6 text-sm text-foreground/75">{l.source === 'estimated' ? 'Niveau estimé' : 'Niveau'}</p>
          <p className="text-4xl font-bold leading-tight" style={{ color: color(l.level) }}>{LEVEL_LABELS[l.level].name}</p>
          <p className="mt-1 text-sm font-semibold text-foreground">{l.kept ? 'Rang déjà atteint, tu le gardes' : getLevelMessage(l.level, l.source, l.name)}</p>
          <LevelBars level={l.level} target={l.next && kg(l.name, l.next.kg)} />
        </>}
      </article>
      <button type="button" onClick={onHistory} className={`${BTN_GREY} mt-3 w-full`}>Voir l’exercice</button>
    </>
  );
};

/** L'image du record à coller dans une story, sans fond comme les autres. */
export const ShareRecord = ({ record: r, onClose }: { record: MyRecord; onClose: () => void }) => {
  const accent = LEVEL_HSL[r.level?.level ?? 'novice'];
  const [cards] = useState<StoryCard[]>(() => [{
    kind: 'niveau', name: 'Record', exercise: r.name, equipment: r.tag, series: series(r),
    level: r.level && { name: LEVEL_LABELS[r.level.level].name, estimated: r.level.source === 'estimated', rank: LEVEL_ORDER.indexOf(r.level.level), color: accent },
  }]);
  return <ShareImages cards={cards} female={false} accent={accent} filename={`record-${r.name}.png`} label="Partager mon record" onClose={onClose} />;
};
