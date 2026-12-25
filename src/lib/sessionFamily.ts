// Reconnaît le type d'une séance d'après son nom (« Push force », « Séance poussée 1 », « pecs
// épaules triceps » = push), puis range les séances d'un même type sur une même ligne, d'un
// programme à l'autre.
import type { AppData, SessionLog } from './types';
import { resolveProgramName } from './types';
import { isFreeSession } from './freeSession';
import { computeSessionTonnage, resolveBodyWeightAtDate } from './tonnage';
import { resolveSetVariant, resolveSetVariantName, splitEquipmentVariant } from './exerciseNormalize';
import { FORCE_ELIGIBLE_MOVEMENTS } from './strengthStandards';
import { RpeTone, rpeTone } from './exerciseProgress';
import { FEELINGS } from './feeling';
import { inPeriod, Period } from './statsPage';

const plain = (name: string) => name.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/([a-z])(\d)/g, '$1 $2').replace(/[^a-z0-9]+/g, ' ').trim();

// Des noms d'exercices ou de zones qui contiennent un mot de type sans en être un.
const NOT_A_TYPE = /\b(?:back|front) squats?\b|\b(?:leg|chest|push|shoulder) press\b|\bleg (?:curls?|extensions?)\b|\b(?:push|pull|chin) ?ups?\b|\bpull ?(?:over|down)s?\b|\bpush jerk\b|\btirages? (?:vertical|horizontal|poulie|menton|buste|poitrine|haltere|barre|serre|large|prise|assis|nuque)\w*\b|\bcurls? \w+\b/g;

const WORDS: [string, RegExp][] = [
  ['full', /^(?:fullbody|fullbodies|fb)$/],
  ['push', /^(?:push|pushs|pushes|pushing|pushday|pousse|pousser|poussee|poussees)$/],
  ['pull', /^(?:pull|pulls|pulling|pullday|tirer|tire|tirage|tirages)$/],
  ['legs', /^(?:legs?|legday|jambes?)$/],
  ['upper', /^(?:uppers?|upperbody|haut)$/],
  ['lower', /^(?:lowers?|lowerbody|bas)$/],
  ['fesses', /^(?:fesses?|fessiers?|glutes?|gluteus|booty|ischios?|ischiojambiers?|hamstrings?|hams?)$/],
  ['cuisses', /^(?:cuisses?|quadriceps|quadris?|quads?|thighs?)$/],
  ['epaules', /^(?:epaules?|shoulders?|deltos?|deltoides?|delts?)$/],
  ['bras', /^(?:bras|arms?)$/],
  ['biceps', /^(?:biceps?|bis?)$/],
  ['triceps', /^(?:triceps?|tris?)$/],
  ['pecs', /^(?:pecs?|pectoral|pectoraux|chest|poitrine|torse)$/],
  ['dos', /^(?:dos|backs?|dorsaux|dorsal|lats?)$/],
];
const FILLER = /^(?:seances?|sceances?|entrainements?|workouts?|sessions?|jours?|days?|body|corps|du|de|des|la|le|les|et|and|the)$/;

const normalize = (name: string) => plain(name)
  .replace(/\b(?:parties?|trains?|membres?|corps) (?:hautes?|superieure?s?)\b/g, 'upper')
  .replace(/\b(?:parties?|trains?|membres?|corps) (?:basses?|inferieure?s?)\b/g, 'lower')
  .replace(/\b(?:chaine posterieure|posterior chain)\b/g, 'fesses')
  .replace(/\bavant bras\b/g, 'bras')
  .replace(/\b(?:arrieres?|avant|rear|front) (?:d )?(?=epaules?\b|delt|shoulders?\b)/g, '')
  .replace(/\bfull bod(?:y|ies)\b|\b(?:corps|total) (?:entier|complet|body)\b/g, 'fullbody')
  .replace(/\bischios? jambiers?\b/g, 'ischios')
  .replace(/\b(?:haut|bas|milieu) (?:du |des |de la )?(?=(?:dos|pecs?|pectoraux|poitrine)\b)/g, '')
  .replace(/\b(push|pull|legs?|upper|lower)([a-d])\b/g, (all, word: string, letter: string) => `${word} ${letter}`)
  .replace(NOT_A_TYPE, ' ');

