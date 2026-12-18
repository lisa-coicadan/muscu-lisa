// Dessins maison pour ce que la bibliothèque d'icônes n'a pas (ours, barre chargée).
// Même format que lucide (24 x 24, trait seul) : ProfileAvatar les transforme en icônes.
// Fichier de données pur, sans React.

export type IconNode = [string, Record<string, string>][];

// Contour « crinière » : n bosses régulières autour d'un cercle.
export const scallopPath = (cx: number, cy: number, radius: number, bumps: number): string => {
  const pt = (i: number) => {
    const a = (i / bumps) * Math.PI * 2 - Math.PI / 2;
    return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)].map(v => v.toFixed(2));
  };
  const chord = 2 * radius * Math.sin(Math.PI / bumps);
  const r = (chord * 0.62).toFixed(2);
  const [x0, y0] = pt(0);
  let d = `M${x0} ${y0}`;
  for (let i = 1; i <= bumps; i++) {
    const [x, y] = pt(i % bumps);
    d += `A${r} ${r} 0 0 1 ${x} ${y}`;
  }
  return `${d}z`;
};

const p = (d: string): [string, Record<string, string>] => ['path', { d }];
const dot = (x: number, y: number): [string, Record<string, string>] => ['path', { d: `M${x} ${y}h.01` }];
// Forme pleine (nez, yeux) : remplie de la couleur de l'icône.
const solid = (d: string): [string, Record<string, string>] => ['path', { d, fill: 'currentColor' }];
const rot = (d: string, deg: number): [string, Record<string, string>] => ['path', { d, transform: `rotate(${deg} 12 12)` }];

export const CUSTOM_ICON_SHAPES: Record<string, IconNode> = {
  // ---------- Animaux ----------
  bear: [
    ['circle', { cx: '6.2', cy: '5.8', r: '2.6' }],
    ['circle', { cx: '17.8', cy: '5.8', r: '2.6' }],
    ['circle', { cx: '12', cy: '13', r: '8.2' }],
    ['ellipse', { cx: '12', cy: '15.8', rx: '3.4', ry: '2.6' }],
    solid('M10.8 14.4h2.4l-1.2 1.5z'),
    dot(8.5, 11), dot(15.5, 11),
  ],
  // ---------- Muscu ----------
  barbell: [
    p('M2 12h20'),
    ['rect', { x: '5', y: '6', width: '3', height: '12', rx: '1' }],
    ['rect', { x: '16', y: '6', width: '3', height: '12', rx: '1' }],
    p('M3 9v6M21 9v6'),
  ],
};
