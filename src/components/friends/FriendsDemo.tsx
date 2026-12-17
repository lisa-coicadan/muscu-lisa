// Onglet Amis en essai (version « Muscu DEV » seulement) : tout est inventé et rien n'est envoyé
// ni enregistré. Sert à juger les écrans avant de brancher les vrais comptes.
import { ReactNode, useState } from 'react';
import { Bell, ChevronLeft, Heart, MessageCircle, UserMinus, X } from 'lucide-react';
import SwipeBackScreen from '@/components/SwipeBackScreen';
import {
  groupTotals, lastActivityLabel, myChallenge, needsMotivation, rank, timeAgo, togglePin, type Ranked,
} from '@/lib/friends';
import { FIRST_FRIENDS, ME, PEOPLE, PERIODS, PINS, SESSION, type DemoExercise } from './demoFriends';

type View =
  | { name: 'session' } | { name: 'profile'; who: string } | { name: 'friendsOf'; who: string }
  | { name: 'requests' } | { name: 'friends' } | { name: 'week' } | { name: 'inbox' } | { name: 'pins' }
  | { name: 'account' };

const card = 'rounded-3xl bg-card border border-border/60';
const pill = 'min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform';
const PINK = `${pill} bg-primary text-primary-foreground`;
const GREY = `${pill} bg-foreground/10 text-foreground`;
const GREEN = `${pill} bg-success text-success-foreground`;
const RED = `${pill} bg-destructive/15 text-destructive`;
const h2 = 'mt-6 mb-2 px-1 text-lg font-bold text-foreground';
const small = 'text-[13px] text-muted-foreground';

const Avatar = ({ who, big }: { who: string; big?: boolean }) => (
  <span aria-hidden="true" className={`shrink-0 rounded-full grid place-items-center font-bold text-background ${PEOPLE[who]?.color ?? 'bg-primary'} ${big ? 'h-20 w-20 text-3xl' : 'h-11 w-11'}`}>
    {who[0]}
  </span>
);

const Row = ({ who, sub, children, onOpen }: { who: string; sub?: ReactNode; children?: ReactNode; onOpen?: () => void }) => (
  <div className="flex items-center gap-3 px-4 py-2.5 min-h-16">
    <button type="button" onClick={onOpen} disabled={!onOpen} className="flex flex-1 min-w-0 min-h-11 items-center gap-3 text-left">
      <Avatar who={who} />
      <span className="min-w-0">
        <b className="block text-foreground">{who}</b>
        {sub && <span className={`block ${small}`}>{sub}</span>}
      </span>
    </button>
    {children}
  </div>
);

const Stats = ({ items }: { items: [string, string][] }) => (
  <div className="mt-3 grid grid-cols-3 gap-2">
    {items.map(([v, l]) => (
      <div key={l}>
        <b className="block text-xl tabular-nums text-foreground">{v}</b>
        <span className="text-xs text-muted-foreground">{l}</span>
      </div>
    ))}
  </div>
);

// Une seule jauge : un morceau par séance faite, dans l'ordre ; le reste en transparence.
const Gauge = ({ r, big }: { r: Ranked; big?: boolean }) => (
  <div role="img" aria-label={`${r.name} : ${r.total} séances sur ${r.goal}`} className={`mt-2 flex gap-[2px] ${big ? 'h-4' : 'h-2.5'}`}>
    {r.done.map((t, i) => (
      <i key={i} className={`flex-1 rounded-sm ${t === 'm' ? 'bg-primary' : 'bg-accent-blue'}`} />
    ))}
    {Array.from({ length: r.missingMuscu }, (_, i) => <i key={`m${i}`} className="flex-1 rounded-sm border border-primary/35" />)}
    {Array.from({ length: r.missingCardio }, (_, i) => <i key={`c${i}`} className="flex-1 rounded-sm border border-accent-blue/35" />)}
  </div>
);