// « a lourd » et « a » : la même séance A.
const letterOf = (variant: string) => variant.split(' ').find(t => /^[a-d]$/.test(t));

const has = (set: Set<string>, ...words: string[]) => words.every(w => set.has(w));

/** Le type (`family`) et ce qui distingue deux séances du même type (`variant` : « a », « force »…). */
export function sessionFamily(name: string): { family: string; variant: string } {
  const found = new Set<string>();
  const rest: string[] = [];
  normalize(name).split(' ').filter(Boolean).forEach(token => {
    const word = WORDS.find(([, re]) => re.test(token));
    if (word) found.add(word[0]);
    else if (!FILLER.test(token)) rest.push(token);
  });
  const variant = rest.map(t => ({ 1: 'a', 2: 'b', 3: 'c', 4: 'd' }[t] ?? t)).join(' ');
  if (has(found, 'biceps', 'triceps')) found.add('bras');
  if (found.has('bras')) { found.delete('biceps'); found.delete('triceps'); }

  // Un type dit en toutes lettres l'emporte sur les muscles qui le détaillent : « Push (pecs, épaules) ».
  const main = ['full', 'push', 'pull', 'legs', 'upper', 'lower'].filter(w => found.has(w));
  const low = ['fesses', 'cuisses'].filter(w => found.has(w));
  const high = ['epaules', 'bras', 'biceps', 'triceps', 'pecs', 'dos'].filter(w => found.has(w));
  let family: string | null = null;
  if (main.length === 1) {
    const [m] = main;
    const isLow = m === 'legs' || m === 'lower';
    if (isLow && high.length) family = null;
    else if (m !== 'full' && !isLow && low.length) family = null;
    // « Lower fessiers », « Jambes quadri » : la précision désigne la séance.
    // Sauf « Legs A (quadri) » et « Legs B (fessiers) » : la lettre dit que ce sont deux Legs.
    else family = isLow && low.length === 1 && !letterOf(variant) ? low[0] : m;
  } else if (main.length === 2 && found.has('upper') && !low.length && (found.has('push') || found.has('pull'))) {
    family = found.has('push') ? 'push' : 'pull';
  } else if (main.length === 2 && has(found, 'legs', 'lower') && !high.length) {
    family = 'lower';
  } else if (!main.length && low.length && !high.length) {
    family = low.length === 2 ? 'legs' : low[0];
  } else if (!main.length && high.length && !low.length) {
    const only = (...allowed: string[]) => high.every(w => allowed.includes(w));
    if (has(found, 'pecs', 'dos')) family = high.length === 2 ? 'pecs-dos' : 'upper';
    else if (found.has('pecs') && high.length > 1 && only('pecs', 'epaules', 'triceps')) family = 'push';
    else if (found.has('dos') && (found.has('biceps') || found.has('bras')) && only('dos', 'biceps', 'bras', 'epaules')) family = 'pull';
    else if (found.has('epaules') && high.length === 2 && only('epaules', 'bras', 'biceps', 'triceps')) family = 'epaules-bras';
    else family = high.join('+');
  }
  // Type inconnu ou mélange (« Push pull ») : le nom garde sa propre ligne.
  return family ? { family, variant } : { family: `=${plain(name).replace(/s$/, '')}`, variant: '' };
}

/** Un exercice face à la moyenne de ses 3 dernières fois dans ce type de séance, en kg. */
export type ExerciseChange = { name: string; now: number; usual: number; /** Combien de fois avant, 3 au plus. */ times: number };
export type SessionPoint = {
  sessionId: string; date: string; tonnage: number; typeName: string; programName?: string;
  /** Première séance de la ligne dans un nouveau programme. */
  newProgram: boolean;
  /** Écart avec l'habitude en %, sur les exercices déjà faits. null : rien à comparer. */
  change: number | null;
  exercises: ExerciseChange[];
  /** Exercices jamais faits avant dans ce type de séance : pas comparés. */
  firstTimes: string[];
  startTime?: number;
  /** Kg soulevés par exercice. */
  lifts: { id: string; kg: number }[];
};
export type SessionLine = { key: string; label: string; points: SessionPoint[] };

