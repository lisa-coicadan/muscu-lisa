// Morceaux du profil d'un ami : derniers records, muscles, programme et « Qui est le plus fort ? ».
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import BodyMap from '@/components/stats/BodyMap';
import { postAge } from '@/lib/friends';
import { isBodyweightOptionalExercise } from '@/lib/exerciseNormalize';
import type { FriendProgram, FriendRecord, Lift, ProgramExercise, ProgramNote } from '@/lib/social/model';
import { duel, type Side } from '@/lib/social/profile';

const card = 'rounded-3xl bg-card border border-border/60';
const small = 'text-[13px] text-muted-foreground';

export const Records = ({ records, cheered, onCheer }: { records: FriendRecord[]; cheered: (r: FriendRecord) => boolean; onCheer?: (r: FriendRecord) => void }) => (
  <div className={`${card} divide-y divide-border/60 px-4`}>
    {records.map((r) => (
      <div key={r.id} className="flex items-center gap-2 py-2.5">
        <div className="min-w-0 flex-1">
          <span className={`block ${small}`}>{r.name} · {postAge(r.date)}</span>
          <b className="block text-success">{r.line}</b>
        </div>
        {/* Un second appui annule. */}
        {onCheer && (
          <button type="button" aria-pressed={cheered(r)} aria-label={`Féliciter pour ${r.name}`} onClick={() => onCheer(r)}
            className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition-transform active:scale-[0.97] ${cheered(r) ? 'text-success' : 'bg-accent-blue/15 text-accent-blue'}`}>{cheered(r) ? '✓ Félicité' : 'Féliciter'}</button>
        )}
      </div>
    ))}
  </div>
);

export const MonthBody = ({ muscles, female }: { muscles: Record<string, number>; female?: boolean }) => {
  const order = Object.entries(muscles).sort((a, b) => b[1] - a[1]);
  const max = order[0]?.[1] ?? 1;
  return (
    <div className={`${card} p-4`}>
      <BodyMap female={!!female} height="h-52" fill={(m) => (muscles[m]
        ? `color-mix(in srgb, hsl(var(--muscle)) ${Math.round(35 + 65 * (muscles[m] / max))}%, hsl(var(--body)))` : undefined)} />
      <p className="mt-3 text-center text-foreground"><span className="text-muted-foreground">Surtout </span><b>{order.slice(0, 3).map(([m]) => m.toLowerCase()).join(', ')}</b></p>
    </div>
  );
};

const tag = 'rounded-full px-2 py-0.5 text-[11px] font-bold';
/** « 4 × 10 Rowing [Haltères] [Unilatéral] » : tout sur une ligne quand ça tient, sinon la suite passe dessous. */
const ProgramLine = ({ e, plus }: { e: ProgramExercise; /** Premier d'un superset : relié au suivant par un « + ». */ plus?: boolean }) => (
  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
    <span className="shrink-0 tabular-nums text-muted-foreground">{e.plan}</span>
    <span className="min-w-0 break-words text-foreground">{e.name}</span>
    {e.equipment && <span className={`${tag} bg-foreground/10 text-muted-foreground`}>{e.equipment}</span>}
    {/* Rose : seulement les méthodes de force (choix de Lisa). */}
    {e.method && <span className={`${tag} bg-primary/15 text-primary`}>{e.method}</span>}
    {e.dropset && <span className={`${tag} bg-accent-blue/15 text-accent-blue`}>Dropset</span>}
    {e.unilateral && <span className={`${tag} bg-accent-blue/15 text-accent-blue`}>Unilatéral</span>}
    {plus && <span className="text-muted-foreground">+</span>}
  </div>
);
/** Les deux exercices d'un superset forment un seul bloc. */
const programBlocks = (exercises: ProgramExercise[]) => exercises.reduce<ProgramExercise[][]>((all, e) => {
  const last = all[all.length - 1];
  if (e.superset != null && last?.[0].superset === e.superset) last.push(e);
  else all.push([e]);
  return all;
}, []);

export const ProgramSessions = ({ program }: { program: FriendProgram }) => {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className={`${card} divide-y divide-border/60`}>
      {program.sessions.map((s, i) => {
        const blocks = programBlocks(s.exercises);
        return (
        <div key={i}>
          <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} className="flex min-h-14 w-full items-center justify-between gap-2 px-4 text-left">
            <b className="text-foreground">{s.name}</b>
            <span className={`flex shrink-0 items-center gap-1 ${small}`}>{blocks.length} exercice{blocks.length > 1 ? 's' : ''}
              <ChevronDown size={16} aria-hidden="true" className={`transition-transform duration-300 ${open === i ? 'rotate-180' : ''}`} /></span>
          </button>
          <div className={`grid transition-[grid-template-rows] duration-300 ${open === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
            <div className={`overflow-hidden ${open === i ? '' : 'invisible'}`}>
              <ul className="space-y-2.5 px-4 pb-4">
                {blocks.map((b, j) => (
                  <li key={j} className="space-y-1">{b.map((e, k) => <ProgramLine key={k} e={e} plus={k < b.length - 1} />)}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        );
      })}
    </div>
  );
};

const Message = ({ who, text, at }: { who: string; text: string; at: number }) => (
  <div className="py-3">
    <span className={`flex justify-between gap-2 ${small}`}><b className="text-foreground">{who}</b>{postAge('', at)}</span>
    <p className="mt-0.5 break-words text-foreground">{text}</p>
  </div>
);
export const ProgramTalk = ({ notes, nameOf }: { notes: ProgramNote[]; nameOf: (id: string) => string }) => (
  <div className="mt-4 space-y-2">
    {notes.map((n) => (
      <div key={n.id} className={`${card} divide-y divide-border/60 px-4`}>
        <Message who={nameOf(n.from)} text={n.text} at={n.at} />
        {n.reply && <Message who={nameOf(n.to)} text={n.reply.text} at={n.reply.at} />}
      </div>
    ))}
  </div>
);

// Charge exacte (42,5 kg) : arrondie, une différence d'un demi-kilo passerait pour une égalité.
const exact = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
/** « 20 % plus fort », puis « 2× plus fort » à partir du double. */
const ahead = (gap: number) => `${gap < 100 ? `${gap} %` : `${exact(Math.round(10 + gap / 10) / 10)}×`} plus fort`;
const kilos = (l: Lift) => (isBodyweightOptionalExercise(l.key) ? (l.w > 0 ? `+${exact(l.w)} kg` : l.w ? `aide ${exact(-l.w)} kg` : 'sans lest') : `${exact(l.w)} kg`);

export const Duel = ({ female, mine, theirs, name, me, them, compare, specify = [], onSpecify }: {
  /** Moi : « plus forte ». */ female?: boolean; mine?: Lift[]; theirs?: Lift[]; name: string; me: ReactNode; them: ReactNode; compare?: () => Promise<Record<string, number>>;
  /** Mes exercices sans matériel que mon ami fait aussi, et la page des réglages où les préciser. */ specify?: string[]; onSpecify?: () => void;
}) => {
  const [fair, setFair] = useState<Record<string, number>>();
  // Une seule lecture à l'ouverture. Sans réponse, seules les charges s'affichent.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { let live = true; compare?.().then((f) => { if (live) setFair(f); }).catch(() => {}); return () => { live = false; }; }, []);
  const rows = duel(mine, theirs, fair);
  const n = specify.length;
  const fix = n > 0 && onSpecify && (
    <div className="mt-4 text-center">
      <p className={small}>{n > 1 ? `${n} exercices sans matériel, impossibles à comparer` : `${specify[0]} : matériel non précisé, impossible à comparer`}</p>
      <button type="button" onClick={onSpecify} className="mt-2 min-h-11 w-full rounded-full bg-accent-blue/15 px-4 font-semibold text-accent-blue transition-transform active:scale-[0.97]">Préciser le matériel</button>
    </div>
  );
  if (!rows.length) return (<>
    <div className={`${card} mt-4 px-6 py-10 text-center`}>
      <p className="font-semibold text-foreground">Égalité parfaite, personne n’a rien soulevé pareil 🤝</p>
      <p className={`mt-2 ${small}`}>Aucun exercice en commun pour l’instant.</p>
      <p className={small}>On compare la barre, la Smith, les haltères et le poids du corps.</p>
    </div>
    {fix}
  </>);
  const count = (k: 'load' | 'fair', s: Side) => rows.filter((r) => r[k] === s).length;
  const color = (on: boolean) => (on ? 'text-success' : 'text-muted-foreground');
  const score = (title: string, sub: string, k: 'load' | 'fair') => {
    const [a, b] = [count(k, 'me'), count(k, 'them')];
    return (
      <div role="group" aria-label={`${title} : toi ${a}, ${name} ${b}`} className="grid grid-cols-[52px_1fr_52px] items-center py-2.5 text-center">
        <b className={`text-3xl tabular-nums ${color(a > b)}`}>{a}</b>
        <span><b className="block text-foreground">{title}</b><span className="text-xs text-muted-foreground">{sub}</span></span>
        <b className={`text-3xl tabular-nums ${color(b > a)}`}>{b}</b>
      </div>
    );
  };
  return (
    <>
      <div className={`${card} mt-4 px-4 pb-1 pt-4`}>
        <div className="flex justify-between">
          {[[me, 'Toi'], [them, name]].map(([icon, n], i) => <span key={i} className="flex min-w-[52px] flex-col items-center gap-1">{icon}<b className="text-sm text-foreground">{n}</b></span>)}
        </div>
        <div className="divide-y divide-border/60">
          {score('À la charge', 'le plus de kilos', 'load')}
          {rows.some((r) => r.fair) && score('À gabarit égal', 'selon le genre et le poids', 'fair')}
        </div>
      </div>
      <ul className={`${card} mt-3 divide-y divide-border/60 px-4`}>
        {rows.map((r) => {
          // L'avance du plus fort à gabarit égal, en %.
          const under = (who: Side) => (r.fair === who ? ahead(r.gap!) : r.fair === 'same' ? 'Égalité' : '');
          const cell = (l: Lift, who: Side) => (
            <span className={who === 'them' ? 'text-right' : ''}>
              <b className={`block tabular-nums ${color(r.load === who || r.load === 'same')}`}>{kilos(l)}</b>
              <span className={`block text-sm font-semibold tabular-nums ${color(r.fair === who || r.fair === 'same')}`}>{under(who)}</span>
            </span>
          );
          return (
            <li key={r.key} className="grid grid-cols-[1fr_minmax(0,1.2fr)_1fr] items-center gap-2 py-3">
              {cell(r.mine, 'me')}
              <span className="text-center text-sm font-semibold text-foreground">{r.key}</span>
              {cell(r.theirs, 'them')}
            </li>
          );
        })}
      </ul>
      <div className="mt-4 text-center text-muted-foreground">
        {rows.some((r) => r.fair) && <p className="text-xs">% à gabarit et genre égaux, estimations approximatives</p>}
        {/* Petit clin d'œil demandé par Lisa. */}
        <p className="mt-2 text-sm">T’inquiète, je sais que t’es plus {female ? 'forte' : 'fort'} que {name} 😉</p>
      </div>
      {fix}
    </>
  );
};
