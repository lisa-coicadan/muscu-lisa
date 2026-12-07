import { describe, it, expect } from 'vitest';
import { normalizeExerciseName as n, splitEquipmentVariant } from './exerciseNormalize';

const GROUPS: Record<string, string> = {
  'Squat': 'squat|squats|squat libre|squat barre|back squat|barbell squat|squat arrière',
  'Front Squat': 'front squat|squat avant|squat frontal|FS|front sqaut',
  'Hack Squat': 'hack squat machine|hack squat|hack|squat hack',
  'Step-up': 'step up|step-ups|montée sur banc|montée sur box',
  'Soulevé de terre sumo': 'sumo deadlift|sumo DL|SDT sumo|deadlift sumo',
  'Pull-through': 'cable pull-through|pull through|tirage entre les jambes|pullthrough',
  'Abduction': 'abduction de hanche|hip abduction|abduction machine|abducteur',
  'Abduction poulie': 'abduction poulie',
  'Adduction': 'adduction de hanche|hip adduction|adduction machine|adducteurs',
  'Chest press': 'chest press machine|machine chest press|press poitrine|presse pectoraux',
  'Écartés poulie': 'cable fly|cable chest fly|fly poulie|écartés poulie|crossover',
  'Pec deck': 'pec-deck|pecdeck|butterfly|machine fly|papillon',
  'Pompes lestées': 'weighted push-up|push up lesté|pompes avec poids|pompes lestées',
  'Rowing T-bar': 'T-bar row|T bar rowing|rowing barre en T|rowing landmine',
  'Shrugs': 'shrug|haussements d’épaules|shoulder shrug|barbell shrug',
  'Shrugs haltères': 'shrugs haltères',
  'Élévations frontales': 'front raise|front raises|frontal raise|élévation avant|élévations antérieures',
  'Oiseau machine': 'reverse pec deck|reverse fly machine|rear delt machine|butterfly inversé|oiseau machine',
  'Curl incliné': 'incline curl|curl banc incliné',
  'Curl incliné haltères': 'incline dumbbell curl|curl haltères incliné',
  'Curl concentration': 'concentration curl|curl concentré|curl unilatéral assis',
  'Curl barre EZ': 'curl barre EZ',
  'Barre au front': 'barre au front|skull crusher|lying triceps extension|extension triceps allongé|french press allongé',
  'Reverse crunch': 'reverse crunch|reverse crunches|crunch inversé|relevé de bassin',
  'Mountain climber': 'mountain climbers|climber|escaladeur|grimpeur|course en planche',
  'Squat haltères': 'squat haltères|squat haltère|squat avec haltère',
  'Rameur': 'rameur',
  'Goblet Squat': 'goblet squat|squat gobelet|goblet',
  'Leg press': 'presse|presse cuisse|presse à cuisse|leg press|press à cuisses|LP',
  'Fentes': 'fente|fentes avant|fentes marchées|walking lunges|lunges|lunge',
  'RDL': 'SDT roumain|SDT roum|soulevé de terre jambes semi-tendues|jambes semi-tendues|Romanian deadlift|RDL|deadlift roumain|soulevé roumain',
  'Soulevé de terre jambes tendues': 'soulevé de terre jambes tendues|SDT jambes tendues|stiff-leg deadlift',
  'Soulevé de terre': 'soulevé de terre|deadlift|DL|SDT',
  'Hip thrust': 'hip thrust|hip thrusts|hiptrust|hip thrust barre|poussée de hanches|HT',
  'Glute bridge': 'glute bridge|glute bridge barre',
  'Leg curl': 'leg curl|leg curls|legcurl|curl jambes|curl ischio|flexion des jambes|leg curl couché|leg curl assis|LC',
  'Extension de jambes': 'extension jambes|extension des jambes|leg extension|leg extensions|leg extenssion|extension quadriceps',
  'Mollets debout': 'extension mollets debout|mollets debout|standing calf raise|calf raises|montée sur pointes|élévations des mollets',
  'Développé couché': 'développé couché|dev couché|développé coucher|dev coucher|dev couch|développ couch|DC|bench|bench press|développé à plat',
  'Développé incliné': 'dev incliné|développé incliné|développé couché incliné|DI|incline bench|incline press|développé banc incliné|dev incl',
  'Développé couché haltères': 'développé haltères|dev haltères|développé couché haltères|dumbbell press|DB press|développé avec deux haltères|dev halt',
  'Développé décliné': 'dev décliné|développé décliné|DD|decline bench|decline press|dev decl',
  'Pompes': 'pompe|pompes|push-up|push ups|pushups|press-up|pompes classiques',
  'Pompes inclinées': 'pompes inclinées|pompes mains surélevées|incline push-up|pompes sur banc',
  'Écartés': 'écarté|écartés couchés|fly|chest fly|écartés pecs',
  'Écartés haltères': 'écarté haltères|dumbbell fly',
  'Tractions lestées': 'traction|tractions|pull-up|pullup|chin-up|chin up|chin ups|traction pronation|traction supination',
  'Tirage vertical': 'tirage vertical|tirage poitrine|lat pulldown|pulldown|tirage poulie haute',
  'Tirage nuque': 'tirage nuque|tirage vertical nuque',
  'Rowing': 'rowing|row|bent-over row|barbell row|rowing buste penché',
  'Tirage horizontal': 'tirage horizontal|tir horiz|rowing poulie|seated row|cable row|rowing assis',
  'Rowing un bras': 'rowing un bras|tirage unilatéral|one-arm row|single-arm row',
  'Rowing haltères': 'rowing haltères|rowing haltère|row haltères|dumbbell row|DB row',
  'Pull-over poulie': 'pull-over poulie|pullover poulie|cable pullover',
  'Pull-over': 'straight-arm pulldown|tirage bras tendus',
  'Développé militaire': 'dev militaire|DM|military press|shoulder press|overhead press|OHP|OVH|développé épaules',
  'Élévations latérales': 'élévations latérales|élév latérales|élévations côté|lateral raises|side raises|lat raises',
  'Oiseau': 'oiseau|élévations arrière|élévations postérieures|elev post|reverse fly|rear delt fly|bent-over lateral raise',
  'Face pull': 'face pull|facepull|tirage visage|tirage à la corde vers le visage|face-pulls',
  'Curl biceps': 'curl|curls|curl biceps|flexion biceps|biceps curl|arm curl|barbell curl|biceps curl barre|curl biceps barre|curl barre droite',
  'Curl marteau': 'curl marteau|hammer curl|curl prise neutre',
  'Curl marteau haltères': 'curl haltères prise marteau',
  'Curl biceps poulie': 'curl poulie|curl à la poulie|cable curl|cable biceps curl|curl poulie basse',
  'Dips lestés': 'dip|dips|dips triceps|répulsions aux barres',
  'Dips entre deux bancs': 'bench dips|dips entre deux bancs',
  'Extension triceps': 'extension triceps|pushdown|triceps pushdown|push down',
  'Extension triceps poulie': 'extension poulie',
  'Extension triceps au-dessus de la tête': 'extension au-dessus de la tête|extension triceps overhead|overhead triceps extension|extension nuque|French press',
  'Planche': 'planche|gainage|gainage ventral|plank|front plank',
  'Planche latérale': 'planche latérale|gainage latéral|side plank|plank latéral',
  'Dead bug': 'dead bug|deadbug|insecte mort|exercice du dead bug',
  'Crunch': 'crunch|crunchs|ab crunch',
  'Crunch poulie': 'crunch poulie|crunch à la poulie haute|cable crunch|kneeling cable crunch',
  'Sit-up': 'sit-up|relevé de buste',
  'Relevé de genoux': 'relevé de genoux|relevés de genoux|knee raises|hanging knee raise|montée de genoux suspendue',
  'Relevé de jambes': 'relevé de jambes',
  'Muscle up': 'muscle up|muscle ups|muscle-ups|MU',
  'Bulgarian Split Squat': 'fentes bulgares|fente bulgare|squat bulgare|split squat bulgare|Bulgarian split squat|bulgarian squat|bulgare|BSS',
  'Split Squat': 'split squat',
};

describe('synonymes d\'exercices', () => {
  it.each(Object.entries(GROUPS))('%s', (expected, names) => {
    const wrong = names.split('|').filter(x => n(x) !== expected).map(x => `${x} => ${n(x)}`);
    expect(wrong).toEqual([]);
  });

  it('un nom affiché reste reconnu comme lui-même', () => {
    const wrong = Object.keys(GROUPS).filter(x => n(x) !== x).map(x => `${x} => ${n(x)}`);
    expect(wrong).toEqual([]);
  });

  it('une version unilatérale reste à part', () => {
    expect(n('curl uni')).toBe('Curl biceps unilatéral');
    expect(n('row uni')).toBe('Rowing un bras');
    expect(n('rowing bûcheron')).toBe('Rowing bûcheron');
  });

  it('le matériel inclus dans le mouvement ne crée pas de variante', () => {
    expect(splitEquipmentVariant('goblet squat haltère')).toEqual({ base: 'Goblet Squat', variantLabel: null });
    expect(splitEquipmentVariant('tirage poulie haute')).toEqual({ base: 'Tirage vertical', variantLabel: null });
  });
});
