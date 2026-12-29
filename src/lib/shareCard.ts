// Image de séance partagée hors de l'appli (story 9:16, 1080 × 1920).
// Deux parties : `buildShareCard` (calculs purs, testés) et `drawShareCard` (dessin canvas).
import { SetLog, SessionLog } from './types';
import { BRAND_NAME } from './brandMark';
import { formatLoad } from './formatLoad';
import { formatWeightDisplay } from './exerciseNormalize';
import { formatRepsOrTime } from './timedExercise';
import { machineLabel } from './sessionCardio';
import { formatCardioDuration } from './cardio';

export interface ShareHighlight {
  name: string;
  /** « 80 kg × 5 » : la meilleure série de l'exercice. */
  label: string;
  /** Vrai seulement si le 1RM estimé dépasse tout ce qui a été fait avant (jamais en mode Simple). */
  record: boolean;
}

export interface ShareCardData {
  title: string;
  dateLabel: string;
  tonnage: number;
  /** % de tonnage vs la séance précédente du même type : renseigné seulement s'il est positif. */
  tonnageGainPct: number | null;
  minutes: number;
  sets: number;
  reps: number;
  highlights: ShareHighlight[];
  /** Tous les records de la séance, même hors des trois temps forts. */
  records: ShareHighlight[];
}

const isWorking = (s: SetLog) => s.completed && !s.isWarmup;

export interface BuildShareCardInput {
  session: SessionLog;
  dateLabel: string;
  groupedExercises: [string, SetLog[]][];
  earlierSessions: SessionLog[];
  totalVolume: number;
  /** Écart de tonnage (en %) avec la séance précédente du même type, s'il y en a une. */
  volDiff: number | null;
  e1rm: (set: SetLog) => number;
  /** Nombre de séries affiché, selon la règle commune (seriesCount.ts). */
  setCount: number;
  simple: boolean;
}

export function buildShareCard(input: BuildShareCardInput): ShareCardData {
  const { session, groupedExercises, earlierSessions, e1rm } = input;
  const working = session.sets.filter(isWorking);
  // Les séries au temps (gainage…) comptent des secondes, pas des répétitions.
  const scored = working.filter(s => !s.failed && !s.timed);

  const ranked = groupedExercises
    .map(([name, sets]) => {
      const candidates = sets.filter(s => isWorking(s) && !s.failed);
      if (candidates.length === 0) return null;
      const best = candidates.reduce((b, s) => (e1rm(s) > e1rm(b) || (e1rm(s) === e1rm(b) && s.reps > b.reps) ? s : b), candidates[0]);
      const score = e1rm(best);
      const before = earlierSessions
        .flatMap(es => es.sets)
        .filter(s => s.exerciseName === name && isWorking(s) && !s.failed && !s.otherMachine)
        .map(e1rm);
      const record = !input.simple && !best.otherMachine && before.length > 0 && score > Math.max(...before);
      return {
        score,
        item: { name, label: best.timed ? formatRepsOrTime(best) : `${formatWeightDisplay(best.weight, name)} × ${best.reps}`, record } as ShareHighlight,
      };
    })
    .filter((h): h is { score: number; item: ShareHighlight } => h !== null)
    .sort((a, b) => b.score - a.score)
    .map(h => h.item);
  const highlights = ranked.slice(0, 3);
  // Le cardio de fin de séance, sous les trois meilleurs mouvements.
  if (session.cardio?.length) {
    highlights.push({
      name: session.cardio.map(machineLabel).join(' + '),
      label: formatCardioDuration(session.cardio.reduce((n, c) => n + c.durationMinutes, 0)),
      record: false,
    });
  }

  const gain = input.volDiff !== null && Math.round(input.volDiff) >= 1 ? Math.round(input.volDiff) : null;

  return {
    title: session.workoutTypeName,
    dateLabel: input.dateLabel,
    tonnage: Math.round(input.totalVolume),
    tonnageGainPct: gain,
    minutes: session.duration || 0,
    sets: input.setCount,
    reps: scored.reduce((sum, s) => sum + (s.reps || 0), 0),
    highlights,
    records: ranked.filter(h => h.record),
  };
}

// ---------------------------------------------------------------------------
// Dessin
// ---------------------------------------------------------------------------

export interface ShareTheme {
  /** Triplets HSL bruts (« 262 83% 66% »), lus dans les variables CSS de l'appli. */
  background: string;
  foreground: string;
  muted: string;
  success: string;
  /** Couleur du type de séance. */
  accent: string;
}

const SANS = "'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace";
const W = 1080;
const H = 1920;
const PAD = 80;
const INNER = W - PAD * 2;

