import { ExerciseEquipment, EQUIPMENT_LABELS } from './types';

// Normalize exercise names so variants map to a canonical name.
// IMPORTANT: equipment variants (barre, haltère, smith, machine, poulie, élastique)
// are NOT merged together because the loads are not comparable.
// Only the BARBELL variant maps to the PR-tracked canonical name.

interface EquipmentDetection {
  key: 'barre' | 'haltere' | 'smith' | 'machine' | 'poulie' | 'elastique' | 'assiste' | 'unilateral';
  label: string;
  keywords: string[];
}

const EQUIPMENT: EquipmentDetection[] = [
  { key: 'haltere', label: 'haltères', keywords: ['haltere', 'halteres', 'dumbbell', 'db', 'hltr', 'halt'] },
  { key: 'smith', label: 'Smith', keywords: ['smith', 'smith machine'] },
  // Machine-assisted (e.g. assisted pull-up/dip machine) — distinct from "machine" above,
  // and from "elastique" (band-assisted): tractions/dips have both an elastic-band and a
  // dedicated assisted-machine variant, with different load characteristics.
  { key: 'assiste', label: 'assisté', keywords: ['assiste', 'assistee', 'assistes', 'assistees', 'assisted'] },
  { key: 'machine', label: 'machine', keywords: ['machine', 'guide', 'hammer', 'pec deck', 'pecdeck', 'butterfly'] },
  { key: 'poulie', label: 'poulie', keywords: ['poulie', 'cable', 'cables', 'crossover'] },
  { key: 'elastique', label: 'élastique', keywords: ['elastique', 'band', 'bands'] },
  { key: 'barre', label: 'barre', keywords: ['barre', 'barbell', 'bb'] },
];

// General word-abbreviation dictionary, applied to ANY exercise name (not just the
// canonical lifts below) so common shorthand and full spellings converge to the same
// grouping key for stats/history — e.g. "dev militaire" and "Développé militaire" become
// the same exercise. Keys are matched against already-`clean()`ed tokens (lowercase,
// accents stripped), values are the nicely-accented canonical spelling. Grow this list
// as new abbreviations come up — equipment words (haltère, barre, poulie...) don't need
// an entry here, they're already handled by EQUIPMENT above.
const WORD_CANONICAL: Record<string, string> = {
  dev: 'développé', dvpe: 'développé', dc: 'développé', developpe: 'développé',
  // "développer" (infinitive) is a common typo for "développé" (past participle) — same
  // clean()ed token space, so it needs its own entry rather than falling out of the
  // "developpe" one above.
  developper: 'développé',
  mil: 'militaire', milit: 'militaire',
  lat: 'latérale', later: 'latérale', laterale: 'latérale', laterales: 'latérales', lats: 'latérales',
  uni: 'unilatéral', unilat: 'unilatéral', unilateral: 'unilatéral', unilaterale: 'unilatérale',
  trac: 'traction',
  ext: 'extension',
  sdt: 'soulevé de terre',
  ohp: 'overhead press',
};

// Expands abbreviation tokens, word by word, on the ORIGINAL (accent/case-preserving)
// text — only tokens that match a WORD_CANONICAL key get replaced (with the dictionary's
// accented spelling); every other token keeps its original accents/case untouched.
// Returns whether any token actually changed.
function expandAbbreviations(original: string): { text: string; changed: boolean } {
  let changed = false;
  const tokens = original.split(/\s+/).map(tok => {
    const canonical = WORD_CANONICAL[clean(tok)];
    if (canonical) { changed = true; return canonical; }
    return tok;
  });
  return { text: tokens.join(' '), changed };
}

// Finds an equipment keyword among the (already whitespace-split) ORIGINAL tokens by
// comparing their cleaned forms — so it works regardless of accents/case in the input.
// Handles multi-word keywords (e.g. "smith machine") as a token window.
function findEquipmentSpan(tokens: string[]): { eq: EquipmentDetection; start: number; end: number } | null {
  const cleanedTokens = tokens.map(clean);
  for (const eq of EQUIPMENT) {
    for (const kw of eq.keywords) {
      const kwTokens = kw.split(' ');
      for (let i = 0; i <= cleanedTokens.length - kwTokens.length; i++) {
        if (cleanedTokens.slice(i, i + kwTokens.length).join(' ') === kwTokens.join(' ')) {
          return { eq, start: i, end: i + kwTokens.length };
        }
      }
    }
  }
  return null;
}

