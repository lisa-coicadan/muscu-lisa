// Morceaux visuels de l'onglet Amis : cartes plates sans contour, chiffres en police à chasse fixe,
// vert = fait ou record. Aucune donnée n'est lue ici, tout arrive en propriétés.
import { useState, type ReactNode } from 'react';
import { Check, Dumbbell, Megaphone, Send, Star, Target } from 'lucide-react';
import BodyMap from '@/components/stats/BodyMap';
import CardioIcon from '@/components/CardioIcon';
import DeloadBadge from '@/components/DeloadBadge';
import { sessionFill } from '@/components/SessionBody';
import { formatCardioDuration, formatKm, formatSessionDuration, postPace } from '@/lib/cardio';
import { cardioPhrase } from '@/lib/sessionCardio';
import { postAge, type Ranked } from '@/lib/friends';
import { bestLine, bodySide, recordOf, weekCells, type DayMark } from '@/lib/social/board';
import type { Person, Post } from '@/lib/social/model';

export const CARD = 'rounded-[18px] bg-[#17171d]';
export const TILE = 'bg-[#212129]';
/** Carte posée sur une autre : un reflet en haut et une ombre dessous, sans contour. */
const RAISED = 'rounded-2xl bg-[#22222b] shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_8px_16px_-8px_rgba(0,0,0,0.85)]';
export const small = 'text-[13px] text-muted-foreground';
const press = 'transition-transform active:scale-[0.97]';
export const btn = `inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-[15px] font-semibold ${press}`;
export const BTN_GREY = `${btn} bg-[#26262d] text-foreground`;
export const BTN_PINK = `${btn} bg-primary text-primary-foreground`;
export const BTN_GREEN = `${btn} bg-success/15 text-success`;
export const SQUARE = `relative grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[15px] bg-[#26262d] text-foreground ${press}`;
/** Or, argent, bronze, puis gris. */
export const PLACE = ['#f5c542', '#c9d1dc', '#d08a4e'];
export const placeColor = (place: number) => PLACE[place - 1] ?? 'hsl(var(--muted-foreground))';

const Fact = ({ value, label }: { value: string; label: string }) => (
  <span className="block">
    <span className="block whitespace-nowrap font-mono text-lg font-semibold leading-tight tabular-nums text-foreground">{value}</span>
    <span className="block text-xs text-muted-foreground">{label}</span>
  </span>
);

const muscuFacts = (d: Post['data']): [string, string][] => [
  [`${(d.tonnage ?? 0).toLocaleString('fr-FR')} kg`, 'soulevés'],
  // Une séance publiée par une ancienne version n'a que ses répétitions.
  d.sets != null ? [String(d.sets), d.sets > 1 ? 'séries' : 'série'] : [String(d.reps ?? 0), 'répétitions'],
  [formatSessionDuration(d.duration), 'durée'],
];
const cardioFacts = (d: Post['data']): [string, string][] => {
  const pace = postPace(d.title, d.duration, d.distanceKm);
  return [...(d.distanceKm ? [[formatKm(d.distanceKm), 'distance'] as [string, string]] : []), ...(pace ? [pace] : []), [formatCardioDuration(d.duration ?? 0), 'durée']];
};

/** Les chiffres d'une séance sur une ligne (page de la séance). */
export const PostFacts = ({ post }: { post: Post }) => (
  <>
    <div className={`mt-3 flex flex-wrap justify-between gap-3 rounded-2xl p-4 ${TILE}`}>
      {(post.data.kind === 'c' ? cardioFacts : muscuFacts)(post.data).map(([v, l]) => <Fact key={l} value={v} label={l} />)}
    </div>
    {post.data.cardio?.length ? <p className="mt-2 text-sm font-semibold text-accent-blue">+ {cardioPhrase(post.data.cardio)}</p> : null}
  </>
);

