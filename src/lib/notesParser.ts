// Parses freeform session notes into a structured workout. The first non-blank line is
// the session name, unless it is clearly an exercise (the session is then "Séance N"). One exercise per line after that, order is flexible
// ("Nom : SxR", "Nom SxR", "SxR Nom"). Weight is only recognized when followed by "kg"
// (or introduced by "@" with a number above 10). "+" joins two exercises into a superset;
// if the second clause has only one number, it's read as reps and inherits the set count
// from the first (sets are always shared across a superset pair, matching the app's
// superset model). A lone "Nx" (no second number) is read as sets with reps left unknown
// (0, to fill in manually); a lone "xN" (no leading number) is read as reps with sets left
// unknown. Lines that don't match any pattern are excluded and returned as
// `unrecognizedLines` instead of being guessed.
// Bracketed fragments like "[ ]" or "[x]" (common checklist copy-paste artifacts) are
// stripped from every line before parsing.
//
// Extended rules (agreed with Lisa, Dec 2026) so notes copied from ChatGPT/Gemini or typed
// by a beginner read correctly:
//  - rep/set ranges ("6–10", "8 à 12") → rep ranges keep the lower bound; set ranges the middle (rounded half up);
//  - "4 séries de 8" / "4 sets of 8" / "3*8" / "3x8 x 60kg" / "3 × 8 (60kg)" / "3x8 @ 60";
//  - rest ("repos 2 min"), tempo, RPE/RIR and any comment after the numbers are dropped
//    so they never pollute the exercise name (the app has no field for them);
//  - methods are RECOGNIZED and returned as hints (method / dropset / unilateral / amrap…);
//    the caller decides whether to apply them (Complet) or ignore them (Simple);
//  - "A ou B" keeps the full name and lists the options in `alternatives`, so the
//    verification screen can ask which one to keep;
//  - tables pasted from Excel/Gemini (tab- or pipe-separated) are read row by row;
//  - several sessions in one paste: "Séance N :", "Jour N", "Lundi :" markers, or short
//    title lines followed by their exercises.

export interface ParsedExercise {
  name: string;
  sets: number;
  reps: number;
  weight?: number;
  supersetGroupId?: string;
  supersetRole?: 'A' | 'B';
  /** Method named in the notes; only a hint — applying it is the caller's job (Complet mode). */
  method?: '531' | 'cluster' | 'emom';
  /** Cluster: number of mini-sets per set ("3 séries de (3 x 3)" → 3). */
  clusterMiniSets?: number;
  /** Cluster: répétitions de chaque mini-série telles qu'écrites (« 4+4+4 »). */
  clusterReps?: number[];
  /** EMOM duration in minutes. */
  emomMinutes?: number;
  dropset?: boolean;
  /** « 3x10+10 » : répétitions perdues à chaque palier du drop (0 = autant que la série). */
  dropStep?: number;
  unilateral?: boolean;
  amrap?: boolean;
  /** "Pompes max": as many reps as possible, kept even in Simple mode. */
  maxReps?: boolean;
  /** Time-based exercise ("3x45s", "gainage 1 min"): `reps` then holds the SECONDS per set. */
  timed?: boolean;
  /** Fourchette écrite (« 12-15 ») dont on n'a gardé que la borne basse : sert à prévenir à la vérification. */
  repsRange?: string;
  /** "Tractions ou tirage vertical" → ['Tractions', 'tirage vertical'] (name keeps the full text). */
  alternatives?: string[];
}

export interface ParseNotesResult {
  sessionName: string | null;
  exercises: ParsedExercise[];
  unrecognizedLines: string[];
  /** Lines that describe cardio ("Course 30 min"): a programme only holds strength sessions,
   *  so these are set aside (not exercises) and listed separately for the verification screen. */
  cardioLines?: string[];
}

interface Clause {
  name: string;
  timed?: boolean;
  sets?: number;
  reps?: number;
  weight?: number;
}

type Hints = Partial<
  Pick<ParsedExercise, 'method' | 'clusterMiniSets' | 'clusterReps' | 'emomMinutes' | 'dropset' | 'dropStep' | 'unilateral' | 'amrap' | 'maxReps' | 'timed' | 'repsRange'>
>;

const WEIGHT_RE = /(?:@|à)?\s*(\d+(?:[.,]\d+)?)\s*(?:kg|kilos?)\b/i;
const FULL_SETS_REPS_RE = /(\d+)\s*[x×]\s*(\d+)/i;
const SETS_ONLY_RE = /(\d+)\s*[x×](?!\s*\d)/i; // e.g. "4x tractions" — reps unknown
const REPS_ONLY_RE = /(?<!\d)[x×]\s*(\d+)/i; // e.g. "x12 tractions" — sets unknown
const REPS_WORD_RE = /(?<![\d.,])(\d+)\s*(?:reps?|répétitions?|rép)\b/i; // e.g. "12 reps" — sets unknown
const BULLET_RE = /^(?:[-*•–]|\d+[.)])\s*/;
const BRACKETS_RE = /\[[^\]]*\]/g;
const SYMBOLS_RE = /\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}]|\u{FE0F}|\u{200D}|\u{20E3}/gu;
// Lines where a duration is not the length of a set.
const NOT_A_SET_RE = /\b(?:course|footing|running|jogging|v[ée]lo|natation|nage|rameur|marche|elliptique|corde|cardio|tapis|stepper|hiit)\b|[ée]chauffement|[ée]tirement|retour au calme/i;
const EDGE_PUNCT_RE = /^[:\-–—]+|[:\-–—]+$/g;

const middle = (a: number, b: number) => Math.round((a + b) / 2);
// Fourchette de répétitions « 8–10 » : on garde la borne basse (8), jamais un 9 « bizarre ».
const low = (a: number, _b: number) => a;

