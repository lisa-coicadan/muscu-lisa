// Calculateur de disques : ce qu'on met de CHAQUE côté d'une barre. Pur, sans React.
export const PLATES_KG = [20, 15, 10, 5, 2.5, 1.25];
export const BAR_WEIGHTS_KG = [20, 15, 10, 7.5];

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
  let rest = Math.round(((total - bar) / 2) * 100);
  const perSide: number[] = [];
  for (const plate of PLATES_KG) {
    const size = plate * 100;
    while (rest >= size) {
      perSide.push(plate);
      rest -= size;
    }
  }
  return { perSide, missingPerSide: rest / 100, belowBar: false };
}
