// Calculateur de disques : ce qu'on met de CHAQUE côté d'une barre. Pur, sans React.
export const PLATES_KG = [20, 15, 10, 5, 2.5, 1.25];
/** Petits disques plus rares : seulement pour ce que les disques courants ne font pas. */
export const RARE_PLATES_KG = [2, 1, 0.5];
// Appoint minimal en disques rares, selon le reste (en quarts de kg) d'une division par 1,25 kg.
const RARE_TOP_UP = [0, 6, 2, 8, 4];
export const BAR_KG = 20;

export interface PlateLoad {
  /** Disques d'un côté, du plus lourd (contre la barre) au plus léger. */
  perSide: number[];
  /** Kg par côté qu'aucun disque ne permet de faire. */
  missingPerSide: number;
  belowBar: boolean;
}

export function platesPerSide(total: number, bar: number): PlateLoad {
  if (total < bar) return { perSide: [], missingPerSide: 0, belowBar: true };
  // En centièmes de kg : pas d'erreur d'arrondi sur les 1,25.
  const target = Math.round(((total - bar) / 2) * 100);
  let quarters = Math.floor(target / 25);
  // 0,25 et 0,75 kg par côté sont infaisables : on s'arrête juste en dessous.
  if (RARE_TOP_UP[quarters % 5] > quarters) quarters -= 1;
  const rare = RARE_TOP_UP[quarters % 5] * 25;
  const perSide = [
    ...fill(quarters * 25 - rare, PLATES_KG),
    ...fill(rare, RARE_PLATES_KG),
  ].sort((a, b) => b - a);
  return { perSide, missingPerSide: (target - quarters * 25) / 100, belowBar: false };
}

/** Du plus lourd au plus léger, jusqu'à `rest` (en centièmes de kg). */
function fill(rest: number, plates: number[]): number[] {
  const out: number[] = [];
  for (const plate of plates) {
    const size = plate * 100;
    while (rest >= size) {
      out.push(plate);
      rest -= size;
    }
  }
  return out;
}

/** Range en lignes de 3 au plus, équilibrées, les plus longues en haut : 5 → 3 + 2, 4 → 2 + 2. */
export function balancedRows<T>(items: T[], max = 3): T[][] {
  const rows: T[][] = [];
  const count = Math.ceil(items.length / max);
  for (let i = 0; rows.length < count;) {
    const size = Math.ceil((items.length - i) / (count - rows.length));
    rows.push(items.slice(i, i + size));
    i += size;
  }
  return rows;
}