const hsl = (t: string, a = 1) => (a === 1 ? `hsl(${t})` : `hsl(${t} / ${a})`);

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function brandGradient(ctx: CanvasRenderingContext2D, x0: number, x1: number) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, 'hsl(189 94% 55%)');
  g.addColorStop(0.5, 'hsl(262 83% 66%)');
  g.addColorStop(1, 'hsl(322 100% 60%)');
  return g;
}

/** Raccourcit un texte avec « … » pour qu'il tienne dans `maxWidth` (police déjà posée sur ctx). */
export function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

/** Plus grande taille de police (≤ max) pour laquelle le texte tient en largeur. */
export function fitFontSize(measure: (size: number) => number, maxWidth: number, max: number, min: number): number {
  let size = max;
  while (size > min && measure(size) > maxWidth) size -= 4;
  return size;
}

/** Espacement entre lettres (absent des vieux navigateurs : alors ignoré). */
function setSpacing(ctx: CanvasRenderingContext2D, value: string) {
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = value;
}

/** Milliers séparés par un petit blanc dessiné à la main (la police mono en ferait un trou énorme). */
function groupedWidth(ctx: CanvasRenderingContext2D, text: string, gap: number): number {
  const groups = text.split(/[ \u00a0\u202f]/);
  return groups.reduce((w, g) => w + ctx.measureText(g).width, 0) + gap * (groups.length - 1);
}
function fillGrouped(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number) {
  text.split(/[ \u00a0\u202f]/).forEach(g => {
    ctx.fillText(g, x, y);
    x += ctx.measureText(g).width + gap;
  });
}

export function drawShareCard(canvas: HTMLCanvasElement, d: ShareCardData, theme: ShareTheme, logo: CanvasImageSource): void {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  // Un premier passage à blanc mesure le vide entre les chiffres et les temps forts,
  // le second le répartit entre les blocs pour que la page ne paraisse pas trouée.
  const probe = document.createElement('canvas');
  probe.width = W;
  probe.height = H;
  const free = render(probe.getContext('2d')!, d, theme, logo, 0);
  render(ctx, d, theme, logo, Math.min(Math.max(free, 0) / 3, 100));
}