interface NormalizationRule {
  canonical: string; // name when no equipment (or barbell) is detected
  baseLabel: string; // `${baseLabel} ${equipment}` for the other equipment variants
  match: RegExp; // tested against matchForm(name), never against the raw text
  inherent?: EquipmentDetection['key'][]; // equipment that is part of the movement itself
}

const rule = (canonical: string, match: RegExp, extra: Partial<NormalizationRule> = {}): NormalizationRule =>
  ({ canonical, baseLabel: canonical, match, ...extra });

const PRESS = '(developpe|dc|bench|press)';
const both = (a: string, b: string) => new RegExp(`^(?=.*\\b${a}\\b)(?=.*\\b${b}\\b)`);

// ORDER MATTERS: the first match wins, so every specific variant sits above the generic
// movement it must never be merged with (loads are not comparable).
const RULES: NormalizationRule[] = [
  rule('Squat sauté', /\b(squat jump|jump squat|saut squat|squat saute|squat avec saut)\b/),
  rule('Nordic curl', /\b(nordic|nordique)\b/),
  rule('Good morning', /\b(good ?morning|gm|flexion de hanches? barre)\b/),
  rule('Mollets assis', /\b(seated calf|calf raise assis|mollet assis)\b/, { inherent: ['machine'] }),
  rule('Kickback fessiers', /^(?!.*\btriceps\b).*\b(kick ?back|donkey kick|extension de hanches? arriere)\b/),
  rule('Banc lombaire', /\b(extension lombaire|back extension|hyper ?extension|extension du dos|lombaire au banc|banc lombaire)\b/),
  rule('Développé Arnold', /\barnold\b/),
  rule('Pompes diamant', /\b(diamond pushup|pompe (prise )?diamant|pompe mains? serree?)\b/),
  rule('Pike push-up', /\b(pike pushup|pompe (en )?pike|pompe en v inversee?)\b/),
  rule('Handstand push-up', /\b(handstand pushup|hspu|pompe en equilibre|pompe renversee?)\b/),
  rule('Curl pupitre', /\b(preacher|pupitre|larry scott)\b/),
  rule('Arraché', /^(?!.*\b(power|muscle|force)\b).*\b(snatch|arrache)\b/),
  rule('Épaulé-jeté', /\b(clean (and )?jerk|c (and )?j|epaule jete)\b/),
  rule('Burpees', /\bburpee\b/),
  rule('Farmer walk', /\b(farmer( s)? (walk|carry)|marche du fermier|marche avec charge)\b/),
  rule('Russian twist', /\b(russian twist|rotation russe|twist russe)\b/),
  rule('Roue abdominale', /^(?!.*\bbarre\b).*\b(ab wheel|rollout|roue a abdo|roue abdominale|deploiement a la roue)\b/),
  rule('Hollow hold', /\b(hollow|banane)\b/),
  // Variantes précises, avant les mouvements génériques qu'elles contiennent
  rule('Step-up', /\b(step ?up|montee sur (un )?(banc|box))\b/),
  rule('Soulevé de terre sumo', /^(?=.*\bsumo\b)(?=.*\b(souleve de terre|deadlift)\b)/),
  rule('Pull-through', /\b(pull ?through|tirage entre les? jambe)\b/, { inherent: ['poulie'] }),
  rule('Abduction', /\b(abduction|abducteur)\b/, { inherent: ['machine'] }),
  rule('Adduction', /\b(adduction|adducteur)\b/, { inherent: ['machine'] }),
  rule('Chest press', /\b(chest press|press(e)? (poitrine|pectoraux))\b/, { inherent: ['machine'] }),
  rule('Oiseau', /\b(reverse pec ?deck|pec ?deck inversee?|butterfly inversee?|rear delt machine)\b/),
  rule('Pec deck', /\b(pec ?deck|butterfly|machine fly|papillon)\b/, { inherent: ['machine'] }),
  rule('Écartés', /\bcrossover\b/),
  rule('Pompes lestées', /\b(weighted pushup|(pushup|pompe) (lestee?|avec poid|elastique))\b/),
  rule('Rowing T-bar', /\b(t bar (row|rowing)|rowing (barre en t|t bar|landmine))\b/),
  rule('Shrugs', /\b(shrug|haussement d epaule)\b/),
  rule('Élévations frontales', /\b(front(al)? raise|elevation (frontale?|avant|anterieure?))\b/),
  rule('Curl incliné', /^(?=.*\bcurl\b)(?=.*\bincline\b)/),
  rule('Curl concentration', /\b(concentration curl|curl concentre|curl concentration|curl unilateral assis)\b/),
  rule('Curl barre EZ', /\bcurl .*\bez\b/),
  rule('Barre au front', /\b(barre au front|skull ?crusher|lying triceps extension|extension triceps allongee?|french press allongee?)\b/),
  rule('Reverse crunch', /\b(reverse crunch(e)?|crunch inversee?|releve de bassin)\b/),
  rule('Mountain climber', /\b(mountain climber|climber|escaladeur|grimpeur|course en planche)\b/),
  // Jambes
  rule('Fentes bulgares', /\b(bulgarian( split)? squat|(split )?squat bulgare|fente bulgare|bulgare|bss)\b/),
  rule('Split Squat', /\bsplit squat\b/),
  rule('Front Squat', /\b(front (squat|sqaut)|squat (avant|frontal)|fs)\b/),
  rule('Leg press unilatéral', /\b(single (leg )?press|leg press unilateral)\b/),
  rule('Hack Squat', /\b(hack|squat hack)\b/, { inherent: ['machine'] }),
  rule('Squat pendule', /\b(squat pendule|pendulum squat)\b/),
  rule('Développé militaire', /\b(militaire|military press|shoulder press|overhead press|developpe( haltere)? epaule|presse epaule|ohp|ovh|dm)\b/),
  rule('Leg press', /\b(leg press|legpress|lp|press(e)?( a)? cuisse)\b|^press(e)?$/),
  rule('Goblet Squat', /\b(goblet|gobelet)\b/, { inherent: ['haltere'] }),
  rule('Squat', /\bsquat\b/),
  rule('Fentes', /\b(fente|lunge)\b/),
  rule('Soulevé de terre jambes tendues', /^(?=.*\b(souleve de terre|deadlift)\b)(?=.*(?<!semi )\btendue?\b)|^jambe tendue$|\bstiff leg(ged)?\b/),
  rule('RDL', /\b(rdl|roumain|romanian|semi tendue?)\b/, { baseLabel: 'RDL' }),
  rule('Soulevé de terre', /\b(souleve de terre|deadlift)\b/),
  rule('Glute bridge', /\bglute bridge\b/),
  rule('Hip thrust', /\b(hip thrust|hiptrust|hipthrust|ht|poussee de hanche)\b/),
  rule('Leg curl', /\b(leg curl|legcurl|lc|curl (des )?(jambe|ischio)|flexion des jambe)\b/),
  rule('Mollets debout', /^(?!.*\b(assis|seated)\b).*\b(mollet debout|standing calf|calf raise|montee sur (les )?pointe|elevation des mollet|extension mollet debout)\b/),
  rule('Extension de jambes', /\b(extension (des |de )?(jambe|quadriceps)|leg extension)\b/),

  // Pectoraux (les dips entre bancs avant "bench")
  rule('Dips entre deux bancs', /\b(bench dip|dip entre (deux )?banc)\b/),
  rule('Développé incliné', both(PRESS.replace(')', '|di)'), '(incline|di)')),
  rule('Développé incliné', /^di\b/),
  rule('Développé décliné', both(PRESS, 'decline')),
  rule('Développé décliné', /^dd\b/),
  rule('Développé couché', /\b(dc|bench)\b|\bdeveloppe( avec( deux)?)?( haltere)? (couche|a plat|haltere)\b|\b(haltere press|developpe avec deux haltere)\b|^(developpe )?couche$/),
  rule('Pompes inclinées', /\b(pompe inclinee?|pompe incline|incline pushup|pompe mains? surelevee?|pompe sur banc)\b/),
  rule('Pompes', /\b(pompe|pushup|pressup|press up)\b/),

  // Épaules (l'oiseau avant les élévations latérales)
  rule('Oiseau', /\b(oiseau|elevation (arriere|posterieur)|reverse fly|rear delt( fly)?|bent over laterale raise)\b/),
  rule('Élévations latérales', /\b(elevation (laterale|cote)|laterale raise|side raise)\b/),
  rule('Écartés', /\b(ecarte|fly)\b/),
  rule('Face pull', /\b(face ?pull|tirage visage|tirage .*vers? le visage)\b/, { inherent: ['poulie'] }),

  // Dos
  rule('Tractions lestées', /\b(traction|pullup|chinup)\b/, { baseLabel: 'Tractions' }),
  rule('Pull-over', /\b(pull ?over|straight arm pulldown|tirage bras tendu)\b/),
  rule('Tirage nuque', /\btirage( vertical)? nuque\b/, { inherent: ['poulie'] }),
  rule('Extension triceps au-dessus de la tête', /\b(extension (triceps )?(au dessus de la tete|overhead|nuque)|overhead triceps extension|french press)\b/),
  rule('Extension triceps', /\b(extension (des )?triceps|triceps extension|push ?down|extension (a la )?poulie)\b/),
  rule('Tirage vertical', /\b(tirage (vertical|poitrine|(a la )?poulie haute)|pulldown)\b/, { inherent: ['poulie'] }),
  rule('Rowing un bras', /\b((rowing|row|tirage) (a )?(un|1) bras|(rowing|row) uni(lat|laterale?)?|(one|single) arm row|tirage unilateral)\b/),
  rule('Tirage horizontal', /\b(tirage horizontal|seated row|cable row|rowing assis|rowing (a la )?poulie)\b/, { inherent: ['poulie'] }),
  rule('Rowing', /^(?!.*\bbucheron\b).*\b(rowing|row)\b/),

  // Bras
  rule('Curl marteau', /\b(curl .*marteau|hammer curl|curl prise neutre)\b/),
  rule('Curl biceps', /^(?!.*\b(poignet|nordic|nordique)\b).*\b(curl|flexion biceps)\b/),
  rule('Dips lestés', /\b(dip|repulsion)\b/, { baseLabel: 'Dips' }),
  rule('Muscle up', /\b(muscleup|mu)\b/),

  // Abdos
  rule('Planche latérale', /\b((planche|plank|gainage) laterale?|side plank)\b/),
  rule('Planche', /\b(planche|plank|gainage)\b/),
  rule('Dead bug', /\b(dead ?bug|insecte mort)\b/),
  rule('Sit-up', /\b(sit ?up|releve de buste)\b/),
  rule('Crunch', /\bcrunch\b/),
  rule('Relevé de genoux', /\b(releve de genou|knee raise|montee de genou)\b/),
  rule('Relevé de jambes', /\b(releve de jambe|leg raise)\b/),
];

