// Dessin des autocollants de story (canvas, fond transparent). La hauteur s'adapte au contenu.
import { BODY } from './bodyPaths';
import { BRAND_NAME } from './brandMark';
import { drawShareCard, fitFontSize, fitText, type ShareTheme } from './shareCard';
import { datesOfYear, type YearDay } from './yearView';
import { yearCell, type MuscleSets, type Stat, type StoryCard } from './storyCards';
import type { Muscle } from './muscles';

export interface StoryTheme extends ShareTheme {
  /** Triplets HSL bruts, comme le reste du thème. */
  muscle: string;
  body: string;
  /** L'année en points : muscu, cardio, deload. */
  strength: string;
  cardio: string;
  deload: string;
}
export interface StoryDrawOptions { theme: StoryTheme; logo: CanvasImageSource; pseudo?: string; female: boolean }

const W = 1080;
const PAD = 72;
const INNER = W - PAD * 2;
const GAP = 52;
const WHITE = '#ffffff';
const MONTH_NAMES = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const SANS = "'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif";
const font = (weight: number, size: number) => `${weight} ${size}px ${SANS}`;
const hsl = (t: string, a = 1) => `hsl(${t} / ${a})`;

type Ctx = CanvasRenderingContext2D;
interface Block { height: number; draw: (y: number) => void }

function text(ctx: Ctx, value: string, x: number, y: number, weight: number, size: number, align: CanvasTextAlign = 'left', color = WHITE) {
  ctx.font = font(weight, size);
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

/** Texte sur une ligne : d'abord plus petit, puis coupé par « … ». */
function fitted(ctx: Ctx, value: string, weight: number, max: number, min: number, width: number) {
  const size = fitFontSize(s => { ctx.font = font(weight, s); return ctx.measureText(value).width; }, width, max, min);
  ctx.font = font(weight, size);
  return { size, value: fitText(ctx, value, width) };
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function figure(ctx: Ctx, side: 'front' | 'back', muscles: MuscleSets, cx: number, y: number, height: number, o: StoryDrawOptions) {
  const view = BODY[o.female ? 'female' : 'male'][side];
  const [vx, vy, vw, vh] = view.viewBox.split(/\s+/).map(Number);
  const scale = height / vh;
  const top = Math.max(1, ...Object.values(muscles).map(n => n ?? 0));
  const color = (m: Muscle | null) => {
    const n = m ? muscles[m] ?? 0 : 0;
    // Même idée que le petit corps du récap : plus de séries, plus foncé.
    return n > 0 ? hsl(o.theme.muscle, 0.45 + 0.55 * Math.min(n / Math.min(top, 4), 1)) : null;
  };
  ctx.save();
  ctx.translate(cx - (vw * scale) / 2, y);
  ctx.scale(scale, scale);
  ctx.translate(-vx, -vy);
  view.parts.forEach(p => {
    const tint = color(p.muscle);
    p.d.forEach(d => {
      const path = new Path2D(d);
      ctx.fillStyle = hsl(o.theme.body, p.hair ? 0.45 : 1);
      ctx.fill(path);
      if (tint) { ctx.fillStyle = tint; ctx.fill(path); }
    });
  });
  ctx.restore();
}

const titleBlock = (ctx: Ctx, title: string): Block => {
  const t = fitted(ctx, title, 700, 88, 52, INNER);
  return { height: 88, draw: y => text(ctx, t.value, W / 2, y + 72, 700, t.size, 'center') };
};
const bodyBlock = (ctx: Ctx, muscles: MuscleSets, o: StoryDrawOptions): Block => ({
  height: 570,
  draw: y => { figure(ctx, 'front', muscles, W / 2 - 170, y, 570, o); figure(ctx, 'back', muscles, W / 2 + 170, y, 570, o); },
});
const statRow = (ctx: Ctx, stats: Stat[]): Block => {
  const measure = (size: number) => {
    const widths = stats.map(s => {
      ctx.font = font(700, size); const v = ctx.measureText(s.value).width;
      ctx.font = font(500, 42); return Math.max(v, ctx.measureText(s.label).width);
    });
    return { widths, total: widths.reduce((a, b) => a + b, 0) + 70 * (stats.length - 1) };
  };
  const size = fitFontSize(s => measure(s).total, INNER, 74, 44);
  return {
    height: 130,
    draw: y => {
      const { widths, total } = measure(size);
      let x = (W - total) / 2;
      stats.forEach((s, i) => {
        text(ctx, s.label, x + widths[i] / 2, y + 40, 500, 42, 'center');
        text(ctx, s.value, x + widths[i] / 2, y + 118, 700, size, 'center');
        x += widths[i] + 70;
      });
    },
  };
};

/** Un jour de l'année : rose muscu, bleu cardio, les deux moitié-moitié en diagonale, comme à l'écran. */
function yearDot(ctx: Ctx, cx: number, cy: number, r: number, day: YearDay | undefined, o: StoryDrawOptions) {
  const dot = (color: string, from = 0, to = Math.PI * 2) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, from, to);
    ctx.fillStyle = color;
    ctx.fill();
  };
  const strength = hsl(day?.deload ? o.theme.deload : o.theme.strength);
  if (day?.strength && day.cardio) {
    dot(strength, Math.PI * 0.75, Math.PI * 1.75);
    dot(hsl(o.theme.cardio), Math.PI * 1.75, Math.PI * 2.75);
  } else dot(day?.strength ? strength : day?.cardio ? hsl(o.theme.cardio) : 'rgba(255,255,255,0.16)');
}