/** Dessine toute l'image ; renvoie le vide (px) restant entre les chiffres clés et les temps forts. */
function render(ctx: CanvasRenderingContext2D, d: ShareCardData, theme: ShareTheme, logo: CanvasImageSource, extra: number): number {
  const fg = hsl(theme.foreground);
  const muted = hsl(theme.muted);

  // Fond + deux lueurs douces (violet en haut à droite, cyan à gauche)
  ctx.fillStyle = hsl(theme.background);
  ctx.fillRect(0, 0, W, H);
  const glowA = ctx.createRadialGradient(870, 230, 0, 870, 230, 760);
  glowA.addColorStop(0, 'rgba(139,92,246,0.34)');
  glowA.addColorStop(1, 'rgba(139,92,246,0)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, W, H);
  const glowB = ctx.createRadialGradient(0, 1350, 0, 0, 1350, 700);
  glowB.addColorStop(0, 'rgba(34,211,238,0.13)');
  glowB.addColorStop(1, 'rgba(34,211,238,0)');
  ctx.fillStyle = glowB;
  ctx.fillRect(0, 0, W, H);

  ctx.textBaseline = 'alphabetic';
  let y = 110;

  // Marque
  const logoSize = 78;
  ctx.drawImage(logo, PAD, y, logoSize, logoSize);
  ctx.font = `600 30px ${SANS}`;
  ctx.fillStyle = 'hsl(262 83% 66%)';
  ctx.fillText(BRAND_NAME, PAD + logoSize + 16, y + logoSize / 2 + 11);
  y += logoSize;

  // Nom de la séance : le plus gros possible (jusqu'à 140 px), réduit s'il est long
  const dot = 20;
  const titleMax = INNER - dot * 2 - 28;
  const titleSize = fitFontSize(s => { ctx.font = `700 ${s}px ${SANS}`; return ctx.measureText(d.title).width; }, titleMax, 140, 64);
  y += 70 + extra * 0.5 + titleSize * 0.78;
  ctx.fillStyle = hsl(theme.accent);
  ctx.beginPath();
  ctx.arc(PAD + dot, y - titleSize * 0.3, dot, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `700 ${titleSize}px ${SANS}`;
  ctx.fillStyle = fg;
  ctx.fillText(d.title, PAD + dot * 2 + 28, y);

  y += 56;
  ctx.font = `400 36px ${SANS}`;
  ctx.fillStyle = muted;
  ctx.fillText(d.dateLabel, PAD, y);

  // Tonnage
  y += 110 + extra;
  ctx.font = `600 34px ${SANS}`;
  ctx.fillStyle = muted;
  setSpacing(ctx, '7px');
  ctx.fillText('TONNAGE TOTAL', PAD, y);
  setSpacing(ctx, '0px');

  const numText = formatLoad(d.tonnage);
  const unitRatio = 0.36;
  const numSize = fitFontSize(s => {
    ctx.font = `700 ${s}px ${MONO}`;
    const n = groupedWidth(ctx, numText, s * 0.2);
    ctx.font = `600 ${s * unitRatio}px ${SANS}`;
    return n + 14 + ctx.measureText('kg').width;
  }, INNER, 250, 120);
  y += numSize * 0.92 + 24;
  ctx.font = `700 ${numSize}px ${MONO}`;
  const numGap = numSize * 0.2;
  const numW = groupedWidth(ctx, numText, numGap);
  ctx.fillStyle = brandGradient(ctx, PAD, PAD + numW);
  fillGrouped(ctx, numText, PAD, y, numGap);
  ctx.font = `600 ${numSize * unitRatio}px ${SANS}`;
  ctx.fillStyle = 'hsl(262 83% 66%)';
  ctx.fillText('kg', PAD + numW + 14, y);

  // Progression (seulement si positive)
  if (d.tonnageGainPct !== null) {
    y += 50;
    const text = `▲ +${d.tonnageGainPct} % vs séance précédente`;
    ctx.font = `600 38px ${SANS}`;
    const pw = ctx.measureText(text).width + 60;
    ctx.fillStyle = hsl(theme.success, 0.13);
    roundRect(ctx, PAD, y, pw, 76, 38);
    ctx.fill();
    ctx.strokeStyle = hsl(theme.success, 0.4);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = hsl(theme.success);
    ctx.fillText(text, PAD + 30, y + 52);
    y += 76;
  }

  // Trois chiffres clés
  y += 80 + extra;
  const kpis: [string, string][] = [];
  if (d.minutes > 0) kpis.push([String(d.minutes), 'minutes']);
  kpis.push([String(d.sets), d.sets > 1 ? 'séries' : 'série']);
  kpis.push([String(d.reps), d.reps > 1 ? 'répétitions' : 'répétition']);
  const gap = 22;
  const kw = (INNER - gap * (kpis.length - 1)) / kpis.length;
  const kh = 190;
  kpis.forEach(([value, label], i) => {
    const x = PAD + i * (kw + gap);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    roundRect(ctx, x, y, kw, kh, 40);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = `700 88px ${MONO}`;
    ctx.fillStyle = fg;
    ctx.fillText(value, x + 34, y + 102);
    ctx.font = `400 30px ${SANS}`;
    ctx.fillStyle = muted;
    ctx.fillText(label, x + 34, y + 154);
  });
  y += kh;

  // Temps forts : calés en bas, au-dessus de la barre
  let free = 0;
  if (d.highlights.length > 0) {
    const rowH = 104;
    const block = 56 + rowH * d.highlights.length;
    free = H - 100 - block - (y + 70);
    let hy = Math.max(y + 70, H - 100 - block);
    ctx.font = `600 30px ${SANS}`;
    ctx.fillStyle = muted;
    setSpacing(ctx, '6px');
    ctx.fillText('LES TEMPS FORTS', PAD, hy);
    setSpacing(ctx, '0px');
    hy += 26;
    d.highlights.forEach(h => {
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(PAD, hy);
      ctx.lineTo(W - PAD, hy);
      ctx.stroke();
      const base = hy + 66;
      ctx.font = `700 42px ${MONO}`;
      const labelW = ctx.measureText(h.label).width;
      const trophy = h.record ? 64 : 0;
      ctx.font = `600 46px ${SANS}`;
      const name = fitText(ctx, h.name, INNER - labelW - trophy - 40);
      ctx.fillStyle = fg;
      ctx.fillText(name, PAD, base);
      if (h.record) {
        const nw = ctx.measureText(name).width;
        ctx.font = `400 40px ${SANS}`;
        ctx.fillText('🏆', PAD + nw + 20, base - 2);
      }
      ctx.font = `700 42px ${MONO}`;
      ctx.fillStyle = hsl('189 94% 55%');
      ctx.fillText(h.label, W - PAD - labelW, base);
      hy += rowH;
    });
  }

  // Barre dégradée en bas
  ctx.fillStyle = brandGradient(ctx, 0, W);
  ctx.fillRect(0, H - 8, W, 8);
  return free;
}
