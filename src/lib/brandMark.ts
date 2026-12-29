/** Nom écrit sur les images partagées : le seul endroit à changer. */
export const BRAND_NAME = 'MUSCU LISA';

// Le logo : un haltère penché, un seul dégradé cyan → violet → magenta. Source unique pour
// l'écran d'accueil, l'image de séance partagée et les icônes (scripts/generate-icons.ts).
export const BRAND_ROTATION = 'rotate(-38 50 50)';
export const BRAND_STOPS = [
  { offset: '0%', color: 'hsl(189, 94%, 55%)' },
  { offset: '50%', color: 'hsl(262, 83%, 66%)' },
  { offset: '100%', color: 'hsl(322, 100%, 60%)' },
];
export const BRAND_GRADIENT = { x1: 12, y1: 50, x2: 88, y2: 50 };

// Dans un carré de 100 : barre, puis disques extérieur et intérieur de chaque côté.
export const BRAND_RECTS = [
  { x: 28, y: 45.5, width: 44, height: 9 },
  { x: 12, y: 36, width: 9, height: 28 },
  { x: 23, y: 27, width: 13, height: 46 },
  { x: 64, y: 27, width: 13, height: 46 },
  { x: 79, y: 36, width: 9, height: 28 },
].map(r => ({ ...r, rx: Math.min(r.width, r.height) / 2 }));

/** Le logo en texte SVG, sans fond. `fill` remplace le dégradé (icône de la version d'essai). */
export function brandMarkSvg(fill?: string): string {
  const stops = BRAND_STOPS.map(s => `<stop offset="${s.offset}" stop-color="${s.color}"/>`).join('');
  const { x1, y1, x2, y2 } = BRAND_GRADIENT;
  const rects = BRAND_RECTS.map(r => `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" rx="${r.rx}" fill="${fill ?? 'url(#flow)'}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="flow" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" gradientUnits="userSpaceOnUse">${stops}</linearGradient></defs><g transform="${BRAND_ROTATION}">${rects}</g></svg>`;
}