type Row = { s: SessionLog; name: string; id: string; variant: string; program: string; programName?: string };

// Un grand mouvement noté sans matériel, puis « barre » : le même exercice (comme `equipmentChanges`).
const exerciseId = (x: SessionLog['sets'][number]) => {
  const { base } = splitEquipmentVariant(x.exerciseName);
  const bare = !resolveSetVariant(x).equipmentLabel && FORCE_ELIGIBLE_MOVEMENTS.some(m => m === base);
  return resolveSetVariantName(bare ? { ...x, equipment: 'barre' } : x);
};

// Les exercices d'une séance : regroupés par variante (barre, machine…), nommés comme elle les écrit.
const exerciseTonnages = (s: SessionLog, bodyWeight: number | undefined) => {
  const byName = new Map<string, { name: string; sets: SessionLog['sets'] }>();
  s.sets.forEach(x => {
    const id = exerciseId(x);
    byName.set(id, { name: x.exerciseName.trim(), sets: [...(byName.get(id)?.sets ?? []), x] });
  });
  return [...byName].map(([id, e]) => ({ id, name: e.name, kg: computeSessionTonnage(e.sets, bodyWeight) })).filter(e => e.kg > 0);
};

const USUAL_TIMES = 3;
// Des mots qui disent comment on s'entraîne, pas quoi.
const VAGUE = /^(?:force|volume|lourde?|legere?|hypertrophie|intense|rapide|semaine|maison|salle|new|nouveau|nouvelle)$/;

// Chaque séance face à l'habitude, sur les mêmes exercices : le total seul dépend surtout de ceux
// qu'on a eu le temps de faire (un hip thrust sauté = 5 t de moins).
function compareToUsual(sessions: SessionLog[], bodyWeightAt: (date: string) => number | undefined) {
  const past = new Map<string, number[]>();
  return sessions.map(s => {
    const exercises: ExerciseChange[] = [];
    const firstTimes: string[] = [];
    const lifts = exerciseTonnages(s, bodyWeightAt(s.date));
    lifts.forEach(({ id, name, kg }) => {
      const times = past.get(id) ?? [];
      if (times.length) {
        const recent = times.slice(-USUAL_TIMES);
        exercises.push({ name, now: kg, usual: recent.reduce((a, b) => a + b, 0) / recent.length, times: recent.length });
      } else firstTimes.push(name);
      past.set(id, [...times, kg]);
    });
    const now = exercises.reduce((a, e) => a + e.now, 0), usual = exercises.reduce((a, e) => a + e.usual, 0);
    return { exercises, firstTimes, lifts: lifts.map(({ id, kg }) => ({ id, kg })), change: usual > 0 ? Math.round((now / usual - 1) * 100) : null };
  });
}

// Anciennes « jambes » quand le programme en cours sépare cuisses et fesses : chaque nom rejoint
// celle qui lui ressemble, par un mot commun (« squat ») ou par ses exercices.
function joinOldLegs(families: Map<string, Row[]>, active: string | null | undefined) {
  const inProgram = (family: string, program: string) => (families.get(family) ?? []).filter(r => r.program === program);
  const all = [...families.values()].flat().sort((a, b) => b.s.date.localeCompare(a.s.date));
  const now = active && all.some(r => r.program === active) ? active : all[0]?.program;
  if (!now || inProgram('legs', now).length || inProgram('lower', now).length) return;
  // Le programme le plus récent qui sépare les deux : un nouveau programme à peine commencé ne défait rien.
  const current = [...new Set(all.map(r => r.program))].find(p => inProgram('cuisses', p).length && inProgram('fesses', p).length);
  if (!current) return;
  const targets = ['cuisses', 'fesses'].map(family => ({ family, rows: inProgram(family, current) }));

  // Part des séances où chaque exercice apparaît.
  const profile = (rows: Row[]) => {
    const seen = new Map<string, number>();
    rows.forEach(r => new Set(r.s.sets.filter(x => x.completed && !x.isWarmup).map(exerciseId))
      .forEach(id => seen.set(id, (seen.get(id) ?? 0) + 1 / rows.length)));
    return seen;
  };
  const likeness = (a: Map<string, number>, b: Map<string, number>) => {
    const norm = (m: Map<string, number>) => Math.sqrt([...m.values()].reduce((t, v) => t + v * v, 0));
    const dot = [...a].reduce((t, [id, v]) => t + v * (b.get(id) ?? 0), 0);
    return dot / (norm(a) * norm(b) || 1);
  };
  const words = (rows: Row[]) => new Set(rows.flatMap(r => r.variant.split(' ')).filter(w => w.length > 1 && !VAGUE.test(w)));
  ['legs', 'lower'].forEach(family => {
    const byName = new Map<string, Row[]>();
    (families.get(family) ?? []).forEach(r => byName.set(r.id, [...(byName.get(r.id) ?? []), r]));
    byName.forEach((rows, id) => {
      const own = words(rows), mine = profile(rows);
      const named = targets.filter(t => [...words(t.rows)].some(w => own.has(w)));
      const scored = targets.map(t => ({ ...t, score: likeness(mine, profile(t.rows)) })).sort((a, b) => b.score - a.score);
      const target = named.length === 1 ? named[0] : scored[0].score >= 0.3 && scored[0].score > scored[1].score ? scored[0] : null;
      if (!target) return;
      families.set(family, families.get(family)!.filter(r => r.id !== id));
      families.set(target.family, [...families.get(target.family)!, ...rows].sort((a, b) => a.s.date.localeCompare(b.s.date) || (a.s.startTime ?? 0) - (b.s.startTime ?? 0)));
    });
    if (!families.get(family)?.length) families.delete(family);
  });
}