// Shorthand, typos and spellings folded to one form before the rules are tested.
const MATCH_TOKENS: Record<string, string> = {
  dev: 'developpe', dvpe: 'developpe', develop: 'developpe', developp: 'developpe', developper: 'developpe',
  couch: 'couche', coucher: 'couche', couchee: 'couche', incl: 'incline', decl: 'decline',
  halt: 'haltere', hltr: 'haltere', dumbbell: 'haltere', db: 'haltere',
  elev: 'elevation', arr: 'arriere', post: 'posterieur', posterieure: 'posterieur',
  tir: 'tirage', horiz: 'horizontal', mol: 'mollet', gain: 'gainage', extenssion: 'extension', ext: 'extension',
  mil: 'militaire', milit: 'militaire', lat: 'laterale', later: 'laterale', lateral: 'laterale',
  trac: 'traction', bi: 'biceps', tri: 'triceps', sdt: 'souleve de terre', dl: 'souleve de terre',
  roum: 'roumain', ups: 'up', genoux: 'genou',
};

const KEEP_FINAL_S = ['biceps', 'triceps', 'quadriceps', 'bras', 'dos', 'abs', 'press', 'dessus', 'plus', 'des', 'assis'];

// Accent-free, singular, abbreviation-free version of a name, used only for matching.
function matchForm(name: string): string {
  return clean(name)
    .replace(/-/g, ' ')
    .split(' ')
    .map(t => (t.length > 2 && t.endsWith('s') && !t.endsWith('ss') && !KEEP_FINAL_S.includes(t) ? t.slice(0, -1) : t))
    .map(t => MATCH_TOKENS[t] ?? t)
    .join(' ')
    .replace(/\b(push|pull|chin|muscle) ?up\b/g, '$1up')
    .replace(/\bsouleve (roumain)\b/g, 'souleve de terre $1');
}

