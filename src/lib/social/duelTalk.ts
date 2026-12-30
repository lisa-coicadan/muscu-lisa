// « Qui est le plus fort ? » : l'ordre d'affichage, les kilos qu'il reste, et la phrase du haut (validées par Lisa, 29/12/2026).
import { bodyweightTonnageFraction, splitEquipmentVariant } from '@/lib/exerciseNormalize';
import { likelyEquipment } from '@/lib/equipment';
import type { DuelRow, Side } from './profile';

/** Qui gagne la ligne : à gabarit égal si on le sait, sinon à la charge. */
export const winner = (r: DuelRow): Side => r.fair ?? r.load;

/** D'abord mes victoires (la plus nette en tête) puis les égalités, à part ce qui me manque (le plus proche en tête). */
export function splitDuel(rows: DuelRow[]): { ahead: DuelRow[]; behind: DuelRow[] } {
  const gap = (r: DuelRow, unknown = 0) => (winner(r) === 'same' ? 0 : r.gap ?? unknown);
  return {
    ahead: rows.filter((r) => winner(r) !== 'them').sort((a, b) => Number(winner(b) === 'me') - Number(winner(a) === 'me') || gap(b) - gap(a)),
    behind: rows.filter((r) => winner(r) === 'them').sort((a, b) => gap(a, 1000) - gap(b, 1000)),
  };
}

/** Au-delà de cet écart, on montre la prochaine marche plutôt que le total : « Encore 55 kg » décourage (choix de Lisa). */
const FAR_KG = 10;
const isDumbbell = (key: string) => { const likely = likelyEquipment(key); return / Haltères/.test(key) || (likely.length === 1 && likely[0] === 'halteres'); };
/** Barre : de 2,5 en 2,5. Haltères : de 1 en 1, puis de 2 en 2 à partir de 10 kg. */
const stepFor = (key: string, kg: number) => (!isDumbbell(key) ? 2.5 : kg < 10 ? 1 : 2);

/** Ce qu'il me reste à faire : les kilos (`left`) si c'est proche, sinon la prochaine charge à essayer (`next`). */
export function goalFor(r: DuelRow, bodyweightKg?: number | null, boost = 1): { left: number } | { next: number } | undefined {
  const left = kilosLeft(r, bodyweightKg, boost);
  if (!left) return undefined;
  if (left <= FAR_KG) return { left };
  const step = stepFor(r.key, r.mine.w);
  return { next: Math.floor(r.mine.w / step + 1 + 1e-6) * step };
}

/** À gabarit égal, chacun est représenté par la série qui a donné l'écart : sinon les charges affichées contrediraient le %. */
export const bestSets = (r: DuelRow): DuelRow => (!r.fair ? r : { ...r, mine: { ...r.mine, ...r.mine.top }, theirs: { ...r.theirs, ...r.theirs.top } });

/**
 * Ma force au gabarit et au genre de l'ami, pour autant de répétitions que lui : sa charge, plus ou moins l'écart affiché.
 * Au poids du corps, le calcul porte aussi sur son corps (milieu de sa tranche de 10 kg). `undefined` : on ne sait pas.
 */
export function atTheirSize(r: DuelRow, theirClass?: number): number | undefined {
  if (!r.fair || r.gap === undefined) return undefined;
  const part = bodyweightTonnageFraction(r.key);
  if (part && theirClass === undefined) return undefined;
  const body = part ? part * (theirClass! + 5) : 0;
  const ratio = 1 + r.gap / 100;
  const kg = (body + r.theirs.w) * (r.fair === 'me' ? ratio : 1 / ratio) - body;
  // Au kilo près, au demi-kilo pour les petites charges : l'écart d'au moins 5 % reste toujours visible.
  return r.fair === 'same' ? r.theirs.w : Math.abs(kg) < 10 ? Math.round(kg * 2) / 2 : Math.round(kg);
}

const ROUNDING = 2.5;
/**
 * Kilos à ajouter à ma charge, aux mêmes répétitions, pour passer devant à gabarit égal. Au poids du corps, l'écart porte
 * sur tout ce qui est soulevé (corps compris). `boost` : ma meilleure série vaut parfois mieux que ma plus lourde.
 * `undefined` : écart ou poids du corps inconnu.
 */