/**
 * Une ligne par type de séance. Si le programme en cours a plusieurs séances d'un même type (Push A,
 * Push B), chacune a la sienne et reprend les anciennes Push : A suit A et B suit B quand l'ancien
 * programme les séparait aussi. Une ancienne séance peut donc être sur deux lignes : ne jamais
 * additionner les lignes entre elles. Sans deload, test de max ni séance libre.
 */
export function sessionLines(data: AppData): SessionLine[] {
  const types = new Map(data.workoutTypes.map(t => [t.id, t]));
  const families = new Map<string, Row[]>();
  [...data.sessions].filter(s => s.date && !isFreeSession(s)).sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? 0) - (b.startTime ?? 0)).forEach(s => {
    const type = types.get(s.workoutTypeId);
    const name = type?.name ?? s.workoutTypeName ?? '';
    const { family, variant } = sessionFamily(name);
    const programName = resolveProgramName(s, data);
    const row = { s, name, id: plain(name), variant, programName, program: s.programId ?? type?.programId ?? data.programs?.find(p => p.name === programName)?.id ?? programName ?? '' };
    families.set(family, [...(families.get(family) ?? []), row]);
  });

  joinOldLegs(families, data.activeProgramId);

  const bodyWeightAt = (date: string) => resolveBodyWeightAtDate(data.bodyWeightLogs, date);
  const lines: SessionLine[] = [];
  families.forEach((rows, family) => {
    // Le programme actif s'il a déjà une séance de ce type, sinon celui de la dernière.
    const current = rows.some(r => r.program === data.activeProgramId) ? data.activeProgramId! : rows[rows.length - 1].program;
    // Les séances que le programme en cours propose encore ; à défaut, celles qu'on y a faites.
    const live = data.workoutTypes.filter(t => !t.hidden && (t.programId ?? '') === current && sessionFamily(t.name).family === family).map(t => t.name);
    const names = live.length ? live : rows.filter(r => r.program === current).map(r => r.name);
    const heads = [...new Map(names.map(n => [plain(n), { id: plain(n), label: n, variant: sessionFamily(n).variant }])).values()];
    const matches = (r: Row) => heads.filter(h => h.id === r.id);
    const follows = (r: Row) => {
      const same = matches(r);
      if (same.length) return same;
      const exact = heads.filter(h => h.variant && h.variant === r.variant);
      const letter = letterOf(r.variant);
      return exact.length || !letter ? exact : heads.filter(h => letterOf(h.variant) === letter);
    };
    const buckets = new Map<string, { label: string; rows: Row[] }>(heads.map(h => [h.id, { label: h.label, rows: [] }]));
    rows.forEach(r => {
      const siblings = rows.filter(x => x.program === r.program);
      const split = new Set(siblings.map(x => x.id)).size > 1;
      const own = r.program === current ? matches(r) : split ? follows(r) : [];
      const alone = r.program === current ? !!r.variant : split && siblings.some(x => follows(x).length > 0);
      if (own.length) own.forEach(h => buckets.get(h.id)!.rows.push(r));
      else if (alone) {
        // Une Push C sans suite dans le programme en cours reste à part plutôt que de brouiller A et B.
        const id = `${r.variant || r.id}*`;
        const b = buckets.get(id) ?? { label: r.name, rows: [] };
        b.label = r.name;
        b.rows.push(r);
        buckets.set(id, b);
      } else heads.forEach(h => buckets.get(h.id)!.rows.push(r));
    });
    buckets.forEach((b, id) => {
      const kept = b.rows.filter(r => !r.s.isDeload && !r.s.sets.some(x => x.isTestMax));
      const lifted = kept.map(r => ({ r, tonnage: computeSessionTonnage(r.s.sets, bodyWeightAt(r.s.date)) })).filter(p => p.tonnage > 0);
      const compared = compareToUsual(lifted.map(p => p.r.s), bodyWeightAt);
      const points = lifted.map(({ r, tonnage }, i, done) => ({
        ...compared[i],
        sessionId: r.s.id, date: r.s.date, startTime: r.s.startTime, typeName: r.name, programName: r.programName,
        tonnage,
        newProgram: i > 0 && !!r.program && !!done[i - 1].r.program && r.program !== done[i - 1].r.program,
      }));
      if (points.length) lines.push({ key: `${family}|${id}`, label: b.label, points });
    });
  });
  // Le dernier pratiqué d'abord, à l'heure près pour deux séances le même jour.
  const last = (l: SessionLine) => l.points[l.points.length - 1];
  return lines.sort((a, b) => last(b).date.localeCompare(last(a).date) || (last(b).startTime ?? 0) - (last(a).startTime ?? 0));
}

