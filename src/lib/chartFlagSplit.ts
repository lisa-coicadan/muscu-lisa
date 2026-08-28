export interface FlaggableLinePoint {
  flagged?: boolean;
}

// Découpe une série ordonnée (points déjà triés chronologiquement) en deux couches Recharts
// alignées (même longueur, mêmes index donc mêmes positions x) : `solid` a la valeur du
// point flaggé mise à null (coupe la polyligne pleine des deux côtés de ce point), `dashed`
// ne garde que ce point et ses deux voisins chronologiques immédiats (tout le reste à null).
// Feed `solid` dans un <Line> normal et `dashed` dans un second <Line strokeDasharray="...">
// superposé : ensemble ils reconstituent la ligne complète, avec seulement le(s) segment(s)
// touchant le point flaggé en pointillés au lieu de plein.
//
// NB : les points voisins portent une valeur réelle DANS LES DEUX couches (nécessaire pour
// ancrer visuellement le segment pointillé) — un Tooltip par défaut affichera donc une entrée
// dupliquée à ces points-là. Mineur et rare (seulement aux abords immédiats d'un point
// flaggé) — pas corrigé ici pour ne pas complexifier le rendu.
export function buildFlagSplitSeries<T extends FlaggableLinePoint>(
  points: T[],
  valueKey: keyof T
): { solid: T[]; dashed: T[] } {
  const flaggedIdx = new Set<number>();
  points.forEach((p, i) => { if (p.flagged) flaggedIdx.add(i); });

  if (flaggedIdx.size === 0) return { solid: points, dashed: points.map(p => ({ ...p, [valueKey]: null })) };

  const keepInDashed = new Set<number>();
  flaggedIdx.forEach(i => {
    keepInDashed.add(i);
    if (i > 0) keepInDashed.add(i - 1);
    if (i < points.length - 1) keepInDashed.add(i + 1);
  });

  const solid = points.map((p, i) => (flaggedIdx.has(i) ? { ...p, [valueKey]: null } : p));
  const dashed = points.map((p, i) => (keepInDashed.has(i) ? p : { ...p, [valueKey]: null }));
  return { solid, dashed };
}