const Exercise = ({ ex, mine }: { ex: DemoExercise; mine: boolean }) => (
  <div>
    <div className="flex items-baseline justify-between gap-2">
      <span>
        <b className="text-foreground">{ex.name}</b>
        {ex.record && <span className="ml-2 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-bold text-success">★ Record</span>}
      </span>
      {mine && (ex.rpe || ex.e1rm) && (
        <span className="whitespace-nowrap text-xs text-muted-foreground">
          {ex.rpe && <span className="mr-2 font-semibold text-accent-blue">RPE {ex.rpe}</span>}
          {ex.e1rm && `1RM ${ex.e1rm} kg`}
        </span>
      )}
    </div>
    <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold">
      {ex.unilateral && <span className="rounded-full bg-accent-blue/15 px-2 py-0.5 text-accent-blue">Unilatéral</span>}
      <span className="ml-auto flex gap-1.5">
        {ex.method && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-primary">{ex.method}</span>}
        <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-muted-foreground">{ex.equipment}</span>
      </span>
    </div>
    {mine && ex.last && <p className={`mt-1 ${small}`}>Dernière fois : {ex.last}</p>}
    {ex.lines.map((l) => <p key={l} className="mt-1 text-left tabular-nums text-foreground">{l}</p>)}
    {ex.amrap && (
      <p className="mt-1 text-left tabular-nums text-foreground">
        <b className="text-success">{ex.amrap.reps}</b> {ex.amrap.rest} <span className={small}>· {ex.amrap.goal}</span>
      </p>
    )}
    {ex.pct !== undefined && (mine || ex.pct > 0) && (
      <p className={`mt-2 text-left text-xs font-semibold ${ex.pct > 0 ? 'text-success' : ex.pct < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
        {ex.pct > 0 ? '↗ +' : ex.pct < 0 ? '↘ ' : '= '}{ex.pct} % depuis la dernière séance
      </p>
    )}
  </div>
);

interface Note { id: number; who: string; text: string; at: number; kind: 'motivation' | 'reply'; answered?: boolean }

const FriendsDemo = ({ onAccount }: { onAccount: () => void }) => {
  const [stack, setStack] = useState<View[]>([]);
  const go = (v: View) => setStack((s) => [...s, v]);
  const back = () => setStack((s) => s.slice(0, -1));

  const [friends, setFriends] = useState(FIRST_FRIENDS);
  const [requests, setRequests] = useState(['Charlie']);
  const [sent, setSent] = useState<string[]>([]);
  const [alerts, setAlerts] = useState<string[]>([]);
  const [likes, setLikes] = useState<string[]>([]);
  const [pins, setPins] = useState([0, 1, 2]);
  const [query, setQuery] = useState('');
  const [mine, setMine] = useState(false);
  const [period, setPeriod] = useState<'week' | 'last' | 'month'>('week');
  const [comments, setComments] = useState(() => [{ who: 'Alix', text: 'Le développé couché monte bien !', at: Date.now() - 12 * 60000 }]);
  const [draft, setDraft] = useState('');
  const [inbox, setInbox] = useState<Note[]>(() => [
    { id: 1, who: 'Sam', text: 'Allez, on y va jeudi ?', at: Date.now() - 25 * 60000, kind: 'motivation' },
    { id: 2, who: 'Lou', text: 'Promis, demain j’y retourne.', at: Date.now() - 26 * 3600000, kind: 'reply' },
  ]);
  const [banner, setBanner] = useState(true);
  const [writing, setWriting] = useState<{ who: string; reply?: number } | null>(null);
  const [message, setMessage] = useState('');

  const motivate = (who: string, reply?: number) => { setMessage(''); setWriting({ who, reply }); };
  const send = () => {
    if (!message.trim() || !writing) return;
    if (writing.reply) {
      setInbox((list) => list.map((n) => (n.id === writing.reply ? { ...n, answered: true } : n)));
      setBanner(false);
    }
    setWriting(null);
  };

  const Motivate = ({ who }: { who: string }) => <button type="button" className={PINK} onClick={() => motivate(who)}>Motiver</button>;
  const Relation = ({ who }: { who: string }) => {
    if (who === ME) return null;
    if (friends.includes(who)) return <span className={small}>Amis ✓</span>;
    if (requests.includes(who)) {
      return <button type="button" className={GREEN} onClick={() => { setRequests((r) => r.filter((n) => n !== who)); setFriends((f) => [...f, who]); }}>Accepter</button>;
    }
    const asked = sent.includes(who);
    return (
      <button type="button" className={asked ? GREY : PINK} onClick={() => setSent((s) => (asked ? s.filter((n) => n !== who) : [...s, who]))}>
        {asked ? 'Demande envoyée' : 'Ajouter'}
      </button>
    );
  };

  const Like = ({ id, count }: { id: string; count: number }) => {
    const on = likes.includes(id);
    return (
      <button type="button" aria-label="J’aime" aria-pressed={on} onClick={() => setLikes((l) => (on ? l.filter((x) => x !== id) : [...l, id]))}
        className={on ? `${pill} bg-primary/20 text-primary` : GREY}>
        <Heart size={18} className={on ? 'fill-current animate-scale-in' : ''} />{count + (on ? 1 : 0)}
      </button>
    );
  };

  const NoteCard = ({ n, onClose }: { n: Note; onClose?: () => void }) => (
    <div className={`${card} p-4`}>
      <div className="flex items-center gap-3">
        <Avatar who={n.who} />
        <span className="flex-1">
          <b className="block text-foreground">{n.who} {n.kind === 'reply' ? 't’a répondu' : 'te motive'}</b>
          <span className={small}>{timeAgo(n.at)}</span>
        </span>
      </div>
      <p className="mt-2 text-foreground">« {n.text} »</p>
      <div className="mt-3 flex gap-2">
        {n.kind === 'motivation' && (n.answered
          ? <span className={`${small} self-center`}>Réponse envoyée ✓</span>
          : <button type="button" className={`${PINK} flex-1`} onClick={() => motivate(n.who, n.id)}>Répondre</button>)}
        {onClose && <button type="button" className={GREY} onClick={onClose}>Fermer</button>}
      </div>
    </div>
  );

  const top3 = rank(PERIODS.week).slice(0, 3);
  const challenge = myChallenge(PERIODS.week, ME);

  const feed = (
    <div className="px-4 pt-screen pb-28 max-w-lg mx-auto">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-3xl font-bold text-foreground">Amis</h1>
        <button type="button" aria-label="Messages de motivation" onClick={() => go({ name: 'inbox' })} className={`${GREY} relative w-11 !px-0`}>
          <Bell size={20} />
          {banner && <span aria-hidden="true" className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-primary" />}
        </button>
        <button type="button" className={GREY} onClick={() => go({ name: 'account' })}>Mon compte</button>
      </div>
      {requests.length > 0 && (
        <button type="button" className={`${GREY} mt-2 w-full`} onClick={() => go({ name: 'requests' })}>
          Demandes d’ami
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary text-[11px] text-primary-foreground">{requests.length}</span>
        </button>
      )}
      <p className={`mt-3 text-center ${small}`}>Essai : ces personnes et leurs séances sont inventées.</p>

      {banner && inbox[0] && <div className="mt-3"><NoteCard n={inbox[0]} onClose={() => setBanner(false)} /></div>}

      <button type="button" onClick={() => go({ name: 'week' })} className={`${card} mt-3 w-full p-4 text-left`}>
        <span className="block text-lg font-bold text-foreground">Classement de la semaine</span>
        <span className="mt-3 flex justify-center gap-6">
          {top3.map((r, i) => (
            <span key={r.name} className="flex flex-col items-center gap-1 text-xs font-bold text-foreground">
              <Avatar who={r.name} />{i + 1}. {r.name}
            </span>
          ))}
        </span>
        <span className="mt-3 block text-center text-sm text-muted-foreground">{challenge.title} {challenge.detail}</span>
        <span className="mt-3 flex min-h-11 items-center justify-center rounded-2xl bg-foreground font-bold text-background">Voir qui mène ›</span>
      </button>

      <div className={`${card} mt-3 p-4`}>
        <Row who="Sam" sub="Aujourd’hui à 18:42" onOpen={() => go({ name: 'profile', who: 'Sam' })} />
        <button type="button" onClick={() => go({ name: 'session' })} className="w-full text-left">
          <b className="block text-lg text-foreground">Full body · force</b>
          <span className="text-foreground">Enfin les 80 au couché</span>
          <Stats items={[['58 min', 'durée'], ['9', 'exercices'], ['264', 'répétitions']]} />
          <span className="mt-3 block text-sm font-semibold text-success">★ Record au développé couché</span>
        </button>
        <div className="mt-3 flex gap-2">
          <Like id="sam" count={3} />
          <button type="button" className={GREY} aria-label="Commentaires" onClick={() => go({ name: 'session' })}><MessageCircle size={18} />{comments.length}</button>
        </div>
      </div>

      <div className={`${card} mt-3 p-4`}>
        <Row who="Noa" sub="Hier · course" onOpen={() => go({ name: 'profile', who: 'Noa' })} />
        <b className="block text-lg text-foreground">Footing du soir</b>
        <Stats items={[['5,2 km', 'distance'], ['31 min', 'durée'], ['5:58', 'min/km']]} />
        <div className="mt-3"><Like id="noa" count={2} /></div>
      </div>
    </div>
  );

  const screen = (view: View): ReactNode => {
    switch (view.name) {
      case 'session':
        return (
          <>
            <div className="-mx-4"><Row who="Sam" sub="Aujourd’hui à 18:42" onOpen={() => go({ name: 'profile', who: 'Sam' })} /></div>
            <h1 className="mt-2 text-3xl font-bold text-foreground">Full body</h1>
            <p className="mt-1 text-foreground">Enfin les 80 au couché</p>
            <div className="mt-3 flex rounded-2xl bg-foreground/10 p-1">
              {[['Vu par les amis', false], ['Vu par moi', true]].map(([label, value]) => (
                <button key={String(label)} type="button" aria-pressed={mine === value} onClick={() => setMine(value as boolean)}
                  className={`min-h-11 flex-1 rounded-xl text-sm font-semibold ${mine === value ? 'bg-foreground/15 text-foreground' : 'text-muted-foreground'}`}>{label}</button>
              ))}
            </div>
            <Stats items={[['58 min', 'durée'], ['264', 'répétitions'], ['10 848 kg', 'soulevés']]} />
            <p className={`${card} mt-3 whitespace-nowrap px-3 py-3 text-[13px] font-semibold text-success`}>
              ↗ Meilleure · Volume +6 % · 1RM moy. +2 %
            </p>
            {mine && <div className={`${card} mt-2 p-3 ${small}`}><p>Forme du jour : fatigue, mal dormi</p><p>Ma note : épaule un peu raide</p></div>}
            {SESSION.map((block) => (
              <div key={block.items[0].name} className={`${card} mt-2 p-4 ${block.superset ? '!border-primary/45' : ''}`}>
                {block.superset && <p className="mb-2 text-[10px] font-bold tracking-wider text-primary">SUPERSET</p>}
                {block.items.map((ex, i) => (
                  <div key={ex.name} className={i ? 'mt-3 border-t border-primary/20 pt-3' : ''}><Exercise ex={ex} mine={mine} /></div>
                ))}
              </div>
            ))}
            <div className="mt-3"><Like id="sam" count={3} /></div>
            <h2 className={h2}>Commentaires</h2>
            <p className={`px-1 ${small}`}>Visibles par tous les amis de Sam</p>
            <div className={`${card} mt-2 divide-y divide-border/60`}>
              {comments.map((c) => (
                <div key={c.at} className="flex items-center gap-3 px-4 py-2.5 animate-slide-up">
                  <Avatar who={c.who} />
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2"><b className="text-foreground">{c.who}</b><span className={small}>{timeAgo(c.at)}</span></span>
                    <span className="break-words text-foreground">{c.text}</span>
                  </span>
                </div>
              ))}
            </div>
            <form className="mt-2 flex gap-2" onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              setComments((c) => [...c, { who: ME, text: draft.trim(), at: Date.now() }]);
              setDraft('');
            }}>
              <input aria-label="Commentaire" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Écrire un commentaire" className="min-h-11 min-w-0 flex-1 rounded-2xl bg-foreground/10 px-4 text-base text-foreground" />
              <button type="submit" className={PINK}>Envoyer</button>
            </form>
          </>
        );
      case 'profile': {
        const who = view.who;
        const friend = friends.includes(who);
        return (
          <>
            <div className={`${card} flex flex-col items-center gap-2 p-5`}>
              <Avatar who={who} big />
              <h1 className="text-3xl font-bold text-foreground">{who}</h1>
              {friend
                ? <><p className={small}>Sur l’app depuis mars 2026</p><button type="button" className={GREY} onClick={() => go({ name: 'friendsOf', who })}>{PEOPLE[who].friends} amis ›</button></>
                : <p className={small}>{PEOPLE[who].friends} amis</p>}
            </div>
            {!friend && <><div className="mt-3 flex justify-center"><Relation who={who} /></div><p className={`mt-3 text-center ${small}`}>Ses séances apparaîtront quand vous serez amis.</p></>}
            {friend && (
              <>
                <div className={`${card} mt-3 flex items-center gap-3 p-4`}>
                  <Bell size={20} className="shrink-0 text-accent-blue" aria-hidden="true" />
                  <span className="flex-1"><b className="block text-foreground">Notifications de ses séances</b><span className={small}>Être averti quand {who} fait une séance</span></span>
                  <button type="button" role="switch" aria-checked={alerts.includes(who)} aria-label={`Notifications des séances de ${who}`}
                    onClick={() => setAlerts((a) => (a.includes(who) ? a.filter((n) => n !== who) : [...a, who]))} className="flex min-h-11 items-center">
                    <span className={`flex h-8 w-13 min-w-[52px] items-center rounded-full p-0.5 ${alerts.includes(who) ? 'justify-end bg-success' : 'justify-start bg-foreground/15'}`}><span className="h-7 w-7 rounded-full bg-foreground" /></span>
                  </button>
                </div>
                <div className={`${card} mt-3 px-4 pb-4 pt-1`}><Stats items={[['127', 'séances'], ['412 t', 'soulevées'], ['86 km', 'courus']]} /></div>
                <button type="button" className={`${PINK} mt-3 w-full`} onClick={() => motivate(who)}>Motiver</button>
                <h2 className={h2}>Épinglé</h2>
                <div className={`${card} divide-y divide-border/60 px-4`}>
                  {pins.map((i) => (
                    <div key={PINS[i][0]} className="flex justify-between gap-3 py-3"><span className="text-foreground">{PINS[i][0]}</span><b className={`text-right ${PINS[i][2] ? 'text-success' : 'text-foreground'}`}>{PINS[i][1]}</b></div>
                  ))}
                </div>
                <h2 className={h2}>Séances</h2>
                <div className={`${card} divide-y divide-border/60`}>
                  {[['Full body', 'aujourd’hui'], ['Jambes', 'dimanche'], ['Footing', 'vendredi']].map(([a, b]) => (
                    <button key={a} type="button" onClick={() => go({ name: 'session' })} className="flex min-h-14 w-full items-center justify-between px-4 text-left"><b className="text-foreground">{a}</b><span className={small}>{b} ›</span></button>
                  ))}
                </div>
                <button type="button" className="mx-auto mt-4 flex min-h-11 items-center gap-2 font-semibold text-destructive"
                  onClick={() => { setFriends((f) => f.filter((n) => n !== who)); back(); }}>
                  <UserMinus size={20} />Retirer de mes amis
                </button>
              </>
            )}
          </>
        );
      }
      case 'friendsOf':
        return (
          <>
            <h1 className="mb-3 text-3xl font-bold text-foreground">Amis de {view.who}</h1>
            <div className={`${card} divide-y divide-border/60`}>
              {[ME, ...Object.keys(PEOPLE).filter((n) => n !== ME && n !== view.who)].map((n) => (
                <Row key={n} who={n} onOpen={n === ME ? undefined : () => go({ name: 'profile', who: n })}><Relation who={n} /></Row>
              ))}
            </div>
          </>
        );
      case 'requests':
        return (
          <>
            <h1 className="mb-3 text-3xl font-bold text-foreground">Demandes d’ami</h1>
            {requests.length === 0 && <p className={small}>Aucune demande en attente.</p>}
            {requests.map((n) => (
              <div key={n} className={card}>
                <Row who={n} sub="veut devenir ton ami" onOpen={() => go({ name: 'profile', who: n })}>
                  <button type="button" aria-label={`Refuser ${n}`} className={`${RED} w-11 !px-0`} onClick={() => setRequests((r) => r.filter((x) => x !== n))}><X size={18} /></button>
                  <Relation who={n} />
                </Row>
              </div>
            ))}
          </>
        );
      case 'friends': {
        const others = Object.keys(PEOPLE).filter((n) => n !== ME && !friends.includes(n) && !requests.includes(n));
        return (
          <>
            <h1 className="mb-3 text-3xl font-bold text-foreground">Mes amis</h1>
            <div className={`${card} divide-y divide-border/60`}>
              {friends.map((n) => (
                <Row key={n} who={n} sub={`Dernière activité : ${lastActivityLabel(PEOPLE[n].days)}`} onOpen={() => go({ name: 'profile', who: n })}>
                  {needsMotivation(PEOPLE[n].days) && <Motivate who={n} />}
                </Row>
              ))}
            </div>
            <h2 className={h2}>Tous les utilisateurs</h2>
            <input aria-label="Rechercher" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher" className="min-h-11 w-full rounded-2xl bg-foreground/10 px-4 text-base text-foreground" />
            <div className={`${card} mt-2 divide-y divide-border/60`}>
              {others.filter((n) => n.toLowerCase().includes(query.toLowerCase())).map((n) => (
                <Row key={n} who={n} onOpen={() => go({ name: 'profile', who: n })}><Relation who={n} /></Row>
              ))}
            </div>
          </>
        );
      }
      case 'week': {
        const ranked = rank(PERIODS[period]);
        const group = groupTotals(ranked);
        const whole: Ranked = {
          name: 'Le groupe', muscuGoal: 0, cardioGoal: 0, muscu: 0, cardio: 0, reached: group.missing === 0, total: group.done, goal: group.goal,
          done: ranked.flatMap((r) => r.done.slice(0, r.goal - r.missingMuscu - r.missingCardio)).sort().reverse(),
          missingMuscu: ranked.reduce((n, r) => n + r.missingMuscu, 0), missingCardio: ranked.reduce((n, r) => n + r.missingCardio, 0),
        };
        return (
          <>
            <h1 className="text-3xl font-bold text-foreground">Classement</h1>
            <div className="mt-3 flex rounded-2xl bg-foreground/10 p-1">
              {([['week', 'Cette semaine'], ['last', 'Semaine dernière'], ['month', 'Ce mois']] as const).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={period === key} onClick={() => setPeriod(key)}
                  className={`min-h-11 flex-1 rounded-xl text-[13px] font-semibold ${period === key ? 'bg-foreground/15 text-foreground' : 'text-muted-foreground'}`}>{label}</button>
              ))}
            </div>
            <div className={`${card} mt-3 p-4`}>
              {period === 'last' ? (
                <><p className={small}>Semaine dernière</p><p className="text-2xl font-bold text-foreground">{ranked[0].name} a gagné</p></>
              ) : (
                <><p className={small}>Ta place : {myChallenge(PERIODS[period], ME).place} · {period === 'week' ? '3 j restants' : '14 j restants'}</p>
                  <p className="text-2xl font-bold leading-tight text-foreground">{myChallenge(PERIODS[period], ME).title}</p>
                  <p className="text-foreground">{myChallenge(PERIODS[period], ME).detail}</p></>
              )}
            </div>
            <ol className={`${card} mt-3 divide-y divide-border/60 overflow-hidden`}>
              {ranked.map((r, i) => (
                <li key={r.name} className={`flex items-center gap-3 px-3 py-3 ${r.name === ME ? 'bg-foreground/10' : ''}`}>
                  <span className="w-5 shrink-0 text-center text-lg font-bold text-muted-foreground">{i + 1}</span>
                  <Avatar who={r.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-2"><b className="text-foreground">{r.name}</b><span className={small}>{r.reached && '✓ '}{r.total}/{r.goal}</span></div>
                    <Gauge r={r} />
                  </div>
                  {period === 'week' && !r.reached && r.name !== ME && <Motivate who={r.name} />}
                </li>
              ))}
            </ol>
            <h2 className={h2}>Objectif de groupe</h2>
            <div className={`${card} p-4`}>
              <p className="flex justify-between text-foreground"><span><b className="text-2xl">{group.done}</b> <span className={small}>sur {group.goal} séances</span></span><span className={small}>{group.missing ? `il en manque ${group.missing}` : 'réussi'}</span></p>
              <Gauge r={whole} big />
            </div>
            {group.lagging.length > 0 && (
              <>
                <h2 className={h2}>{period === 'last' ? 'Qui a fait perdre le groupe' : 'Qui fait perdre le groupe'}</h2>
                <div className={`${card} divide-y divide-border/60`}>
                  {group.lagging.map((l) => (
                    <Row key={l.name} who={l.name} sub={`il ${period === 'last' ? 'a manqué' : 'manque'} ${l.missing} séance${l.missing > 1 ? 's' : ''}`}>
                      {period === 'week' && l.name !== ME && <Motivate who={l.name} />}
                    </Row>
                  ))}
                </div>
              </>
            )}
          </>
        );
      }
      case 'inbox':
        return (
          <>
            <h1 className="mb-3 text-3xl font-bold text-foreground">Motivations</h1>
            <div className="space-y-2">{inbox.map((n) => <NoteCard key={n.id} n={n} />)}</div>
          </>
        );
      case 'pins':
        return (
          <>
            <h1 className="text-3xl font-bold text-foreground">Mes épingles</h1>
            <p className={small}>Choisis-en 3 · {pins.length} sur 3</p>
            <div className={`${card} mt-3 divide-y divide-border/60`}>
              {PINS.map(([title, value, record], i) => (
                <button key={title} type="button" aria-pressed={pins.includes(i)} onClick={() => setPins((p) => togglePin(p, i))} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left">
                  <span className="flex-1"><b className="block text-foreground">{title}</b><span className={record ? 'text-[13px] text-success' : small}>{value}</span></span>
                  <span className={`text-xl font-bold ${pins.includes(i) ? 'text-success' : 'text-muted-foreground'}`}>{pins.includes(i) ? '✓' : '+'}</span>
                </button>
              ))}
            </div>
          </>
        );
      case 'account':
        return (
          <>
            <h1 className="mb-3 text-3xl font-bold text-foreground">Mon compte</h1>
            <button type="button" onClick={() => go({ name: 'friends' })} className={`${card} w-full p-5 text-left`}>
              <span className="flex justify-between text-2xl font-bold text-foreground"><span>Mes amis</span><span>{friends.length} ›</span></span>
              <span className="mt-3 flex -space-x-2">{friends.slice(0, 6).map((n) => <Avatar key={n} who={n} />)}</span>
            </button>
            <div className={`${card} mt-3 divide-y divide-border/60`}>
              <button type="button" onClick={() => go({ name: 'pins' })} className="flex min-h-14 w-full items-center justify-between px-4 text-left"><b className="text-foreground">Mes épingles</b><span className={small}>{pins.length} ›</span></button>
              <button type="button" onClick={onAccount} className="flex min-h-14 w-full items-center justify-between px-4 text-left"><b className="text-foreground">Mes données et mon compte réel</b><span className={small}>›</span></button>
            </div>
          </>
        );
    }
  };

  const view = stack[stack.length - 1];
  return (
    <>
      {feed}
      {view && (
        <SwipeBackScreen key={`${stack.length}-${view.name}`} fixed onClose={back}
          className="fixed inset-0 z-40 overflow-y-auto bg-background px-4 pt-screen pb-24 animate-slide-up">
          <div className="max-w-lg mx-auto">
            <button type="button" aria-label="Retour" onClick={back} className="touch-target -ml-2 mb-1 p-2 text-muted-foreground"><ChevronLeft size={22} /></button>
            {screen(view)}
          </div>
        </SwipeBackScreen>
      )}
      {writing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6 animate-fade-in" onClick={() => setWriting(null)}>
          <div role="dialog" aria-modal="true" aria-label={`${writing.reply ? 'Répondre à' : 'Motiver'} ${writing.who}`} className="popup-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="popup-title">{writing.reply ? 'Répondre à' : 'Motiver'} {writing.who}</h3>
            <p className="popup-text">{writing.reply ? 'Une seule réponse, envoyée en notification' : `Dernière activité : ${lastActivityLabel(PEOPLE[writing.who].days)}`}</p>
            <textarea aria-label="Ton message" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Écris ton message" className="mt-3 w-full rounded-2xl bg-foreground/10 p-3 text-base text-foreground" />
            <div className="popup-actions">
              <button type="button" className="popup-main bg-primary text-primary-foreground disabled:opacity-40" disabled={!message.trim()} onClick={send}>Envoyer</button>
              <button type="button" className="popup-quiet" onClick={() => setWriting(null)}>Annuler</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default FriendsDemo;