/** La séance dans le fil : son nom, puis des cartes à faire glisser (l'essentiel et le corps, puis les exercices). Cardio : une carte par chiffre. */
export const SessionPanel = ({ post, onOpen }: { post: Post; onOpen: () => void }) => {
  const [at, setAt] = useState(0);
  const d = post.data;
  const cardio = d.kind === 'c';
  const title = (
    <span className="flex items-start gap-2">
      <b className="min-w-0 flex-1 break-words text-[21px] font-bold leading-tight tracking-tight text-foreground">{d.title}{d.deload && <DeloadBadge className="ml-2" />}</b>
      {cardio && <CardioIcon activity={d.title} size={26} className="shrink-0 text-accent-blue" />}
    </span>
  );
  if (cardio) {
    return (
      <button type="button" onClick={onOpen} className="mt-2 block w-full pb-1 text-left">
        {title}
        <span className="mt-3 flex gap-2" data-facts>
          {cardioFacts(d).map(([v, l]) => (
            <span key={l} className={`min-w-0 flex-auto px-2 py-3 text-center ${RAISED}`}>
              <span className="block whitespace-nowrap font-mono text-base font-semibold leading-tight tabular-nums text-foreground">{v}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{l}</span>
            </span>
          ))}
        </span>
      </button>
    );
  }
  const exercises = d.blocks?.flatMap((b) => b.items) ?? [];
  const record = recordOf(d);
  const worked = d.muscles && Object.values(d.muscles).some((n) => n > 0);
  const [volume, ...others] = muscuFacts(d);
  // La carte suivante dépasse un peu à droite : on voit qu'il y a une suite.
  const slide = `flex shrink-0 snap-start flex-col p-3.5 text-left ${RAISED} ${exercises.length ? 'w-[calc(100%-2.25rem)]' : 'w-full'}`;
  return (
    <div className="mt-2">
      <button type="button" onClick={onOpen} className="block w-full text-left">{title}</button>
      <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto overscroll-x-contain px-4 pb-4 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={(e) => { const el = e.currentTarget; const room = el.scrollWidth - el.clientWidth; if (room > 0) setAt(el.scrollLeft > room / 2 ? 1 : 0); }}>
        <button type="button" onClick={onOpen} className={slide}>
          <span className="flex w-full flex-1 items-start gap-2">
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-muted-foreground">En bref</span>
              <span className="mt-2.5 block whitespace-nowrap font-mono text-[32px] font-bold leading-none tracking-tighter tabular-nums text-foreground">{volume[0].replace(' kg', '')}</span>
              <span className="mt-1.5 block text-[13px] text-muted-foreground">kg soulevés</span>
              <span className="mt-4 flex flex-wrap gap-x-5 gap-y-3">{others.reverse().map(([v, l]) => <Fact key={l} value={v} label={l} />)}</span>
            </span>
            {worked && <span className="w-[92px] shrink-0"><BodyMap only={bodySide(d.muscles)} female={!!d.female} fill={sessionFill(d.muscles!)} height="h-[176px]" /></span>}
          </span>
          {d.cardio?.length ? <span className="mt-3 block text-sm font-semibold text-accent-blue">+ {cardioPhrase(d.cardio)}</span> : null}
          {record && (
            <span className="mt-3 flex w-full items-center gap-2 rounded-[14px] bg-success/[0.13] px-3 py-2.5 text-success">
              <Star size={17} className="shrink-0 fill-current" role="img" aria-label="Record" />
              <span className="min-w-0 flex-1 text-sm font-semibold leading-tight">{record.name}</span>
              <span className="shrink-0 font-mono text-[15px] font-semibold tabular-nums">{record.line}</span>
            </span>
          )}
        </button>
        {exercises.length > 0 && (
          <button type="button" onClick={onOpen} aria-label={`Exercices de la séance ${d.title}`} className={slide}>
            <span className="mb-1.5 block text-[13px] font-semibold text-muted-foreground">{exercises.length} exercice{exercises.length > 1 ? 's' : ''}</span>
            {exercises.map((ex, i) => (
              <span key={i} className="flex min-h-[34px] w-full items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">{ex.name}</span>
                <span className={`shrink-0 font-mono font-semibold tabular-nums ${ex.record ? 'text-success' : 'text-foreground'}`}>{bestLine(ex)}</span>
              </span>
            ))}
          </button>
        )}
      </div>
      {exercises.length > 0 && (
        <div aria-hidden="true" className="-mt-1 flex justify-center gap-[5px]">
          {[0, 1].map((i) => <i key={i} className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${i === at ? 'w-[18px] bg-foreground' : 'w-1.5 bg-[#4a4a56]'}`} />)}
        </div>
      )}
    </div>
  );
};

/** Une séance dans la grille du profil : corps ou icône du cardio, titre, chiffre, date (« Record » s'il y en a un). */
export const SessionTile = ({ post, onOpen }: { post: Post; onOpen: () => void }) => {
  const d = post.data;
  const worked = d.kind === 'm' && d.muscles && Object.values(d.muscles).some((n) => n > 0);
  const value = d.kind === 'c' ? (d.distanceKm ? formatKm(d.distanceKm) : formatCardioDuration(d.duration ?? 0)) : `${(d.tonnage ?? 0).toLocaleString('fr-FR')} kg`;
  return (
    <button type="button" onClick={onOpen} className={`flex min-w-0 flex-col rounded-2xl p-2.5 text-left ${TILE} ${press}`}>
      <span className="grid h-[92px] w-full place-items-center">
        {worked ? <span className="block w-[52px]"><BodyMap only={bodySide(d.muscles)} female={!!d.female} fill={sessionFill(d.muscles!)} height="h-[92px]" /></span>
          : d.kind === 'c' ? <CardioIcon activity={d.title} size={42} className="text-accent-blue" />
            : <Dumbbell size={36} className="text-muted-foreground" aria-hidden="true" />}
      </span>
      <b className="mt-2 block w-full truncate text-[13px] text-foreground">{d.title}</b>
      <span className="block whitespace-nowrap font-mono text-[13px] font-semibold tabular-nums text-foreground">{value}</span>
      {d.deload && <DeloadBadge className="mt-1 self-start" />}
      {/* Le record à côté de la date, jamais à sa place. */}
      <span className={`flex w-full flex-wrap gap-x-1 text-muted-foreground ${d.record ? 'text-[11px] leading-4 tracking-tight' : 'text-xs'}`}>
        <span className="whitespace-nowrap">{postAge(post.date)}</span>
        {d.record && <b className="font-bold text-success">Record</b>}
      </span>
    </button>
  );
};

export type BoardRow = Ranked & { id: string };
type BoardProps = { rows: BoardRow[]; person: (id: string) => Person; onOpen: (p: Person) => void; avatar: (p: Person, size: number, ring?: string) => ReactNode };
const share = (r: Ranked) => (r.goal ? (r.goal - r.missingMuscu - r.missingCardio) / r.goal : r.total ? 1 : 0);
const Lane = ({ r, size, thick, children }: { r: BoardRow; size: number; thick: string; children: ReactNode }) => {
  const f = share(r);
  return (
    <span role="img" aria-label={`${r.name} : ${r.total} séances sur ${r.goal}`} className="relative block min-w-0 flex-1" style={{ height: size }}>
      <i className={`absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full bg-[#2a2a33] ${thick}`} />
      <i className={`absolute left-0 top-1/2 -translate-y-1/2 rounded-full bg-success ${thick}`} style={{ width: `calc(${f} * (100% - ${size}px) + ${f ? size / 2 : 0}px)` }} />
      <span className="absolute top-0" style={{ left: `calc(${f} * (100% - ${size}px))` }}>{children}</span>
    </span>
  );
};
const Place = ({ place }: { place: number }) => <span className="w-4 shrink-0 text-center font-mono text-[17px] font-bold" style={{ color: placeColor(place) }}>{place || '–'}</span>;
const ring = (r: Ranked) => (r.place && r.place <= 3 ? placeColor(r.place) : undefined);

const DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const markName = (m: DayMark) => (m.k === 'm' ? 'muscu' : (m.a ?? 'cardio').toLowerCase());
const Mark = ({ m, size }: { m: DayMark; size: number }) => (m.k === 'm' ? <Dumbbell size={size} aria-hidden="true" /> : <CardioIcon activity={m.a} size={size} />);

/** La semaine : chacun avance vers son objectif, avec ses séances jour par jour (fait en vert, prévu en pointillé). */
export const WeekBoard = ({ rows, from, person, onOpen, avatar }: BoardProps & { from: string }) => {
  const days = weekCells(undefined, from);
  return (
    <div className={`${CARD} px-3.5 pt-3.5`}>
      <div aria-hidden="true" className="flex gap-1">
        {days.map((c, i) => (
          <span key={c.d} className={`flex-1 border-b-2 pb-1 text-center text-[13px] ${c.today ? 'border-foreground font-bold text-foreground' : `border-transparent font-semibold ${c.state === 'future' ? 'text-[#6f6f7c]' : 'text-muted-foreground'}`}`}>{'LMMJVSD'[i]}</span>
        ))}
      </div>
      <ol className="divide-y divide-[#26262f]">
        {rows.map((r) => {
          const who = person(r.id);
          return (
            <li key={r.id} className="pb-3 pt-2.5">
              <button type="button" aria-label={`Profil de ${who.name}`} onClick={() => onOpen(who)} className="flex min-h-11 w-full items-center gap-2 text-left">
                <Place place={r.place} />
                <span className="w-[58px] shrink-0 truncate text-sm font-bold text-foreground">{r.name}</span>
                <Lane r={r} size={36} thick="h-1.5">{avatar(who, 36, ring(r))}</Lane>
                <span className="min-w-[30px] shrink-0 text-right font-mono text-[13px] font-semibold tabular-nums text-muted-foreground">{r.total}/{r.goal}</span>
              </button>
              <div className="mt-1 flex gap-1">
                {weekCells(who.stats, from).map((c, i) => {
                  const label = c.marks.length ? `${DAY_NAMES[i]} : ${c.marks.map(markName).join(' et ')}, ${c.state === 'done' ? 'fait' : 'prévu'}` : undefined;
                  return (
                    <span key={c.d} data-day={c.state} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
                      className={`flex h-7 min-w-0 flex-1 items-center justify-center gap-px rounded-[9px] ${c.state === 'done' ? 'bg-success/15 text-success' : c.state === 'planned' ? 'border-[1.5px] border-dashed border-[#6a6a78] text-[#a6a6b5]' : c.state === 'missed' ? 'bg-[#2a2a33]' : 'bg-[#1b1b21]'}`}>
                      {c.marks.slice(0, 2).map((m, j) => <Mark key={j} m={m} size={c.marks.length > 1 ? 13 : 16} />)}
                    </span>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>
      {/* Une semaine passée n'a plus rien de prévu. */}
      {days.some((c) => c.today) && (
        <p className="flex items-center justify-center gap-1.5 pb-3 pt-1 text-xs text-muted-foreground">
          <i aria-hidden="true" className="h-3.5 w-[18px] rounded border-[1.5px] border-dashed border-[#6a6a78]" />prévu
        </p>
      )}
    </div>
  );
};

/** Le mois : une ligne de course par personne, du départ à son objectif. */
export const MonthRace = ({ rows, person, onOpen, avatar }: BoardProps) => (
  <div className={`${CARD} px-4 pb-2.5 pt-3.5`}>
    <p aria-hidden="true" className={`flex justify-between ${small}`}><span>départ</span><span>objectif du mois</span></p>
    <ol>
      {rows.map((r) => {
        const who = person(r.id);
        return (
          <li key={r.id} className="py-[7px]">
            <button type="button" aria-label={`Profil de ${who.name}`} onClick={() => onOpen(who)} className="block w-full text-left">
              <span className="flex items-center gap-2">
                <Place place={r.place} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-foreground">{r.name}</span>
                <span className="font-mono text-sm font-semibold tabular-nums text-muted-foreground">{r.total}/{r.goal}</span>
              </span>
              <Lane r={r} size={42} thick="h-2">{avatar(who, 42, ring(r))}</Lane>
            </button>
          </li>
        );
      })}
    </ol>
  </div>
);

export const Tip = ({ children, tight }: { children: ReactNode; /** Dans le podium : tient sur une ligne. */ tight?: boolean }) => (
  <p className={`flex items-center font-semibold text-foreground ${tight ? 'gap-2 text-[13px] leading-snug' : 'gap-2.5 px-1 text-sm'}`}><Target size={18} className="shrink-0 text-accent-blue" aria-hidden="true" /><span>{children}</span></p>
);

/** Les amis en retard sur leur objectif : une tuile chacun, tout le bas est le bouton. */
export const Nudge = ({ people, onMotivate, avatar }: { people: Person[]; onMotivate: (p: Person) => void; avatar: BoardProps['avatar'] }) => (
  <div className={`${CARD} p-4`}>
    <h2 className="text-base font-bold text-foreground">Un petit coup de pouce ?</h2>
    <div className="mt-3 grid grid-cols-3 gap-2">
      {people.map((p) => (
        <button key={p.id} type="button" aria-label={`Motiver ${p.name}`} onClick={() => onMotivate(p)} className={`flex min-w-0 flex-col items-center gap-1.5 overflow-hidden rounded-2xl pt-3 ${TILE} ${press}`}>
          {avatar(p, 42)}
          <span className="max-w-full truncate px-1 text-sm font-semibold text-foreground">{p.name}</span>
          <span className="mt-1 flex min-h-[38px] w-full items-center justify-center gap-1.5 bg-[#30303a] text-[13px] font-semibold text-foreground"><Megaphone size={15} className="text-accent-blue" aria-hidden="true" />Motiver</span>
        </button>
      ))}
    </div>
  </div>
);

export const Together = ({ done, goal, past }: { done: number; goal: number; past?: boolean }) => {
  const missing = goal - done;
  return (
    <div className={`${CARD} p-4`}>
      <p className="flex items-baseline justify-between gap-2"><b className="text-base text-foreground">Tous ensemble</b><span className="whitespace-nowrap font-mono text-lg font-semibold tabular-nums text-foreground">{done}/{goal}{goal > 0 && <span className="text-success"> · {Math.floor((done / goal) * 100)} %</span>}</span></p>
      <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-[#2a2a33]"><div className="h-full rounded-full bg-success" style={{ width: `${goal ? (done / goal) * 100 : 0}%` }} /></div>
      <p className={`mt-2 ${small}`}>{!missing ? 'C’est gagné, objectif de tout le groupe atteint' : past ? `Il manquait ${missing} séance${missing > 1 ? 's' : ''}` : `Encore ${missing} séance${missing > 1 ? 's' : ''} et c’est gagné`}</p>
    </div>
  );
};

/** Une bulle de conversation : la mienne à droite, celle de l'autre à gauche. */
export const Bubble = ({ text, at, mine }: { text: string; at?: number; mine?: boolean }) => (
  <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${mine ? 'self-end rounded-br-md bg-[#34343f]' : `self-start rounded-bl-md ${TILE}`}`}>
    <p className="break-words text-[15px] leading-snug text-foreground">{text}</p>
    {!!at && <p className="mt-0.5 text-xs text-muted-foreground">{postAge('', at)}</p>}
  </div>
);

/** Répondre sans quitter la page. Composant à part : le texte tapé survit aux mises à jour. */
export const ReplyForm = ({ name, onSend }: { name: string; onSend: (text: string) => Promise<boolean> }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="flex gap-2" onSubmit={async (e) => {
      e.preventDefault();
      if (!text.trim() || busy) return;
      setBusy(true);
      if (await onSend(text.trim())) setText('');
      setBusy(false);
    }}>
      <input aria-label={`Répondre à ${name}`} value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder={`Répondre à ${name}`} className={`min-h-12 min-w-0 flex-1 rounded-2xl px-4 text-base text-foreground placeholder:text-muted-foreground ${TILE}`} />
      <button type="submit" aria-label="Envoyer" disabled={!text.trim() || busy} className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground disabled:opacity-40 ${press}`}><Send size={20} aria-hidden="true" /></button>
    </form>
  );
};

export const Accept = ({ onClick }: { onClick: () => void }) => <button type="button" onClick={onClick} className={`${BTN_GREEN} flex-[2]`}><Check size={19} aria-hidden="true" />Accepter</button>;