function contentBlocks(ctx: Ctx, card: Exclude<StoryCard, { kind: 'neon' }>, o: StoryDrawOptions): Block[] {
  switch (card.kind) {
    case 'muscles':
      return [titleBlock(ctx, card.title), bodyBlock(ctx, card.muscles, o), statRow(ctx, card.stats)];
    case 'cardio':
      return [
        { height: 230, draw: y => text(ctx, card.emoji, W / 2, y + 190, 400, 210, 'center') },
        titleBlock(ctx, card.title), statRow(ctx, card.stats),
      ];
    case 'seance': {
      const body = Object.values(card.muscles).some(n => (n ?? 0) > 0);
      const width = INNER - (body ? 210 : 0);
      const title = fitted(ctx, card.title, 700, 76, 48, width);
      const row = 78;
      const list = 110 + card.lines.length * row;
      const height = Math.max(list, body ? 720 : 0);
      return [{
        height,
        draw: y => {
          let ly = y + (height - list) / 2;
          text(ctx, title.value, PAD, ly + 64, 700, title.size);
          ly += 110;
          card.lines.forEach(l => {
            const indent = l.count ? 100 : 0;
            if (l.count) text(ctx, l.count, PAD, ly + 54, 700, 50, 'left', '#ff7cc0');
            const name = fitted(ctx, l.name, 500, 50, 38, width - indent);
            text(ctx, name.value, PAD + indent, ly + 54, 500, name.size);
            ly += row;
          });
          if (body) {
            const by = y + (height - 720) / 2;
            figure(ctx, 'front', card.muscles, W - PAD - 85, by, 350, o);
            figure(ctx, 'back', card.muscles, W - PAD - 85, by + 370, 350, o);
          }
        },
      }];
    }
    case 'chiffres':
      return card.stats.map(s => ({
        height: 188,
        draw: y => {
          const v = fitted(ctx, s.value, 700, 120, 70, INNER);
          text(ctx, s.label, W / 2, y + 42, 500, 44, 'center');
          text(ctx, v.value, W / 2, y + 170, 700, v.size, 'center');
        },
      }));
    case 'record': {
      const many = card.records.length > 1;
      const [big, small] = card.records.length > 3 ? [84, 44] : many ? [120, 54] : [176, 74];
      return [
        { height: 180, draw: y => {
          text(ctx, '🏆', PAD, y + 130, 400, 140);
          text(ctx, many ? `${card.records.length} nouveaux records` : 'Nouveau record', PAD + 190, y + 104, 600, 56);
        } },
        ...card.records.map(r => ({
          height: big + small + 20,
          draw: (y: number) => {
            const label = fitted(ctx, r.label, 700, big, 60, INNER);
            const name = fitted(ctx, r.name, 600, small, 38, INNER);
            text(ctx, label.value, PAD, y + big * 0.82, 700, label.size);
            text(ctx, name.value, PAD, y + big + small * 0.9, 600, name.size);
          },
        })),
      ];
    }
    case 'niveau': {
      const name = fitted(ctx, card.equipment ? `${card.exercise} · ${card.equipment}` : card.exercise, 600, 74, 44, INNER);
      const series = fitted(ctx, card.series, 700, 176, 90, INNER);
      const bar = (INNER - 4 * 14) / 5;
      const { level } = card;
      return [
        { height: 180, draw: y => { text(ctx, '🏆', PAD, y + 130, 400, 140); text(ctx, 'Mon record', PAD + 190, y + 104, 600, 56); } },
        { height: 270, draw: y => { text(ctx, series.value, PAD, y + 144, 700, series.size); text(ctx, name.value, PAD, y + 243, 600, name.size); } },
        ...(level ? [{ height: 262, draw: (y: number) => {
          text(ctx, level.estimated ? 'Niveau estimé' : 'Niveau', PAD, y + 44, 500, 44);
          const label = fitted(ctx, level.name, 700, 130, 90, INNER);
          text(ctx, label.value, PAD, y + 170, 700, label.size, 'left', hsl(level.color));
          for (let i = 0; i < 5; i++) {
            rounded(ctx, PAD + i * (bar + 14), y + 226, bar, 24, 12);
            ctx.fillStyle = i <= level.rank ? hsl(o.theme.success) : 'rgba(255,255,255,0.3)';
            ctx.fill();
          }
        } }] : []),
      ];
    }
    case 'semaine': {
      const cell = 124;
      const width = cell * 7 + 40;
      const left = (W - width) / 2;
      const worked = Object.values(card.muscles).some(n => (n ?? 0) > 0);
      return [
        ...(worked ? [bodyBlock(ctx, card.muscles, o)] : []),
        { height: 206, draw: y => {
          ctx.fillStyle = 'rgba(10,10,15,0.5)';
          rounded(ctx, left, y, width, 206, 100);
          ctx.fill();
          card.days.forEach((d, i) => {
            const cx = left + 20 + cell * (i + 0.5);
            text(ctx, d.letter, cx, y + 62, 600, 44, 'center');
            ctx.beginPath();
            ctx.arc(cx, y + 130, 47, 0, Math.PI * 2);
            ctx.fillStyle = d.done ? hsl(o.theme.success) : 'rgba(255,255,255,0.2)';
            ctx.fill();
            if (!d.done) return;
            ctx.beginPath();
            ctx.moveTo(cx - 19, y + 131); ctx.lineTo(cx - 5, y + 145); ctx.lineTo(cx + 20, y + 116);
            ctx.strokeStyle = WHITE; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            ctx.stroke();
          });
        } },
        { height: 60, draw: y => {
          const count = `${card.total} séance${card.total > 1 ? 's' : ''}`;
          text(ctx, `${count} ${card.current ? 'ces 7 derniers jours' : 'en 7 jours'}`, W / 2, y + 46, 600, 52, 'center');
        } },
      ];
    }
    case 'annee': {
      const step = (INNER - 40) / 53;
      return [{
        height: 400,
        draw: y => {
          // Cadre sombre : sur une photo, les petits points seuls seraient illisibles.
          ctx.fillStyle = 'rgba(10,10,15,0.86)';
          rounded(ctx, PAD - 32, y, INNER + 64, 400, 44);
          ctx.fill();
          text(ctx, String(card.year), PAD + 20, y + 88, 700, 72);
          text(ctx, `${card.total} séance${card.total > 1 ? 's' : ''}`, W - PAD - 20, y + 84, 600, 46, 'right');
          const top = y + 200;
          'JFMAMJJASOND'.split('').forEach((letter, m) => {
            const { col } = yearCell(`${card.year}-${String(m + 1).padStart(2, '0')}-01`);
            text(ctx, letter, PAD + 20 + col * step, top - 22, 500, 30);
          });
          for (let t = Date.UTC(card.year, 0, 1); new Date(t).getUTCFullYear() === card.year; t += 86_400_000) {
            const date = new Date(t).toISOString().slice(0, 10);
            const { col, row } = yearCell(date);
            yearDot(ctx, PAD + 20 + col * step + 7.5, top + row * 23 + 10, 7.6, card.marks[date], o);
          }
        },
      }];
    }
    case 'mois': {
      const step = 39;
      const month = 312;
      const height = 236 + month * 4;
      const left = PAD + 20;
      const between = (INNER - 40 - step * 7 * 3) / 2;
      return [{
        height,
        draw: y => {
          ctx.fillStyle = 'rgba(10,10,15,0.86)';
          rounded(ctx, PAD - 32, y, INNER + 64, height, 44);
          ctx.fill();
          text(ctx, String(card.year), left, y + 98, 700, 84);
          text(ctx, `${card.total} séance${card.total > 1 ? 's' : ''}`, W - left, y + 94, 600, 50, 'right');
          let x = left;
          ([[card.strength, 'muscu', o.theme.strength], [card.cardio, 'cardio', o.theme.cardio]] as const).filter(([n]) => n > 0).forEach(([n, label, color]) => {
            ctx.beginPath();
            ctx.arc(x + 13, y + 154, 13, 0, Math.PI * 2);
            ctx.fillStyle = hsl(color);
            ctx.fill();
            text(ctx, `${n} ${label}`, x + 40, y + 168, 500, 40);
            x += 40 + ctx.measureText(`${n} ${label}`).width + 50;
          });
          MONTH_NAMES.forEach((name, m) => text(ctx, name, left + (m % 3) * (step * 7 + between), y + 250 + Math.floor(m / 3) * month, 600, 34));
          datesOfYear(card.year).forEach(date => {
            const m = Number(date.slice(5, 7)) - 1;
            const start = yearCell(`${date.slice(0, 8)}01`).row;
            const cell = Number(date.slice(8)) - 1 + start;
            yearDot(ctx,
              left + (m % 3) * (step * 7 + between) + (cell % 7 + 0.5) * step,
              y + 270 + Math.floor(m / 3) * month + (Math.floor(cell / 7) + 0.5) * step,
              step * 0.42, card.marks[date], o);
          });
        },
      }];
    }
  }
}