export function kilosLeft(r: DuelRow, bodyweightKg?: number | null, boost = 1): number | undefined {
  if (r.fair !== 'them' || !r.gap) return undefined;
  const part = bodyweightTonnageFraction(r.key);
  if (part && !bodyweightKg) return undefined;
  // L'écart est arrondi à 5 % près : on vise le haut de l'arrondi, pour ne pas annoncer trop peu.
  const add = (part * (bodyweightKg ?? 0) + r.mine.w) * (boost * (1 + (r.gap + ROUNDING) / 100) - 1);
  if (!(add > 0)) return undefined;
  // Une charge qui existe à la salle : on arrondit la charge visée, pas la différence.
  if (part) return Math.ceil(add / 2.5 - 1e-6) * 2.5;
  const goal = r.mine.w + add;
  const step = stepFor(r.key, goal);
  const next = Math.ceil(goal / step - 1e-6) * step;
  return Math.round((next - r.mine.w) * 100) / 100;
}

/** « Au squat », « Aux tractions lestées » ; sinon « Presse : » (le genre du nom n'est pas connu). */
function at(key: string): [at: string, the: string] {
  const name = splitEquipmentVariant(key).base.replace(/( ·)? unilatéral$/, '');
  const low = name.charAt(0).toLowerCase() + name.slice(1);
  if (/^(Squat|Développé|Soulevé|Hip thrust|Curl|Rowing|Front squat|Goblet)/i.test(name)) return [`Au ${low},`, `Le ${low}, c’est`];
  if (/^(Tractions|Dips|Pompes|Fentes|Élévations)/i.test(name)) return [`Aux ${low},`, `Les ${low}, c’est`];
  return [`${name} :`, `${name} : ici, c’est`];
}

const CLOSE = 10, FAR = 50, FIRST_SESSIONS = 5;

/** La phrase du haut. Elle change chaque jour (`day`), jamais pendant qu'on regarde. */
export function duelLine(rows: DuelRow[], name: string, { female, sessions, day = 0 }: { female?: boolean; sessions?: number; day?: number } = {}): string {
  const wins = rows.filter((r) => winner(r) === 'me');
  const losses = rows.filter((r) => winner(r) === 'them');
  const pick = (...lines: string[]) => lines[((day % lines.length) + lines.length) % lines.length];
  if (losses.length && !wins.length && sessions !== undefined && sessions <= FIRST_SESSIONS) return pick('Première charge notée. Elle ne sait pas ce qui l’attend 😌', `Point de départ posé. ${name} peut commencer à regarder derrière 👀`, 'Premier chiffre noté. Il va vite se sentir seul 🥹');
  if ((losses.length || !wins.length) && rows.every((r) => r.fair && (r.gap ?? 0) <= CLOSE)) return pick('Si serré que la barre hésite encore 🤏', 'Ça se joue à un bon petit-déjeuner 🥐');
  if (wins.length > losses.length) return pick(`Tu es devant. Reste sympa, ${name} sait où tu t’entraînes 😇`, 'Tu es devant. Évite juste de siffloter 😙', `Tu es devant. Fais semblant d’être ${female ? 'surprise' : 'surpris'} 🎭`);
  if (wins.length) {
    const [where, the] = at(splitDuel(rows).ahead[0].key);
    return pick(`${where} ${name} prend des notes 📝`, `${the} chez toi 🏠`);
  }
  if (!losses.length) return 'Si serré que la barre hésite encore 🤏';
  if (losses.every((r) => (r.gap ?? 0) >= FAR)) return pick('La salle ferme tard, tu as le temps 🌙', 'Je n’ai rien vu, je regardais les disques 🙈');
  return pick('Les courbatures, elles, vous traitent pareil 🤝', `La barre de ${name} est lourde. Surtout à ranger 🙃`, `${name} ferait bien de profiter de la vue 😏`, `${name} a pris de l’avance. Toi, tu as pris goût 😌`);
}
