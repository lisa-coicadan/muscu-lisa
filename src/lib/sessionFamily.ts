// Reconnaît le type d'une séance d'après son nom (« Push force », « Séance poussée 1 », « pecs
// épaules triceps » = push), puis range les séances d'un même type sur une même ligne, d'un
// programme à l'autre.
import type { AppData, SessionLog } from './types';
import { resolveProgramName } from './types';
import { isFreeSession } from './freeSession';
import { computeSessionTonnage, resolveBodyWeightAtDate } from './tonnage';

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

export type SessionPoint = {
  sessionId: string; date: string; tonnage: number; typeName: string; programName?: string;
  /** Première séance de la ligne dans un nouveau programme. */
  newProgram: boolean;
};
export type SessionLine = { key: string; label: string; points: SessionPoint[] };

type Row = { s: SessionLog; name: string; id: string; variant: string; program: string; programName?: string };

/**
 * Une ligne par type de séance. Si le programme en cours a plusieurs séances d'un même type (Push A,
 * Push B), chacune a la sienne et reprend les anciennes Push : A suit A et B suit B quand l'ancien
 * programme les séparait aussi. Une ancienne séance peut donc être sur deux lignes : ne jamais
 * additionner les lignes entre elles. Sans deload, test de max ni séance libre.
 */
export function sessionLines(data: AppData): SessionLine[] {
  const types = new Map(data.workoutTypes.map(t => [t.id, t]));
  const families = new Map<string, Row[]>();
  [...data.sessions].filter(s => s.date && !isFreeSession(s)).sort((a, b) => a.date.localeCompare(b.date)).forEach(s => {
    const type = types.get(s.workoutTypeId);
    const name = type?.name ?? s.workoutTypeName ?? '';
    const { family, variant } = sessionFamily(name);
    const programName = resolveProgramName(s, data);
    const row = { s, name, id: plain(name), variant, programName, program: s.programId ?? type?.programId ?? data.programs?.find(p => p.name === programName)?.id ?? programName ?? '' };
    families.set(family, [...(families.get(family) ?? []), row]);
  });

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
      const points = kept.map(r => ({ r, tonnage: computeSessionTonnage(r.s.sets, resolveBodyWeightAtDate(data.bodyWeightLogs, r.s.date)) })).filter(p => p.tonnage > 0).map(({ r, tonnage }, i, done) => ({
        sessionId: r.s.id, date: r.s.date, typeName: r.name, programName: r.programName,
        tonnage,
        newProgram: i > 0 && !!r.program && !!done[i - 1].r.program && r.program !== done[i - 1].r.program,
      }));
      if (points.length) lines.push({ key: `${family}|${id}`, label: b.label, points });
    });
  });
  // Le dernier pratiqué d'abord.
  return lines.sort((a, b) => b.points[b.points.length - 1].date.localeCompare(a.points[a.points.length - 1].date));
}

/** La dernière séance face à la moyenne des autres, en %. Une seule séance : rien à comparer. */
export function lastVersusOthers(points: { tonnage: number }[]): number | null {
  if (points.length < 2) return null;
  const others = points.slice(0, -1);
  const mean = others.reduce((a, p) => a + p.tonnage, 0) / others.length;
  return mean > 0 ? Math.round(((points[points.length - 1].tonnage - mean) / mean) * 100) : null;
}