// Strips bullet markers and bracketed fragments (checklist copy-paste artifacts like
// "[ ]" or "[x]") from a raw line, and collapses the resulting whitespace.
const REST_PARENS_RE = /\(\s*\d+\s*(?:min(?:utes?)?|mn|m|['’′])\s*(?:\d{1,2}\s*(?:s|sec)?)?\s*\)/gi;
const dropRestParens = (line: string): string => {
  const without = line.replace(REST_PARENS_RE, ' ');
  return /\d/.test(without) ? without : line;
};

function stripArtifacts(rawLine: string): string {
  return dropRestParens(rawLine)
    .replace(/[✖✕]\uFE0F?/g, 'x')
    .replace(SYMBOLS_RE, '')
    .trim()
    .replace(/^#+\s*/, '')
    .replace(/\*\*|__/g, '')
    .replace(/^[-–—_=*~.\s]{2,}$/, '') // "---" between two sessions
    .replace(/\s*[:\-–—(]?\s*\d+\s*(?:x|×|fois)\s*(?:par|\/)\s*semaine\s*\)?/i, '') // how often, not an exercise
    .replace(BULLET_RE, '')
    .replace(BRACKETS_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------------------------------------------------------------- tables

const HEADER_CELL_RE = /^(?:format\s*\/\s*)?(?:exercice|prescription|s[ée]ries?|reps?|r[ée]p[ée]titions?|repos|focus|note|notes|charge|poids)\b/i;

// A tab- or pipe-separated row (Excel, Gemini tables) becomes "Name : spec cell". Header
// and separator rows return null (silently skipped, not reported as unrecognized).
function tableRowToLine(raw: string): string | null | undefined {
  const isPipe = /^\s*\|.*\|\s*$/.test(raw);
  if (!raw.includes('\t') && !isPipe) return undefined;
  if (/^[\s|:\-–—]+$/.test(raw)) return null;
  const cells = (isPipe ? raw.trim().replace(/^\||\|$/g, '').split('|') : raw.split('\t'))
    .map(c => c.replace(BRACKETS_RE, '').replace(/\s+/g, ' ').trim());
  const nonEmpty = cells.filter(c => c.length > 0);
  if (nonEmpty.length < 2) return undefined;
  if (nonEmpty.filter(c => HEADER_CELL_RE.test(c)).length >= 2) return null;
  const name = cells[0] || nonEmpty[0];
  const specCell = cells.slice(1).find(
    c => /\d+\s*[x×]\s*\d|\d+\s*[x×](?!\s*\d)|s[ée]ries?|\bsets?\b|\breps?\b|chaque minute|cycle|5\s*\/\s*3\s*\/\s*1|\d+\s*\/\s*\d+\s*\/\s*\d+/i.test(c),
  );
  if (!specCell) return `${name}`;
  // "Superset : A + B" with "3 × 15 + 3 × 10": each exercise gets its own spec
  const nameParts = name.split(/\s+\+\s+/);
  const specParts = specCell.split(/\s+\+\s+/);
  if (nameParts.length === 2 && specParts.length === 2 && specParts.every(sp => /\d\s*[x×]\s*\d/.test(sp))) {
    return `${nameParts[0]} ${specParts[0]} + ${nameParts[1]} ${specParts[1]}`;
  }
  return `${name} : ${specCell}`;
}

// ---------------------------------------------------------------- hints & normalizing

// Removes everything hint-related from the text and records what was found.
function extractHints(input: string): { text: string; hints: Hints; explicitSuperset: boolean; tag?: string; rounds?: number } {
  // « max dips », « max dips ou max tractions » : le max se lit comme « dips max » (un maximum de reps).
  let text = input.replace(/^\s*max(?:imum)?\s+(?!de\b|\d)(.+)$/i, (_m, rest: string) => rest.split(/\s+ou\s+/i).map(part => part.replace(/^max(?:imum)?\s+/i, '').trim()).join(' ou ') + ' max');
  const hints: Hints = {};
  let explicitSuperset = false;
  let tag: string | undefined;
  let rounds: number | undefined;

  // Pyramides « 15-12-10 » et paliers « 8+8-8+10 » : une série par groupe, on garde le premier nombre ;
  // un « + » collé entre deux nombres est un dropset. « chaise max 1-1-1-1 » : quatre séries au maximum.
  text = text.replace(/\bmax\b\s+(1(?:\s*-\s*1)+)\s*$/i, (_m, ones) => `${ones.split('-').length}x max`);
  text = text.replace(/(?<![\d.,/])(?:(\d+)\s*[x×]\s*)?(\d{1,2}(?:\+\d{1,2})*(?:-\d{1,2}(?:\+\d{1,2})*)+)(?![\d/+]|\s*(?:kg|kilos?|s\b|sec|min|reps?))/gi,
    (m, sets, seq: string) => {
      if (seq === '5-3-1') return m; // la méthode, pas une pyramide
      const groups = seq.split('-');
      const drop = seq.includes('+');
      if (!drop && (sets || groups.length < 3 || /tempo\s*:?\s*$/i.test(text.slice(0, text.indexOf(m))))) return m;
      if (drop) {
        const [from, to] = groups.find(g => g.includes('+'))!.split('+');
        hints.dropset = true;
        hints.dropStep = +from - +to;
      }
      return `${sets ?? groups.length}x${parseInt(groups[0], 10)}`;
    });
  // « 3x10+10 » collé : 3 séries de 10, drop set avec 10 répétitions au premier palier
  text = text.replace(/(\d+)\s*[x×]\s*(\d{1,2})\+(\d{1,2})(?:\+\d{1,2})*(?![\d]|\s*(?:kg|kilos?))/i, (_m, n, reps, drop) => {
    hints.dropset = true;
    hints.dropStep = +reps - +drop;
    return `${n}x${reps}`;
  });
  // « 60'' planche » : secondes ; « + 1' planche » : une minute
  text = text.replace(/(?<![\d.,])(\d+)\s*(?:''|’’|′′|″|"|”)/g, '$1s');
  text = text.replace(/(\+\s*|\s[-–—]\s+)(\d+)\s*['’′](?!\s*\d)/g, (_m, sep, n) => `${sep}${+n * 60}s`);
  // « 1' élévations » : une série d'une minute
  text = text.replace(/^(\d+)\s*['’′](?!\s*\d)/, (_m, n) => `x${+n * 60}s`);

  // 5/3/1 (before anything digit-based can misread it)
  // Toutes les écritures proches : « en 5/3/1 », « 5-3-1 », « 5 3 1 », « 531 », « Wendler ».
  const wendler = /(?:(?<![\p{L}])(?:en|avec|la|m[ée]thode|programme)\s+)*\(?(?<![\p{L}\d.,x×])(?:5\s*[/.\- ]\s*3\s*[/.\- ]\s*1|531|wendler)(?![\p{L}\d])(?!\s*(?:kg|reps?|[x×]|[/.-]\s*\d))\)?/giu;
  if (text.search(wendler) >= 0) {
    hints.method = '531';
    text = text.replace(wendler, ' ').replace(/\s*:\s*$/, '');
    // "selon cycle (dernière série AMRAP)" is a comment about the cycle, not the exercise
    text = text.replace(/\bselon\s+(?:le\s+)?cycle\b/gi, ' ');
  }

  // Superset prefix / tag: "Superset A1 — Nom", "Superset : A + B", "A2. Nom"
  const sup = text.match(/^\s*(?:superset|SS)\b\s*(?:([A-D])\s*([12])\b)?\s*,?\s*(?:[x×]\s*(\d+)\s*(?:tours?)?|(\d+)\s*(?:tours?|rounds?))?\s*[:\-–—.)]*\s*/i);
  if (sup) {
    explicitSuperset = true;
    if (sup[1]) tag = `${sup[1].toUpperCase()}${sup[2]}`;
    const r = sup[3] ?? sup[4];
    if (r) rounds = parseInt(r, 10);
    text = text.slice(sup[0].length);
  } else {
    const t = text.match(/^\s*([A-D])\s*([12])\s*[:\-–—.)]\s*/);
    if (t) {
      tag = `${t[1].toUpperCase()}${t[2]}`;
      text = text.slice(t[0].length);
    }
  }

  // Dropset — drop the whole phrase, including a leading "+" so it isn't read as a superset
  const dropRe = /(?:[+,;]|\bpuis\b|\bet\b)?\s*(?:(?<![x×*/–-]\s*)(?<![\d.,])\d+\s*)?(?<![\p{L}])(?:drop[\s-]?sets?|DS)(?![\p{L}])(?:\s+(?:sur|à|a|en)\s+(?:la|le|l')\s*[^,.;()]*)?/giu;
  if (dropRe.test(text)) {
    hints.dropset = true;
    text = text.replace(dropRe, ' ');
  }

  // Cluster: "3 séries de (3 x 3 reps)", "3 × (4 + 4 + 4)", then the bare word
  const clusterA = /(\d+)\s*(?:s[ée]ries?\s*(?:de|x|×)?\s*|[x×]\s*)\(\s*(\d+)\s*[x×]\s*(\d+)\s*(?:reps?|répétitions?)?\s*\)/i;
  const clusterB = /(\d+)\s*[x×]\s*\(\s*(\d+(?:\s*[+/]\s*\d+)+)\s*\)/;
  const clusterC = /(\d+)\s*s[ée]ries?\s*de\s*(\d+(?:\s*\+\s*\d+)+)\s*(?:reps?|répétitions?)?/i;
  const clusterD = /(\d+\s*reps?(?:\s*[,+]\s*\d+\s*s(?:ec\w*)?(?:\s+(?:de\s+)?repos)?\s*[,+]\s*\d+\s*reps?)+)/i;
  const ca = text.match(clusterA);
  const cb = text.match(clusterB);
  const cc = text.match(clusterC);
  const cd = text.match(clusterD);
  if (ca) {
    hints.method = 'cluster';
    hints.clusterMiniSets = parseInt(ca[2], 10);
    hints.clusterReps = Array(hints.clusterMiniSets).fill(parseInt(ca[3], 10));
    text = text.replace(clusterA, `${ca[1]}x${ca[3]}`);
  } else if (cb) {
    const parts = cb[2].split(/[+/]/).map(p => parseInt(p, 10));
    hints.method = 'cluster';
    hints.clusterMiniSets = parts.length;
    hints.clusterReps = parts;
    text = text.replace(clusterB, `${cb[1]}x${parts[0]}`);
  } else if (cc) {
    const parts = cc[2].split('+').map(p => parseInt(p, 10));
    hints.method = 'cluster';
    hints.clusterMiniSets = parts.length;
    hints.clusterReps = parts;
    text = text.replace(clusterC, `${cc[1]}x${parts[0]}`);
  } else if (cd && /\bcluster\b/i.test(text)) {
    // "4 reps, 15 s, 4 reps, 15 s, 4 reps" (+ "faire 3 clusters" or a leading "3 × 12")
    const repsList = [...cd[1].matchAll(/(\d+)\s*reps?/gi)].map(m => parseInt(m[1], 10));
    let sets = 0;
    const faire = text.match(/\bfaire\s+(\d+)\s*clusters?/i);
    const lead = text.match(/(\d+)\s*[x×]\s*\d+(?=\s*:)/);
    if (faire) { sets = parseInt(faire[1], 10); text = text.replace(faire[0], ' '); }
    else if (lead) { sets = parseInt(lead[1], 10); text = text.replace(lead[0], ' '); }
    hints.method = 'cluster';
    hints.clusterMiniSets = repsList.length;
    hints.clusterReps = repsList;
    text = text.replace(cd[1], `${sets}x${repsList[0]}`);
  }
  if (/\bcluster\b/i.test(text)) {
    hints.method = hints.method ?? 'cluster';
    text = text.replace(/(?:\b(?:en|au|en mode|avec)\s+)?\bcluster\b/gi, ' '); // « dips en cluster » → « dips »
  }

  // EMOM
  if (/\bemom\b/i.test(text)) {
    hints.method = 'emom';
    const m = text.match(/\bemom\b\s*(\d+)\s*(?:min\w*|['′’])?/i) ?? text.match(/(?:pendant|sur)\s*(\d+)\s*min\w*/i)
      ?? text.match(/(?<![\d.,])(\d+)\s*min(?:utes?)?(?![\p{L}\d])/iu); // « emom squat 10 min »
    if (m) hints.emomMinutes = parseInt(m[1], 10);
    text = text
      .replace(/(?:\b(?:en|au|en mode)\s+)?\bemom\b\s*(?:\d+\s*(?:min\w*|['′’])?)?\s*[,:]?/gi, ' ')
      .replace(/(?:chaque|toutes les|à chaque)\s+minute\s*:?/gi, ' ')
      .replace(/(?:pendant|sur)\s*\d+\s*min\w*/gi, ' ')
      .replace(/(?<![\d.,])\d+\s*min(?:utes?)?(?![\p{L}\d])/giu, ' ');
  }

  // Unilateral
  const uniRe = /(?:\bun(?:e)?\s+(?:c[ôo]t[ée]|bras|jambe)\s+[àa]\s+la\s+fois|\bc[ôo]t[ée]\s+par\s+c[ôo]t[ée]|\bpar\s+(?:jambe|c[ôo]t[ée]|bras)|\bchaque\s+(?:jambe|c[ôo]t[ée]|bras)|\/\s*(?:jambe|c[ôo]t[ée]|bras)|\bunilat[ée]ral(?:e|es|aux)?)(?![\p{L}])/giu;
  if (uniRe.test(text)) {
    hints.unilateral = true;
    text = text.replace(uniRe, ' ');
  }
  text = text.replace(/\bchacun(?:e)?\b/gi, ' ');

  // Added weight ("lestées +10kg", "+" glued to the number): must not look like a superset
  text = text.replace(/(?<![\w)])\+(\d+(?:[.,]\d+)?\s*kg\b)/gi, ' $1');

  // "Dips (3x10)": the brackets only wrap the numbers
  if (!hints.method) text = text.replace(/\(\s*(\d+\s*[x×]\s*\d+(?:\s*(?:s|sec|reps?))?)\s*\)/i, ' $1 ');

  // "3 fois 8" → "3x8"; "8x60kg" = 8 reps at 60 kg, not 8 sets
  text = text
    .replace(/(\d+)\s*fois\s*(?=\d|max)/gi, '$1x')
    .replace(/(?<![\d.,x×]\s*)(\d+)\s*[x×]\s*(\d+(?:[.,]\d+)?\s*(?:kg|kilos?)\b)/gi, 'x$1 $2');

  // "10-10-8" / "10, 10, 8": one number per set, like "10/10/8"
  text = text.replace(/(?<!tempo\s*:?\s*)(?<![\d.,x×–-])(\d{1,2})((?:(?:\s*[-–]\s*|,\s+)\d{1,2}){2,})(?!\s*(?:kg|kilos?|[\d–-]))/gi,
    (_m, first, others) => `${1 + others.match(/\d+/g).length}x${first}`);

  // "Tractions AMRAP" with no numbers means the same as "max"
  if (!hints.method && !/\d\s*[x×]\s*\d|s[ée]rie\s+amrap/i.test(text)) text = text.replace(/(?<![\p{L}])amrap\s*$/iu, 'max');

  // AMRAP (only meaningful outside 5/3/1, where it describes the cycle's last set)
  if (/\bamrap\b/i.test(text)) {
    if (hints.method !== '531') hints.amrap = true;
    text = text.replace(/\(?\s*(?:derni[èe]re\s+s[ée]rie\s+)?amrap\s*\)?/gi, ' ');
  }

  // "3 séries 12 reps", "12 reps 3 séries", "3 séries"
  text = text
    .replace(/(\d+)\s*(?:reps?|r[ée]p[ée]titions?)\s*(?:[,x×]\s*)?(\d+)\s*(?:s[ée]ries?|series|sets?)(?![\p{L}])/giu, '$2x$1')
    .replace(/(?<![\d.,])(\d+)\s*(?:s[ée]ries?|series|sets?)(?![\p{L}])\s*(?:(?:de|d'|of|x|×|,)\s*)?(?=\d|max)/giu, '$1x')
    .replace(/(?<![\d.,])(\d+)\s*(?:s[ée]ries?|series|sets?)(?![\p{L}])(?=\s*(?:$|\(|[,;:]|\d+(?:[.,]\d+)?\s*kg))/giu, '$1x');

  // "max" = as many reps as possible ("Pompes max", "3 x max"), never "charge max" or "training max"
  const maxRe = /(?<!\b(?:training|charge|poids|rm|1rm)\s)(?:([x×])\s*)?(?<![\p{L}])max(?:imum)?(?![\p{L}])(?:\s*(?:de\s+)?(?:reps?|r[ée]p[ée]titions?))?(?=\s*(?:$|\(|[,;]|\d+(?:[.,]\d+)?\s*kg|\brepos\b))/iu;
  if (!hints.method && maxRe.test(text)) {
    hints.maxReps = true;
    text = text.replace(maxRe, '$1');
  }

  // Minutes → seconds: "1min" → 60, "1min30" / "1'30" → 90
  if (!hints.method && !NOT_A_SET_RE.test(text)) {
    const rest = text.search(/\b(?:repos|pause|rest|tempo)\b/i);
    const head = rest < 0 ? text : text.slice(0, rest);
    text = head
      .replace(/(?<![\d.,])(\d+)\s*(?:min(?:utes?)?|mn|['’′])\s*(\d{1,2})(?!\s*(?:[x×]|kg|\d))(?:\s*(?:sec\w*|s(?![\p{L}])))?/giu, (_m, a, b) => `${a * 60 + +b}s`)
      .replace(/(?<![\d.,])(\d+)\s*(?:min(?:utes?)?|mn)(?![\p{L}\d])/giu, (_m, a) => `${a * 60}s`)
      + (rest < 0 ? '' : text.slice(rest));
  }

  // Time-based sets ("3x45s", "x 30 sec")
  text = text
    .replace(/([x×]\s*)(\d+)\s*[–-]\s*(\d+)(\s*(?:s|sec\w*)\b)/gi, (m, pre, a, b, post) =>
      parseInt(b, 10) > parseInt(a, 10) ? `${pre}${low(parseInt(a, 10), parseInt(b, 10))}${post}` : m)
    .replace(/([x×]\s*)(\d+)\s*min(?:utes?)?\b(?!\s*\d)/gi, (_m, pre, n) => `${pre}${parseInt(n, 10) * 60}s`);
  const timeRe = /([x×]\s*)(\d+)\s*(?:s|sec\w*)\b/i;
  const tm = text.match(timeRe);
  if (tm) {
    hints.timed = true;
    text = text.replace(timeRe, `$1${parseInt(tm[2], 10)}`);
  }
  // A duration alone ("Gainage 60s"): seconds known, number of sets left to fill in
  const alone = /(?<![\d.,x×]\s*)(?<![\d.,])(\d+)\s*(?:s|sec\w*)(?=\s*(?:$|\(|\brepos\b|,))/i;
  // Never when sets and reps are already written: the duration left over is a rest ("3x10 repos 90s").
  const al = !tm && !hints.method && !NOT_A_SET_RE.test(text) && !/\d\s*(?:[x×*]|s[ée]ries?)\s*\d|\b(?:repos|pause|rest)\b|\br\s*=/i.test(text) ? text.match(alone) : null;
  if (al) {
    hints.timed = true;
    text = text.replace(alone, `x${parseInt(al[1], 10)}`);
  }

  // Sets/reps spellings → "SxR"
  text = text
    .replace(/(\d+)\s*(?:s[ée]ries?|series|sets?)\s*(?:de|d'|of|x|×)\s*(\d+)/gi, '$1x$2')
    .replace(/(\d)\s*\*\s*(\d)/g, '$1x$2');

  // "10/10/8" → as many sets as numbers, reps = first (3x10 prefix, if any, is absorbed)
  text = text.replace(/(?:(\d+)\s*[x×]\s*)?(?<![\d/])(\d+)((?:\s*\/\s*\d+){2,})(?![\d/])/g, (_m, _s, first, rest) => {
    const count = 1 + rest.split('/').filter((p: string) => p.trim()).length;
    return `${count}x${first}`;
  });

  // Ranges → middle. Reps after "x", sets before "x", "N à M reps".
  text = text
    .replace(/([x×]\s*)(\d+)\s*(?:[–-]|à)\s*(\d+)(?!\d|[.,]\d|\s*kg)/gi, (m, pre, a, b) => {
      if (parseInt(b, 10) <= parseInt(a, 10)) return m;
      hints.repsRange = `${a}-${b}`;
      return `${pre}${low(parseInt(a, 10), parseInt(b, 10))}`;
    })
    .replace(/(\d+)\s*(?:[–-]|à)\s*(\d+)(\s*[x×]\s*[\d(])/gi, (m, a, b, post) =>
      parseInt(b, 10) > parseInt(a, 10) ? `${middle(parseInt(a, 10), parseInt(b, 10))}${post}` : m)
    .replace(/(?<![\d.,])(\d+)\s*(?:[–-]|à)\s*(\d+)(\s*(?:reps?|répétitions?)\b)/gi, (m, a, b, post) => {
      if (parseInt(b, 10) <= parseInt(a, 10)) return m;
      hints.repsRange = `${a}-${b}`;
      return `${low(parseInt(a, 10), parseInt(b, 10))}${post}`;
    });

  // "x 60kg" (stray multiplication sign before a weight)
  text = text.replace(/\s[x×]\s*(?=\d+(?:[.,]\d+)?\s*kg\b)/gi, ' ');

  // "@ 60" → weight if above 10, otherwise an RPE (ignored)
  text = text.replace(/@\s*(\d+(?:[.,]\d+)?)(?!\s*kg)\b/gi, (_m, n) =>
    parseFloat(n.replace(',', '.')) > 10 ? ` ${n}kg` : ' ');

  // Effort / tempo / rest: dropped
  text = text
    .replace(/\b(?:RPE|RIR)\s*\d+(?:[.,]\d+)?/gi, ' ')
    .replace(/\btempo\s*:?\s*\d(?:\s*[-–]\s*\d)+/gi, ' ')
    .replace(/,?\s*\b(?:repos|pause|rest)\b.*$/i, ' ');

  return { text: text.replace(/\s+/g, ' ').trim().replace(/[.;]+$/, ''), hints, explicitSuperset, tag, rounds };
}

// ---------------------------------------------------------------- clause parsing

// Cuts a trailing comment: anything after ", " / ". " / "; " that follows the numbers.
function cutComment(rest: string): string {
  const m = rest.match(/[,;]\s|\.\s/);
  return m && m.index !== undefined ? rest.slice(0, m.index) : rest.replace(/\.$/, '');
}

function finalName(raw: string): string {
  const cleaned = raw
    .replace(/\(\s*\)/g, ' ')
    .replace(/\b(?:reps?|répétitions?)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.replace(/^[:\-–—,.;\s]+|[:\-–—,.;\s]+$/g, '').trim();
}

// "Développé couché — : semaine 1 …" / "DC : suivre les % du cycle" → the exercise name only:
// the text up to the first ":" / ";" / "," / " — " that sits outside parentheses.
function headName(raw: string): string {
  let depth = 0;
  let cut = raw.length;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (c === ':' || c === ';' || c === ',')) { cut = i; break; }
    else if (depth === 0 && /[—–]/.test(c) && i > 2 && raw.slice(0, i).replace(/[\s—–-]/g, '').length > 2) { cut = i; break; }
  }
  return finalName(raw.slice(0, cut));
}

function parseClause(raw: string): Clause | null {
  let rest = raw.trim();

  let weight: number | undefined;
  const weightMatch = rest.match(WEIGHT_RE);
  if (weightMatch && weightMatch.index !== undefined) {
    weight = parseFloat(weightMatch[1].replace(',', '.'));
    rest = (rest.slice(0, weightMatch.index) + ' ' + rest.slice(weightMatch.index + weightMatch[0].length)).trim();
  }

  let sets: number | undefined;
  let reps: number | undefined;
  let before = rest;
  let after = '';

  const fullMatch = rest.match(FULL_SETS_REPS_RE);
  if (fullMatch && fullMatch.index !== undefined) {
    sets = parseInt(fullMatch[1], 10);
    reps = parseInt(fullMatch[2], 10);
    before = rest.slice(0, fullMatch.index);
    after = rest.slice(fullMatch.index + fullMatch[0].length);
  } else {
    const setsOnlyMatch = rest.match(SETS_ONLY_RE);
    if (setsOnlyMatch && setsOnlyMatch.index !== undefined) {
      sets = parseInt(setsOnlyMatch[1], 10);
      before = rest.slice(0, setsOnlyMatch.index);
      after = rest.slice(setsOnlyMatch.index + setsOnlyMatch[0].length);
    } else {
      const repsOnlyMatch = rest.match(REPS_ONLY_RE) ?? (/,\s/.test(rest) ? null : rest.match(REPS_WORD_RE));
      if (repsOnlyMatch && repsOnlyMatch.index !== undefined) {
        reps = parseInt(repsOnlyMatch[1], 10);
        before = rest.slice(0, repsOnlyMatch.index);
        after = rest.slice(repsOnlyMatch.index + repsOnlyMatch[0].length);
      }
    }
  }

  // Name before the numbers: the trailing text is a comment and is dropped, except a bare
  // number ("Squat 3x5 40", not read as a weight) or a short equipment tag "(haltères)".
  // Name after the numbers ("3x10 Overhead press") is cut at its first comment break.
  let name = finalName(before);
  if (name) {
    const tail = cutComment(after).trim();
    // A bare number after the numbers is a load: a programme holds none, so it never joins the name.
    if (/^\d+(?:[.,]\d+)?$/.test(tail)) weight = weight ?? parseFloat(tail.replace(',', '.'));
    else if (/^\([^)\d%]{1,30}\)$/.test(tail)) name = finalName(`${name} ${tail}`);
  } else {
    name = finalName(cutComment(after));
  }
  if (!name) return null;
  return { name, sets, reps, weight };
}

function alternativesOf(name: string): string[] | undefined {
  // Only split outside parentheses ("(barre ou haltères)" is equipment, not a choice)
  const flat = name.replace(/\([^)]*\)/g, m => m.replace(/\s/g, '\u0000'));
  const parts = flat.split(/\s+ou\s+|\s+\/\s+/i).map(p => p.split('\u0000').join(' ').trim()).filter(Boolean);
  return parts.length > 1 ? parts : undefined;
}

interface ParsedLine {
  exercises: ParsedExercise[];
  tag?: string;
}

// A distance ("3x30m", "5 km") is cardio: a programme only holds strength sessions.
const DISTANCE_RE = /(?<![\d.,])\d+(?:[.,]\d+)?\s*(?:km|m[èe]tres?|m)(?![\p{L}\d'’])/iu;
const MAX_SETS = 20;

// « 3x10 curl - 10 marteau », « 4x8 fentes smith - chaise » : le tiret enchaîne un second exercice.
// Seulement si la ligne commence par ses séries et que la suite est un exercice connu (« - lourd » n'en est pas un).
const DASH_PAIR_RE = /^(\s*\d+\s*[x×*]\s*\d+(?:\s*[–-]\s*\d+)?\s+\p{L}[^+]*?)\s+[-–—]\s+(\d+\s*[x×*]\s*\d+(?:\s*[–-]\s*\d+)?\s+\p{L}[^+]*|(?:\d+\s*(?:s|sec\w*|''|’’|″|"|['’′])?\s+)?(?:chaise|gainage|planche|marteau|pompes?|dips|tractions?|squats?|fentes?|curl|[ée]l[ée]vations?|extensions?|rowing|tirage|d[ée]velopp[ée]|[ée]cart[ée]s?|presse|leg|mollets?|abdos?|crunch|burpees?|oiseau|shrugs?|hip|face pull)(?![\p{L}])[^+]*)$/iu;
// « Overhead press 3x10 - Curl barre 3x12 » : chaque exercice a ses séries, le tiret les relie en superset.
const DASH_PAIR_NAMED_RE = /^(\s*\p{L}[^+\d]*?\s\d+\s*[x×*]\s*\d+(?:\s*[–-]\s*\d+)?)\s+[-–—]\s+(\p{L}[^+\d]*?\s\d+\s*[x×*]\s*\d+(?:\s*[–-]\s*\d+)?)$/iu;
/** Positions tenues : comptées en secondes, pas en répétitions. */
export const HOLD_RE = /^(?:la\s+)?(?:chaise|gainage|planche)(?![\p{L}])(?!.*(?:romaine|dips))/iu;

function parseLine(raw: string): ParsedLine | null {
  const line = raw.replace(DASH_PAIR_RE, '$1 + $2').replace(DASH_PAIR_NAMED_RE, '$1 + $2');
  if (!line || DISTANCE_RE.test(line.replace(/\b(?:repos|pause|rest)\b.*$/i, ''))) return null;

  const extracted = extractHints(line);
  const { hints, explicitSuperset, tag, rounds } = extracted;
  // « Superset curl/triceps 3x12 » : le mot « superset » est écrit, donc « / », « & » ou « et » entre deux noms les relie comme un « + ».
  const text = explicitSuperset && !extracted.text.includes('+')
    ? extracted.text.replace(/(?<=\p{L})\s*(?:\/|&|\s+et\s+)\s*(?=\p{L})/u, ' + ')
    : extracted.text;
  const hasMethod = hints.method !== undefined;
  const hasNumbers = /\d/.test(text);
  if (!hasNumbers && !hasMethod && !hints.maxReps) return null;

  const withHints = (ex: ParsedExercise): ParsedExercise => {
    const out: ParsedExercise = { ...ex, ...hints };
    // "60x8": nobody does 60 sets, so the number of sets is asked again.
    if (!out.method && out.sets > MAX_SETS) out.sets = 0;
    if (HOLD_RE.test(out.name) && (!out.reps || out.reps >= 20 || out.timed)) out.timed = true;
    const alts = alternativesOf(out.name);
    if (alts) out.alternatives = alts;
    return out;
  };

  // 5/3/1: the cycle (weeks, sets, reps) belongs to the method, never to the exercise.
  if (hints.method === '531') {
    const nm = headName(text);
    if (!nm) return null;
    return { exercises: [withHints({ name: nm, sets: 0, reps: 0 })], tag };
  }

  // "Superset ×3 tours : A 12–15 + B 10–15" — bare reps on each side, sets = rounds
  const withRounds = (side: string): string => {
    if (rounds === undefined || FULL_SETS_REPS_RE.test(side)) return side;
    let rest = side;
    let reps: number | undefined;
    const range = rest.match(/(?<![\d.,])(\d+)\s*(?:[–-]|à)\s*(\d+)(?![\d.,])(?!\s*kg)/);
    if (range && parseInt(range[2], 10) > parseInt(range[1], 10)) {
      reps = low(parseInt(range[1], 10), parseInt(range[2], 10));
      rest = rest.replace(range[0], ' ');
    } else {
      const times = rest.match(/[x×]\s*(\d+)(?!\s*kg)/i) ?? rest.match(/(?<![\d.,])(\d+)\s*(?:reps?|répétitions?)?\s*$/i);
      if (times) {
        reps = parseInt(times[1], 10);
        rest = rest.replace(times[0], ' ');
      }
    }
    return reps === undefined ? side : `${rounds}x${reps} ${rest}`;
  };

  const plusIndex = text.indexOf('+');
  if (plusIndex !== -1) {
    const rightRaw = withRounds(text.slice(plusIndex + 1));
    // A superset links exactly two exercises — a third "+" (e.g. "A + B + C") isn't a
    // shape the app's superset model supports, so reject the whole line rather than
    // silently folding the extra clause(s) into clause B's name.
    if (rightRaw.includes('+')) return null;

    let a = parseClause(withRounds(text.slice(0, plusIndex)));
    if (!a) return null;

    let b: Clause | null = null;
    if (FULL_SETS_REPS_RE.test(rightRaw)) {
      b = parseClause(rightRaw);
      if (b) b.sets = a.sets ?? b.sets; // sets are always shared across the superset pair
    } else {
      // Weight must be stripped BEFORE the bare-number-as-reps read below, or a second
      // clause like "20kg Élévations latérales" has its "20" swallowed as reps and "kg"
      // left polluting the name — weight silently lost. Mirrors parseClause's own
      // weight-first order, just without also requiring "NxM"/"Nx"/"xN" (a bare number
      // still means reps here, per this clause's own more lenient rule below).
      let weight: number | undefined;
      let rem = rightRaw;
      const weightMatch = rem.match(WEIGHT_RE);
      if (weightMatch && weightMatch.index !== undefined) {
        weight = parseFloat(weightMatch[1].replace(',', '.'));
        rem = (rem.slice(0, weightMatch.index) + rem.slice(weightMatch.index + weightMatch[0].length)).trim();
      }
      let reps: number | undefined;
      let timed = false;
      const repsMatch = rem.match(/[x×]?\s*(\d+)(\s*(?:s|sec\w*)(?![\p{L}]))?/iu);
      if (repsMatch && repsMatch.index !== undefined) {
        reps = parseInt(repsMatch[1], 10);
        timed = !!repsMatch[2];
        rem = (rem.slice(0, repsMatch.index) + rem.slice(repsMatch.index + repsMatch[0].length)).trim();
      }
      const name = finalName(rem);
      if (name) b = { name, sets: a.sets, reps, weight, ...(timed ? { timed } : {}) };
    }
    if (!b) return null;

    // "Superset : A + B — 3 × 12" → the shared "3x12" sits after clause B and applies to both.
    if (a.sets === undefined && a.reps === undefined) {
      if (!explicitSuperset || (b.sets === undefined && b.reps === undefined)) return null;
      a = { ...a, sets: b.sets, reps: b.reps };
      if (b.reps === undefined) b = { ...b, reps: a.reps };
    }

    const groupId = `notes-${Math.random().toString(36).slice(2, 10)}`;
    return {
      exercises: [
        withHints({ name: a.name, sets: a.sets ?? 0, reps: a.reps ?? 0, weight: a.weight, supersetGroupId: groupId, supersetRole: 'A' }),
        withHints({ ...(b.timed ? { timed: true } : {}), name: b.name, sets: b.sets ?? 0, reps: b.reps ?? 0, weight: b.weight, supersetGroupId: groupId, supersetRole: 'B' }),
      ],
      tag,
    };
  }

  const clause = parseClause(text);
  if (!clause) return null;
  if (clause.sets === undefined && clause.reps === undefined) {
    if (!hasMethod && !hints.maxReps) return null;
    clause.name = headName(text) || clause.name;
  }
  // EMOM: one set per minute
  const sets = clause.sets ?? (hints.emomMinutes ?? 0);
  return {
    exercises: [withHints({ name: clause.name, sets, reps: clause.reps ?? 0, weight: clause.weight })],
    tag,
  };
}

// ---------------------------------------------------------------- sessions

const SESSION_LABEL_RE = /^(?:s[ée]ance|jour|day|j(?=\s*\d))\s*(?:\d+|[A-D](?![a-zà-ÿ]))?\s*[:\-–—]?\s*/i;
const WEEKDAY_RE = /^(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s*[:\-–—]\s*/i;
// What starts a NEW session inside a multi-session paste. "Séance …" always did; "Jour 2",
// "Day 2" and "Lundi :" now count too.
const SESSION_MARKER_RE = /^(?:s[ée]ance\b|j\s*\d+\s*[:\-–—]|(?:jour|day)\s*(?:\d+|[A-D])\b|(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s*[:\-–—])/i;

function cleanTitle(firstLine: string): string {
  let t = firstLine.replace(WEEKDAY_RE, '');
  const stripped = t.replace(SESSION_LABEL_RE, '').replace(EDGE_PUNCT_RE, '').trim();
  t = stripped || t;
  // "Push — pectoraux, épaules" / "Push (Pectoraux, Épaules)" → "Push"
  const cut = t.search(/\s[—–-]\s|\s\(/);
  if (cut > 0) t = t.slice(0, cut);
  t = t.replace(EDGE_PUNCT_RE, '').trim() || firstLine;
  // "PUSH" → "Push"
  if (t.length > 1 && t === t.toUpperCase() && /[A-ZÀ-Ý]/.test(t)) t = t[0] + t.slice(1).toLowerCase();
  return t;
}

const CARDIO_RE = /\b(?:course|footing|running|jogging|v[ée]lo|natation|nage|rameur|ramer|marche|elliptique|corde [àa] sauter|cardio|tapis|stepper|hiit)\b.*\d|\d+\s*(?:km|min(?:utes?)?)\b.*\b(?:course|footing|v[ée]lo|natation|rameur|marche|cardio)\b/i;
const SUPERSET_HEADER_RE = /^(?:superset|SS)\s*[A-D]?\s*[:\-–—]?\s*$/i;

// "Développé 3x8, Dips 3x10": two exercises when EVERY part has its own name and numbers.
function splitList(line: string): string[] {
  // "+" joins two exercises into a superset; three or more are simply a list.
  const plus = line.split(/\s*\+\s*/).length > 2 ? '|\\s*\\+\\s*' : '';
  const parts = line.split(new RegExp(`\\s*(?:;|,(?!\\d)|(?<!\\d),)\\s*|\\s+(?:et|puis)\\s+|\\s*\\/\\s*(?=\\p{L})${plus}`, 'iu')).filter(Boolean);
  if (parts.length < 2) return [line];
  const isExercise = (p: string) =>
    !/^(?:repos|pause|rest|tempo|rpe|rir|puis)\b/i.test(p) &&
    /\d\s*[x×*]\s*(?:\d|max)|\d\s*(?:s[ée]ries?|sets?)|\bmax$|\d\s*(?:s|sec|min)\b/i.test(p) &&
    (parseLine(p)?.exercises.every(e => /\p{L}{2}/u.test(e.name)) ?? false);
  return parts.every(isExercise) ? parts : [line];
}

// "3x8", "4 séries de 8 à 60kg": numbers only, they belong to the name on the line above.
const isSpecOnly = (line: string) =>
  /\d\s*(?:[x×*]|s[ée]ries?|sets?|reps?)/i.test(line) &&
  line.replace(/s[ée]ries?|sets?|reps?|r[ée]p[ée]titions?|repos|kg|secondes?|sec|min|max|de|à|[x×*@:.,;+'()\-–—\d\s]|s(?![\p{L}])/giu, '') === '';

// "Push : Développé 3x8, Dips 3x10": the title and its exercises on one line.
function splitTitle(line: string): string[] {
  const m = line.match(/^([^:\d,+]{2,40}?)\s*:\s*(.+)$/);
  if (!m) return splitList(line);
  const list = splitList(m[2]);
  const first = parseLine(list[0]);
  const named = !!first && first.exercises.every(e => /\p{L}{2}/u.test(e.name));
  return named && (list.length > 1 || USUAL_SESSION_RE.test(m[1])) ? [m[1], ...list] : splitList(line);
}

// "3 tours : 10 dips, 15 pompes" → each exercise, 3 sets.
function expandRounds(line: string): string[] | null {
  const m = line.match(/^(\d+)\s*(?:tours?|rounds?|circuits?)\s*(?:de\s*)?:\s*(.+)$/i);
  if (!m) return null;
  const items = m[2].split(/\s*(?:,|;|\+|\bet\b|\bpuis\b)\s*/i).filter(Boolean).map(i => i.match(/^(\d+)\s+(\p{L}.*)$/u));
  return items.every(Boolean) ? items.map(i => `${i![2][0].toUpperCase()}${i![2].slice(1)} ${m[1]}x${i![1]}`) : null;
}

function readLines(text: string): { line: string; blankBefore: boolean }[] {
  const out: { line: string; blankBefore: boolean }[] = [];
  let blank = true;
  for (const raw of text.split('\n')) {
    const row = tableRowToLine(raw);
    if (row === null) continue; // header / separator row
    const line = stripArtifacts(row ?? raw);
    if (line.length === 0) { blank = true; continue; }
    const prev = out[out.length - 1];
    if (prev && isSpecOnly(line) && !/\d/.test(prev.line) && !SECTION_RE.test(prev.line) && parseLine(prev.line) === null) {
      prev.line = `${prev.line.replace(/\s*:$/, '')} ${line.replace(/^[:\-–—]\s*/, '')}`;
    } else {
      (expandRounds(line) ?? splitTitle(line)).forEach((part, i) => out.push({ line: part, blankBefore: blank && i === 0 }));
    }
    blank = false;
  }
  // "Mon programme" above "Push" is a heading, not the session's name.
  if (out.length > 1 && /\b(?:programme|planning|routine)\b|^semaine\s*\d+\s*:?$/i.test(out[0].line) && USUAL_SESSION_RE.test(out[1].line)) {
    out.shift();
    out[0].blankBefore = true;
  }
  return out;
}

const normalizeLines = (text: string): string[] => readLines(text).map(l => l.line);

// « * handstand » : dans une liste à puces, un nom court sans chiffre est un exercice (séries à compléter).
const bareBullets = (text: string): Set<string> => new Set(
  text.split('\n')
    .filter(raw => /^\s*[-*•]\s+\S/.test(raw))
    .map(stripArtifacts)
    .filter(l => /\p{L}{3}/u.test(l) && !/[\d.:;!?>]/.test(l) && l.split(' ').length <= 5 && !SECTION_RE.test(l) && !USUAL_SESSION_RE.test(l)),
);

// Links "Superset A1 …" with the next "Superset A2 …" into one pair.
function linkTaggedSupersets(tagged: { ex: ParsedExercise; tag?: string }[]): void {
  for (let i = 0; i < tagged.length; i++) {
    const t = tagged[i];
    if (!t.tag || !t.tag.endsWith('1') || t.ex.supersetGroupId) continue;
    const letter = t.tag[0];
    const next = tagged[i + 1];
    if (!next || next.tag !== `${letter}2` || next.ex.supersetGroupId) continue;
    const groupId = `notes-${Math.random().toString(36).slice(2, 10)}`;
    t.ex.supersetGroupId = groupId;
    t.ex.supersetRole = 'A';
    next.ex.supersetGroupId = groupId;
    next.ex.supersetRole = 'B';
    const sets = t.ex.sets || next.ex.sets;
    t.ex.sets = sets;
    next.ex.sets = sets;
  }
}

// A first line that is clearly an exercise means the notes have no title.
// « Squat 5/3/1 » en est une aussi : une méthode reconnue, sans séries ni répétitions écrites.
const isExerciseLine = (line: string) =>
  !SESSION_MARKER_RE.test(line) &&
  (/\d\s*(?:[x×*]|s[ée]ries?|sets?|reps?|kg)|[x×]\s*\d|\bmax\b/i.test(line) || (parseLine(line)?.exercises.some(e => e.method) ?? false)) &&
  (parseLine(line)?.exercises.every(e => /\p{L}{2}/u.test(e.name)) ?? false);

function parseLines(lines: string[], number = 1, bare: Set<string> = new Set()): ParseNotesResult {
  if (lines.length === 0) {
    return { sessionName: null, exercises: [], unrecognizedLines: [] };
  }

  const untitled = isExerciseLine(lines[0]) || CARDIO_RE.test(lines[0]) || DISTANCE_RE.test(lines[0]);
  const rest = untitled ? lines : lines.slice(1);
  const sessionName = untitled ? `Séance ${number}` : cleanTitle(lines[0]);

  const tagged: { ex: ParsedExercise; tag?: string }[] = [];
  const unrecognizedLines: string[] = [];
  const cardioLines: string[] = [];
  const headerAt: number[] = []; // "Superset A" alone on a line: the next two exercises are the pair
  for (const line of rest) {
    if (SUPERSET_HEADER_RE.test(line)) {
      headerAt.push(tagged.length);
      continue;
    }
    const joined = line.match(/^\+\s*(.+)$/)?.[1];
    if (joined) {
      const a = tagged[tagged.length - 1]?.ex;
      let b = parseLine(joined)?.exercises;
      // « + pompes 10 » : un seul nombre = les répétitions, les séries sont celles du dessus.
      const only = joined.match(/^(\D*?)(?<![\d.,])(\d{1,3})(\D*)$/);
      if (!b && a?.sets && only) b = parseLine(`${only[1]} ${only[3]} ${a.sets}x${only[2]}`)?.exercises;
      if (a && !a.supersetGroupId && b?.length === 1) {
        const groupId = `notes-${Math.random().toString(36).slice(2, 10)}`;
        Object.assign(a, { supersetGroupId: groupId, supersetRole: 'A' });
        tagged.push({ ex: { ...b[0], sets: a.sets || b[0].sets, supersetGroupId: groupId, supersetRole: 'B' } });
      } else if (b) {
        b.forEach(ex => tagged.push({ ex }));
      } else {
        unrecognizedLines.push(line);
      }
      continue;
    }
    const parsed = parseLine(line);
    if (parsed) {
      parsed.exercises.forEach(ex => tagged.push({ ex, tag: parsed.exercises.length === 1 ? parsed.tag : undefined }));
    } else if (CARDIO_RE.test(line) || DISTANCE_RE.test(line)) {
      cardioLines.push(line);
    } else if (bare.has(line)) {
      tagged.push({ ex: { name: line, sets: 0, reps: 0 } });
    } else {
      unrecognizedLines.push(line);
    }
  }
  linkTaggedSupersets(tagged);
  for (const h of headerAt) {
    const a = tagged[h]?.ex;
    const b = tagged[h + 1]?.ex;
    if (!a || !b || a.supersetGroupId || b.supersetGroupId) continue;
    const groupId = `notes-${Math.random().toString(36).slice(2, 10)}`;
    a.supersetGroupId = groupId;
    a.supersetRole = 'A';
    b.supersetGroupId = groupId;
    b.supersetRole = 'B';
    const sets = a.sets || b.sets;
    a.sets = sets;
    b.sets = sets;
  }

  const result: ParseNotesResult = { sessionName, exercises: tagged.map(t => t.ex), unrecognizedLines };
  if (cardioLines.length > 0) result.cardioLines = cardioLines;
  return result;
}

export function parseSessionNotes(text: string): ParseNotesResult {
  return parseLines(normalizeLines(text), 1, bareBullets(text));
}

// Sub-parts of one session, never a new session.
const SECTION_RE = /^(?:[ée]chauffement|finisher|retour au calme|[ée]tirements?|bonus|notes?\b|remarques?|superset|SS\b|circuit)/i;
// Names people give their sessions: recognised even without a blank line above.
const SESSION_WORD = '(?:push|pull|legs?|jambes?|upper|lower|full ?body|haut du corps|bas du corps|pecs?|pectoraux|dos|[ée]paules?|bras|biceps|triceps|abdos?|fessiers?)';
const USUAL_SESSION_RE = new RegExp(`^${SESSION_WORD}(?:\\s*(?:\\/|&|\\+|-|et)\\s*${SESSION_WORD})*(?:\\s*(?:\\d|[A-D]))?\\s*(?::\\s*(?:\\(.*\\))?|\\(.*\\)|(?:->|→)\\s*.*|[—–-]\\s.*)?\\s*$`, 'i');

const isSessionMarker = (line: string) => SESSION_MARKER_RE.test(line);

// Splits a paste containing several sessions back-to-back into one ParseNotesResult per
// session, so a single paste can create multiple WorkoutTypes at once. A new session starts:
//  1. at each marker line ("Séance 2 :", "Jour 2", "Lundi : Pull") — when there are at least
//     two of them;
//  2. otherwise at each title line followed by exercises: a usual name ("Push", "Pull :"),
//     or a short line right after a blank one — when there are at least two.
// If neither applies, the whole text is one session (existing behavior), so ordinary
// single-session pastes (first line just "Push") are unaffected.
export function parseMultiSessionNotes(text: string): ParseNotesResult[] {
  const lines = normalizeLines(text);
  if (lines.length === 0) return [];
  const bare = bareBullets(text);

  const markerStarts = lines.reduce<number[]>((acc, line, i) => {
    if (isSessionMarker(line)) acc.push(i);
    return acc;
  }, []);

  if (markerStarts.length >= 2) {
    return markerStarts.map((start, i) => {
      const end = i + 1 < markerStarts.length ? markerStarts[i + 1] : lines.length;
      return parseLines(lines.slice(start, end), i + 1, bare);
    });
  }

  // ALL-CAPS title lines ("PUSH", "PULL — dos / biceps", "LEGS (C)") with no blank lines
  const capsStarts = lines.reduce<number[]>((acc, line, i) => {
    if (/^[A-ZÀ-Ý]{3,}(?![a-zà-ÿ])/.test(line) && line.length <= 60 && !/[.;:]$/.test(line) && parseLine(line) === null) acc.push(i);
    return acc;
  }, []);
  if (capsStarts.length >= 2) {
    return capsStarts.map((start, i) => {
      const end = i + 1 < capsStarts.length ? capsStarts[i + 1] : lines.length;
      return parseLines(lines.slice(start, end), i + 1, bare);
    });
  }

  // Titles written normally ("Push", "Pull :"): a short line that is not an exercise, followed by an exercise,
  // and either a usual session name or the first line after a blank one.
  const blankBefore = readLines(text).map(l => l.blankBefore);
  const titleStarts = lines.reduce<number[]>((acc, line, i) => {
    const next = lines[i + 1];
    if (!next || line.startsWith('+')) return acc;
    if (!(USUAL_SESSION_RE.test(line) || parseLine(next) !== null || CARDIO_RE.test(next) || DISTANCE_RE.test(next))) return acc;
    if (bare.has(line)) return acc;
    if (line.length > 60 || /[.;]$/.test(line) || /\d\s*[x×]|[x×]\s*\d|\d\s*kg/i.test(line) || SECTION_RE.test(line)) return acc;
    if (parseLine(line) !== null) return acc;
    if (USUAL_SESSION_RE.test(line) || blankBefore[i]) acc.push(i);
    return acc;
  }, []);

  if (titleStarts.length >= 2) {
    return titleStarts.map((start, i) => {
      const end = i + 1 < titleStarts.length ? titleStarts[i + 1] : lines.length;
      // Whatever precedes the first title stays with it rather than being lost.
      return parseLines(i === 0 ? [lines[start], ...lines.slice(0, start), ...lines.slice(start + 1, end)] : lines.slice(start, end), i + 1, bare);
    });
  }

  return [parseLines(lines, 1, bare)];
}

/** What was written but left out of the programme: said only to someone who wrote it. */
export function notesNotice(results: ParseNotesResult[]): string {
  const out: string[] = [];
  if (results.some(r => r.exercises.some(e => e.weight))) out.push('Tes charges ne sont pas reprises : elles se préremplissent après ta première séance enregistrée.');
  if (results.some(r => r.cardioLines?.length)) out.push('Le cardio n’est pas ajouté au programme : il se note au fil de tes séances.');
  return out.join(' ');
}

// Help text shown in the UI next to the notes input.
const NOTES_SYNTAX_BASE =
  `Une ligne par exercice, possibilité de l'écrire comme\n\n` +
  `  Développé couché : 3x8\n` +
  `  3x8 développé couché\n` +
  `  4 séries de 8 développé couché\n` +
  `  Développé militaire 4x12\n` +
  `  3x12 Développé militaire+ 10 Élévations latérales\n\n` +
  `(le "+" permet de créer un superset ; une fourchette comme 8-12 devient 10)\n\n`;
const NOTES_SYNTAX_FOOTER =
  `Le repos et les commentaires sont ignorés. Une ligne non reconnue n'est pas incluse et reste éditable à la main`;

export const NOTES_SYNTAX_HELP =
  NOTES_SYNTAX_BASE +
  `La première ligne doit être le nom de la séance\n\n` +
  `Pour créer plusieurs séances d'un coup, démarre chacune par "Séance : Nom" (ex. Séance 1 : Push)\n\n` +
  NOTES_SYNTAX_FOOTER;

// Same help text minus the "first line = session name" rule — used when filling an
// existing (empty) session shell, whose name is already fixed and shouldn't be retyped.
export const NOTES_SYNTAX_HELP_FILL = NOTES_SYNTAX_BASE + NOTES_SYNTAX_FOOTER;
