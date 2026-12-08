// Which equipment to propose for an exercise, which past sets lack one, and how many
// "implements" a rep moves. Pure, no React.
import { EQUIPMENT_LABELS, type ExerciseEquipment, type SessionLog, type SetLog } from './types';
import { detectEquipmentFromName, resolveSetVariant, splitEquipmentVariant } from './exerciseNormalize';

/** 'none' : poids du corps, rien à demander. 'assist' : tractions/dips, on ne demande que l'aide. */
export type EquipmentKind = 'equipment' | 'assist' | 'none';

const BODYWEIGHT = ['Pompes', 'Pompes inclinées', 'Planche', 'Planche latérale', 'Dead bug', 'Crunch', 'Sit-up', 'Relevé de genoux', 'Relevé de jambes', 'Reverse crunch', 'Mountain climber',
  'Pompes diamant', 'Pike push-up', 'Handstand push-up', 'Burpees', 'Hollow hold'];

// Du cardio noté parmi les exercices : aucun matériel à demander.
const CARDIO = /(^|\s)(fractionn[ée]|course|footing|running|v[ée]lo|rameur|natation|corde [àa] sauter|elliptique)(?=\s|$)/i;
const ASSISTABLE = ['Tractions lestées', 'Dips lestés', 'Dips entre deux bancs', 'Muscle up'];

// First entry = suggested ; the others = likely variants, listed first in the picker.
// An empty first slot (Fentes, Glute bridge, Mollets) means: nothing suggested.
const LIKELY: Record<string, (ExerciseEquipment | undefined)[]> = {
  'Rowing bûcheron': ['halteres'],
  'Squat sauté': [undefined, 'halteres', 'barre', 'smith'],
  'Nordic curl': [undefined, 'elastique', 'machine'],
  'Good morning': ['barre', 'smith', 'halteres', 'elastique'],
  'Mollets assis': ['machine', 'halteres'],
  'Kickback fessiers': ['poulie', 'machine', 'elastique'],
  'Banc lombaire': [undefined, 'halteres', 'barre', 'machine'],
  'Développé Arnold': ['halteres'],
  'Curl pupitre': ['machine', 'barre', 'halteres', 'poulie'],
  'Arraché': ['barre', 'halteres'],
  'Épaulé-jeté': ['barre', 'halteres'],
  'Farmer walk': ['halteres', 'barre'],
  'Russian twist': [undefined, 'halteres', 'poulie', 'elastique'],
  'Roue abdominale': ['machine', 'barre'],
  'Squat': ['barre', 'smith', 'machine'],
  'Front Squat': ['barre', 'smith', 'machine', 'halteres'],
  'Hack Squat': ['machine', 'smith'],
  'Fentes bulgares': [undefined, 'halteres', 'barre', 'smith'],
  'Step-up': [undefined, 'halteres', 'barre', 'smith'],
  'Soulevé de terre sumo': ['barre', 'halteres'],
  'Pull-through': ['poulie', 'elastique'],
  'Abduction': ['machine', 'poulie', 'elastique'],
  'Adduction': ['machine', 'poulie', 'elastique'],
  'Chest press': ['machine'],
  'Pec deck': ['machine'],
  'Pompes lestées': [undefined, 'elastique'],
  'Rowing T-bar': ['machine', 'barre'],
  'Shrugs': ['halteres', 'barre', 'smith', 'machine'],
  'Élévations frontales': ['halteres', 'barre', 'poulie', 'elastique'],
  'Curl incliné': ['halteres'],
  'Curl concentration': ['halteres'],
  'Curl barre EZ': ['barre'],
  'Barre au front': ['barre', 'halteres', 'poulie'],
  'Reverse crunch': [],
  'Mountain climber': [],
  'Goblet Squat': ['halteres'],
  'Leg press': ['machine'],
  'Fentes': [undefined, 'halteres', 'barre', 'smith'],
  'Soulevé de terre': ['barre', 'halteres', 'machine'],
  'RDL': ['barre', 'halteres', 'smith', 'poulie'],
  'Soulevé de terre jambes tendues': ['barre', 'halteres', 'smith'],
  'Hip thrust': ['barre', 'halteres', 'smith', 'machine'],
  'Glute bridge': [undefined, 'barre', 'halteres', 'smith', 'machine'],
  'Leg curl': ['machine', 'poulie'],
  'Extension de jambes': ['machine', 'poulie'],
  'Mollets debout': [undefined, 'machine', 'smith', 'barre', 'halteres'],
  'Développé couché': ['barre', 'smith', 'halteres'],
  'Développé incliné': ['barre', 'smith', 'halteres'],
  'Développé décliné': ['barre', 'smith', 'halteres'],
  'Écartés': ['halteres'],
  'Tirage vertical': ['poulie', 'machine'],
  'Tirage nuque': ['poulie', 'machine'],
  'Tirage horizontal': ['poulie', 'machine'],
  'Rowing': ['barre', 'smith', 'halteres'],
  'Rowing un bras': ['halteres', 'poulie', 'machine'],
  'Pull-over': ['poulie', 'halteres'],
  'Développé militaire': ['barre', 'halteres', 'smith', 'machine'],
  'Élévations latérales': ['halteres', 'poulie', 'machine', 'elastique'],
  'Oiseau': ['halteres', 'poulie', 'machine', 'elastique'],
  'Face pull': ['poulie', 'elastique'],
  'Curl biceps': ['halteres', 'barre', 'poulie', 'machine', 'elastique'],
  'Curl marteau': ['halteres', 'poulie', 'elastique'],
  'Extension triceps': ['poulie', 'elastique'],
  'Extension triceps au-dessus de la tête': ['halteres', 'poulie', 'elastique'],
};