/**
 * Évolution en % du début à la fin des séances montrées : pour chaque exercice, la moyenne de ses
 * premières fois face à celle de ses dernières (3 au plus, jamais la même séance des deux côtés).
 * Un exercice fait une seule fois ne compte pas. null : rien à comparer.
 */
export function evolution(points: Pick<SessionPoint, 'lifts'>[]): number | null {
  const times = new Map<string, number[]>();
  points.forEach(p => p.lifts.forEach(({ id, kg }) => times.set(id, [...(times.get(id) ?? []), kg])));
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  let start = 0, end = 0;
  times.forEach(list => {
    const count = Math.min(USUAL_TIMES, Math.floor(list.length / 2));
    if (!count) return;
    start += mean(list.slice(0, count));
    end += mean(list.slice(-count));
  });
  return start > 0 ? Math.round((end / start - 1) * 100) : null;
}

/** Combien de séances de chaque type on montre au moins, même si la période en compte moins. */
export const MIN_SHOWN = 10;

/**
 * Les séances à montrer : celles de la période, et au moins les 10 dernières. Hors « Tout », un type
 * plus fait depuis 3 mois n'apparaît pas.
 */
export function shownLines(lines: SessionLine[], period: Period, today: string): SessionLine[] {
  return lines.flatMap(l => {
    const points = l.points.filter(p => p.date <= today);
    if (!points.length || !inPeriod(points[points.length - 1].date, period === 'all' ? 'all' : 'quarter', today)) return [];
    const count = Math.max(points.filter(p => inPeriod(p.date, period, today)).length, MIN_SHOWN);
    return [{ ...l, points: points.slice(-count) }];
  });
}

/** La forme : le ressenti, sinon l'ancienne note /10 lue comme un RPE (masquée en mode Simple). */
export function sessionForm(s: Pick<SessionLog, 'feeling' | 'difficulty'>, simple = false): { tone: RpeTone; label: string } | null {
  if (s.feeling) return { tone: s.feeling >= 4 ? 'easy' : s.feeling >= 2 ? 'medium' : 'hard', label: FEELINGS.find(f => f.value === s.feeling)!.label };
  if (s.difficulty && !simple) return { tone: rpeTone(s.difficulty), label: `RPE ${s.difficulty}` };
  return null;
}