const footer = (ctx: Ctx, o: StoryDrawOptions): Block => ({
  height: 84,
  draw: y => {
    ctx.drawImage(o.logo, PAD, y, 84, 84);
    text(ctx, BRAND_NAME, PAD + 100, y + 57, 700, 42);
    if (!o.pseudo) return;
    ctx.font = font(700, 42);
    const room = INNER - 100 - ctx.measureText(BRAND_NAME).width - 40;
    const name = fitted(ctx, `@${o.pseudo}`, 500, 44, 30, room);
    text(ctx, name.value, W - PAD, y + 57, 500, name.size, 'right');
  },
});

export function drawStoryCard(canvas: HTMLCanvasElement, card: StoryCard, o: StoryDrawOptions): void {
  if (card.kind === 'neon') { drawShareCard(canvas, card.data, o.theme, o.logo); return; }
  // Tout est d'abord dessiné sur un calque, puis posé d'un coup avec une ombre douce : le blanc
  // reste lisible sur une photo claire, et les tracés du corps ne s'assombrissent pas entre eux.
  const layer = document.createElement('canvas');
  layer.width = W;
  const probe = layer.getContext('2d')!;
  const blocks = [...contentBlocks(probe, card, o), footer(probe, o)];
  const height = Math.ceil(PAD * 2 + blocks.reduce((h, b) => h + b.height, 0) + GAP * (blocks.length - 1));
  layer.height = height; // efface le calque, les mesures sont déjà prises
  let y = PAD;
  blocks.forEach(b => { b.draw(y); y += b.height + GAP; });

  canvas.width = W;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 3;
  ctx.drawImage(layer, 0, 0);
}