// "curl uni" must not join the two-arm history.
function ruleNames(matched: NormalizationRule, name: string) {
  const suffix = detectUnilateralFromName(name) && !/unilat|un bras|concentration/.test(matched.canonical) ? ' unilatéral' : '';
  return { canonical: matched.canonical + suffix, baseLabel: matched.baseLabel + suffix };
}

function ruleEquipment(matched: NormalizationRule, name: string): EquipmentDetection | null {
  const eq = detectEquipment(clean(name));
  if (!eq || eq.key === 'barre' || matched.inherent?.includes(eq.key)) return null;
  return eq;
}

export const PR_TRACKED_CANONICAL = [
  'Tractions lestées',
  'Dips lestés',
  'Squat',
  'Développé couché',
  'Soulevé de terre',
];

function clean(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9+ -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Accent/case-insensitive fold for free-text search matching (e.g. StatsTab's "rechercher
// un exercice") \u2014 lighter than `clean` above (no punctuation stripping, so "d\u00e9velopp\u00e9
// couch\u00e9" and "developpe couche" both fold to the same "developpe couche" but multi-word
// spacing/punctuation is otherwise left alone, which is all a substring search needs).
export function foldAccents(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function detectEquipment(cleaned: string): EquipmentDetection | null {
  // "hammer curl" is a grip, not a Hammer Strength machine.
  const text = cleaned.replace(/\bhammer curls?\b/, 'curl');
  for (const eq of EQUIPMENT) {
    for (const kw of eq.keywords) {
      const re = new RegExp(`(^|[ -])${kw}([ -]|$)`);
      if (re.test(text)) return eq;
    }
  }
  return null;
}

function matchRule(name: string): NormalizationRule | null {
  const form = matchForm(name);
  return RULES.find(r => r.match.test(form)) ?? null;
}

// Sentence case: capitalize the first letter, lowercase the rest — matches the
// convention used by the canonical lifts (e.g. "Développé couché"). Accents are
// preserved (JS's toLowerCase/toUpperCase don't strip them).
function sentenceCase(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

/** Mouvement reconnu, sans équipement ni « unilatéral » (null si le nom est inconnu). */
export function movementName(name: string): string | null {
  return matchRule(name.trim())?.canonical ?? null;
}
export const MOVEMENT_NAMES = [...new Set(RULES.map(r => r.canonical))];

// Un nom donne toujours le même résultat, et les écrans (Stats surtout) posent la question des
// dizaines de milliers de fois pour quelques dizaines de noms : on garde la réponse. Sans ça,
// l'ouverture de l'onglet Stats bloquait l'app. Vidé au-delà de MAX_NAMES (noms en cours de frappe).
const MAX_NAMES = 2000;
function rememberByName<T>(compute: (name: string) => T): (name: string) => T {
  const known = new Map<string, T>();
  return (name) => {
    const hit = known.get(name);
    if (hit !== undefined) return hit;
    const result = compute(name);
    if (known.size >= MAX_NAMES) known.clear();
    known.set(name, result);
    return result;
  };
}

export const normalizeExerciseName: (name: string) => string = rememberByName(computeNormalizedName);

function computeNormalizedName(name: string): string {
  if (!name) return name;
  const trimmed = name.trim();
  const matched = matchRule(trimmed);

  if (matched) {
    // Other equipment stays distinct, e.g. "Développé couché haltères"
    const eq = ruleEquipment(matched, trimmed);
    const names = ruleNames(matched, trimmed);
    return eq ? `${names.baseLabel} ${eq.label}` : names.canonical;
  }

  // Not one of the canonical/PR-tracked lifts. Only rewrite the name if an abbreviation
  // or an equipment variant was actually detected — otherwise preserve exactly what was
  // typed (just case-normalized) so unrelated exercise names are never altered. Works
  // token by token on the ORIGINAL text so untouched words keep their original accents.
  const tokens = trimmed.split(/\s+/);
  const eqSpan = findEquipmentSpan(tokens);
  const remainingTokens = eqSpan ? [...tokens.slice(0, eqSpan.start), ...tokens.slice(eqSpan.end)] : tokens;
  const { text: expanded, changed } = expandAbbreviations(remainingTokens.join(' '));

  if (!eqSpan && !changed) return sentenceCase(trimmed);

  const base = sentenceCase(expanded);
  if (!eqSpan || eqSpan.eq.key === 'barre') return base;
  return `${base} ${eqSpan.eq.label}`;
}

export function isPrTracked(name: string): boolean {
  // Only the canonical (barbell / weighted) variant counts as a PR
  return PR_TRACKED_CANONICAL.includes(normalizeExerciseName(name));
}

// Back-compat export
export const PR_TRACKED_EXERCISES = PR_TRACKED_CANONICAL;

// French sub-group label for each equipment variant, for grouping in the history view
// (e.g. "Développé couché" as a group, with "Barre" / "aux haltères" / ... as
// sub-exercises). Distinct from the PR-tracking convention above, where the barbell
// variant has no suffix — here every detected variant, barbell included, gets an
// explicit label so they can be shown as siblings without merging their loads.
// IMPORTANT: barre must stay IDENTICAL to EQUIPMENT_LABELS.barre ('Barre'), not a
// separate French phrasing ("à la barre") — resolveSetVariant falls back to this table
// for sets logged before the structured `equipment` field existed, and it must produce
// the exact same label a structured `equipment: 'barre'` set would, or legacy barbell
// sets silently split into a second group and drop out of every "must be barbell"
// comparison (France-record panel, niveau-up detection) that tests equality against
// EQUIPMENT_LABELS.barre.
const EQUIPMENT_VARIANT_LABEL: Record<EquipmentDetection['key'], string> = {
  barre: EQUIPMENT_LABELS.barre,
  haltere: 'aux haltères',
  smith: 'à la Smith',
  machine: 'à la machine',
  poulie: 'à la poulie',
  elastique: "à l'élastique",
  assiste: 'assisté',
  unilateral: 'unilatéral',
};

// Splits a raw exercise name into its equipment-agnostic base name and, if an equipment
// keyword was detected, a sub-group label for that variant (null otherwise). Used to
// group equipment variants of the same exercise together in the UI (history view)
// without merging their tracked loads — see EQUIPMENT/normalizeExerciseName above.
type NameParts = Readonly<{ base: string; variantLabel: string | null }>;
export const splitEquipmentVariant: (name: string) => NameParts = rememberByName((name) => Object.freeze(computeNameParts(name)));

function computeNameParts(name: string): NameParts {
  if (!name) return { base: name, variantLabel: null };
  // A recognized movement is named from the FULL text: stripping the equipment word first
  // would lose it ("tirage poulie haute", "squat haltère").
  const matched = matchRule(name);
  if (matched) {
    const eq = ruleEquipment(matched, name);
    const barbell = detectEquipment(clean(name))?.key === 'barre';
    return {
      base: ruleNames(matched, name).canonical,
      variantLabel: eq ? EQUIPMENT_VARIANT_LABEL[eq.key] : barbell ? EQUIPMENT_VARIANT_LABEL.barre : null,
    };
  }

  const tokens = name.trim().split(/\s+/);
  const eqSpan = findEquipmentSpan(tokens);
  if (!eqSpan) return { base: normalizeExerciseName(name), variantLabel: null };

  const withoutEquipment = [...tokens.slice(0, eqSpan.start), ...tokens.slice(eqSpan.end)].join(' ');
  return {
    base: normalizeExerciseName(withoutEquipment || name),
    variantLabel: EQUIPMENT_VARIANT_LABEL[eqSpan.eq.key] ?? eqSpan.eq.label,
  };
}

// Resolves the variant (equipment + unilatéral) a logged set actually used — the
// structured SetLog.equipment/unilateral fields when present (stamped from the exercise
// template at logging time, editable retroactively per past session), falling back to
// parsing the exercise name's text (splitEquipmentVariant) for sets logged before those
// fields existed. This is the single source of truth for grouping history/PRs by variant —
// NOT the exercise template's CURRENT value, which can drift from what a past session
// actually used.
export function resolveSetVariant(set: { exerciseName: string; equipment?: ExerciseEquipment; unilateral?: boolean; otherMachine?: boolean }): { equipmentLabel: string | null; unilateral: boolean } {
  // Une autre machine que d'habitude est une variante à part : ses charges ne se comparent pas.
  if (set.otherMachine) return { equipmentLabel: otherMachineLabel(set), unilateral: !!set.unilateral };
  if (set.equipment !== undefined || set.unilateral !== undefined) {
    return {
      equipmentLabel: set.equipment ? EQUIPMENT_LABELS[set.equipment] : null,
      unilateral: !!set.unilateral,
    };
  }
  const { variantLabel } = splitEquipmentVariant(set.exerciseName);
  return { equipmentLabel: variantLabel, unilateral: false };
}

export function otherMachineLabel(set: { exerciseName: string; equipment?: ExerciseEquipment }): string {
  const equipment = set.equipment ?? detectEquipmentFromName(set.exerciseName);
  return equipment === 'poulie' ? 'Autre poulie' : equipment === 'smith' ? 'Autre Smith' : 'Autre machine';
}

// Single display/grouping string combining the equipment-agnostic parent movement name
// with the structured-first variant label (same precedence as resolveSetVariant) — e.g.
// "Développé couché aux haltères". Use this anywhere a set needs ONE grouping key/label
// (Record maps, chart series names) instead of normalizeExerciseName alone: that one is
// name-text-only, so it can silently disagree with resolveSetVariant (and therefore with
// ExerciseHistory/SessionSummary's grouping) whenever a set's structured equipment/
// unilateral fields contradict what the name text says.
export function resolveSetVariantName(set: { exerciseName: string; equipment?: ExerciseEquipment; unilateral?: boolean; otherMachine?: boolean }): string {
  const base = splitEquipmentVariant(set.exerciseName).base;
  const variant = resolveSetVariant(set);
  const labelParts = [variant.equipmentLabel, variant.unilateral ? 'unilatéral' : null].filter((p): p is string => !!p);
  return labelParts.length > 0 ? `${base} ${labelParts.join(' · ')}` : base;
}

// Suggests a structured `Exercise.equipment` value from keywords already present in the
// exercise's name (e.g. "Curl haltères" -> 'halteres') — used to pre-fill the equipment
// dropdown when an exercise is created/renamed, so the free-text name and the structured
// field start in sync instead of silently disagreeing (see resolveSetVariantName above,
// which is what makes that disagreement actually harmful downstream). 'élastique'/
// 'assisté' are detectable in text but have no slot in ExerciseEquipment (the dropdown
// doesn't offer them) — no suggestion for those, name text stays their only signal, same
// as today.
const STRUCTURED_EQUIPMENT: Partial<Record<EquipmentDetection['key'], ExerciseEquipment>> = {
  haltere: 'halteres',
  smith: 'smith',
  machine: 'machine',
  poulie: 'poulie',
  barre: 'barre',
  elastique: 'elastique',
};

export function detectEquipmentFromName(name: string): ExerciseEquipment | undefined {
  if (!name) return undefined;
  const eq = detectEquipment(clean(name));
  return eq ? STRUCTURED_EQUIPMENT[eq.key] : undefined;
}

const UNILATERAL_NAME_KEYWORDS = ['uni', 'unilat', 'unilateral', 'unilaterale'];

// Same idea as detectEquipmentFromName, for the separate `Exercise.unilateral` boolean —
// "uni"/"unilat"/"unilatéral" in a name was previously only ever rewritten for display
// (WORD_CANONICAL above), never read as an actual signal for grouping/pre-filling.
export function detectUnilateralFromName(name: string): boolean {
  if (!name) return false;
  const tokens = clean(name).split(' ');
  return tokens.some(t => UNILATERAL_NAME_KEYWORDS.includes(t));
}

// Pre-fills equipment/unilateral from the name, but ONLY for fields still untouched
// (undefined) — a manual choice, once made (via the dropdown/checkbox, even to explicitly
// clear it back to "—"), always wins over whatever the name says next time this runs.
// Safe to call on every name edit: an exercise with both fields already set passes
// through unchanged.
export function withNameDetectedTags<T extends { name: string; equipment?: ExerciseEquipment; unilateral?: boolean }>(ex: T): T {
  const equipment = ex.equipment ?? detectEquipmentFromName(ex.name);
  const unilateral = ex.unilateral ?? (detectUnilateralFromName(ex.name) || undefined);
  if (equipment === ex.equipment && unilateral === ex.unilateral) return ex;
  return { ...ex, equipment, unilateral };
}

// Fraction of bodyweight actually moved by one rep, for exercises where `weight` is
// logged as an ADDITION to (or, negative, an assistance against) bodyweight rather than
// the total load — used by tonnage.ts to turn `weight` into a real kg figure. Tractions/
// dips/muscle-ups move the full body (1); push-ups only load ~65% of bodyweight
// (hands/toes lever, the rest is on the toes) per standard biomechanics estimates.
// Everything else logs `weight` as the total load already, so it contributes 0 extra.
export function bodyweightTonnageFraction(name: string): number {
  const base = splitEquipmentVariant(name).base;
  if (base === 'Tractions lestées' || base === 'Dips lestés' || base === 'Dips entre deux bancs' || base === 'Muscle up' || base === 'Handstand push-up') return 1;
  if (base === 'Pompes' || base === 'Pompes inclinées' || base === 'Pompes lestées' || base === 'Pompes diamant' || base === 'Pike push-up') return 0.65;
  return 0;
}

// Tractions/dips/pompes are meaningfully loggable at 0kg (bodyweight only) or even a
// negative weight (assisted via band or machine) — unlike every other exercise, where a
// weight of 0 just means "not filled in yet" and would pollute history/records if
// counted. Callers use this to decide whether a completed set should count regardless of
// its weight value (this family) or whether weight > 0 is still required (everything
// else).
export function isBodyweightOptionalExercise(name: string): boolean {
  return bodyweightTonnageFraction(name) > 0;
}

// A bare "+10 kg" or "-5 kg" doesn't say what it's relative to — for tractions/dips lestés
// (and any other bodyweight-optional exercise), this makes the "poids du corps" baseline
// explicit: "pdc +10 kg" (weighted), "pdc -5 kg" (assisted), or plain "pdc" for a strict
// bodyweight rep (weight === 0). Every other exercise is unaffected (`${weight} kg`).
export function formatWeightDisplay(weight: number, exerciseName: string): string {
  return formatWeightDisplayFor(weight, isBodyweightOptionalExercise(exerciseName));
}

// Same as formatWeightDisplay, for callers that already have the bodyweight-optional flag
// on hand (e.g. ExerciseHistory's VariantSection, scoped to one exercise for its whole
// render) and would otherwise have to re-derive it from a name on every call.
export function formatWeightDisplayFor(weight: number, bodyweightOptional: boolean): string {
  if (!bodyweightOptional) return `${weight} kg`;
  if (weight === 0) return 'pdc';
  return `pdc ${weight > 0 ? '+' : '-'}${Math.abs(weight)} kg`;
}