// « marteau » seul (curl marteau en fin de superset) : aux haltères. Chaise, gainage, planche : rien à choisir.
const BARE_HAMMER = /^\s*marteaux?\s*$/i;
const HOLD = /^\s*(?:chaise|gainage|planche)\b/i;
const BUCHERON = /\bb[uû]cheron\b/i;
const baseOf = (name: string) => splitEquipmentVariant(name).base.replace(/ unilatéral$/, '');

export function equipmentKind(name: string): EquipmentKind {
  if (CARDIO.test(name)) return 'none';
  const base = baseOf(name);
  if (ASSISTABLE.includes(base)) return 'assist';
  // "Crunch poulie" says its equipment: it is no longer a plain bodyweight exercise.
  return BODYWEIGHT.includes(base) && !detectEquipmentFromName(name) ? 'none' : 'equipment';
}

/** Never for an unknown exercise, nor for bodyweight ones. */
export function suggestEquipment(name: string): ExerciseEquipment | undefined {
  const written = detectEquipmentFromName(name);
  if (written) return written;
  if (BUCHERON.test(name) || BARE_HAMMER.test(name)) return 'halteres'; // écrit avec ou sans accent
  // « Développé militaire » se fait d'abord aux haltères ; « overhead press » reste à la barre.
  if (baseOf(name) === 'Développé militaire' && !/overhead|\bohp\b/i.test(name)) return 'halteres';
  return equipmentKind(name) === 'equipment' ? LIKELY[baseOf(name)]?.[0] : undefined;
}

/** Faut-il demander le matériel ? Non s'il est écrit dans le nom, ou s'il n'y en a qu'un de plausible
 *  (leg press : machine). Tractions et dips : sans aide d'office. */
export function equipmentInDoubt(name: string): boolean {
  if (equipmentKind(name) !== 'equipment' || detectEquipmentFromName(name) || BUCHERON.test(name) || BARE_HAMMER.test(name) || HOLD.test(name)) return false;
  const likely = LIKELY[baseOf(name)];
  return !(likely?.length === 1 && likely[0]);
}

export function equipmentOptions(name: string): ExerciseEquipment[] {
  if (equipmentKind(name) === 'assist') return ['elastique', 'machine'];
  const likely = (LIKELY[baseOf(name)] ?? []).filter((e): e is ExerciseEquipment => !!e);
  return [...likely, ...(Object.keys(EQUIPMENT_LABELS) as ExerciseEquipment[]).filter(e => !likely.includes(e))];
}

// One dumbbell held with both hands.
const SINGLE_DUMBBELL = ['Goblet Squat', 'Pull-over', 'Extension triceps au-dessus de la tête', 'Hip thrust', 'Glute bridge'];

/** 2 when a logged rep moved the weight twice (two dumbbells, or one side then the other). Never 4. */
export function tonnageFactor(set: { exerciseName: string; equipment?: ExerciseEquipment; unilateral?: boolean }): number {
  const base = baseOf(set.exerciseName);
  if (set.unilateral || base === 'Rowing un bras') return 2;
  const equipment = set.equipment ?? detectEquipmentFromName(set.exerciseName);
  return equipment === 'halteres' && !SINGLE_DUMBBELL.includes(base) ? 2 : 1;
}

export interface UnspecifiedSession {
  sessionId: string;
  date: string;
  indexes: number[];
  sets: SetLog[];
}

/** Past sessions holding sets of this movement with no equipment at all, newest first. */
export function unspecifiedSessions(sessions: SessionLog[], base: string): UnspecifiedSession[] {
  return sessions
    .map(s => {
      const indexes = s.sets.flatMap((set, i) =>
        set.completed && splitEquipmentVariant(set.exerciseName).base === base && resolveSetVariant(set).equipmentLabel === null ? [i] : []);
      return { sessionId: s.id, date: s.date, indexes, sets: indexes.map(i => s.sets[i]) };
    })
    .filter(s => s.indexes.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function assignEquipment(sessions: SessionLog[], picked: UnspecifiedSession[], equipment: ExerciseEquipment): SessionLog[] {
  return sessions.map(s => {
    const target = picked.find(p => p.sessionId === s.id);
    if (!target) return s;
    return { ...s, sets: s.sets.map((set, i) => (target.indexes.includes(i) ? { ...set, equipment } : set)) };
  });
}
