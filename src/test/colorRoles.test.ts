import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// Règle de couleurs choisie le 30/11/2026 : magenta = agir et « où je suis », cyan = régler,
// vert = réussi, rouge = raté, ambre = attention, gris/blanc = lire. Appliquée d'abord à
// l'écran de séance.
const workout = readFileSync('src/components/WorkoutTab.tsx', 'utf-8');
const css = readFileSync('src/index.css', 'utf-8');
const ring = readFileSync('src/components/OrbitRing.tsx', 'utf-8');

describe('règle de couleurs — écran de séance', () => {
  it('n’emploie plus le violet', () => {
    expect(workout).not.toMatch(/accent-purple/);
  });

  it('ne met plus de magenta sur du texte à lire', () => {
    // Seule exception : le bandeau « Séance pour le … », qui dit où l'on est.
    const magentaText = workout.split('\n').filter(l => /(?<![-:])\btext-primary(?!-foreground)\b/.test(l));
    expect(magentaText).toHaveLength(1);
  });

  it('remplit les boutons de confirmation d’un magenta uni, sans dégradé', () => {
    const rule = css.match(/\.btn-neon \{[^}]*\}/)![0];
    expect(rule).toContain('background: hsl(var(--primary));');
    expect(rule).not.toMatch(/gradient|accent-(blue|purple)/);
  });

  it('dessine l’anneau des chronos en neutre', () => {
    expect(ring).not.toMatch(/hsl\(\d/);
  });
});

describe('règle de couleurs — records en vert', () => {
  const read = (f: string) => readFileSync(`src/components/${f}.tsx`, 'utf-8');

  it('écrit dans les Stats toutes les charges des records en blanc, vrai 1RM compris', () => {
    const stats = read('StatsTab');
    expect(stats).toContain('text-xl font-bold leading-tight tracking-tight text-foreground">{frWeight(pr.e1rm, name)}');
    expect(stats).toContain('text-success">{pr.reps} ×');
    expect(stats).toMatch(/Vrai 1RM : <strong className="[^"]*text-foreground">/);
  });

  it('écrit en vert la meilleure série réalisée de la fiche et « Nouveau niveau ! »', () => {
    // Haut de la fiche : le record théorique (1RM estimé) en blanc, la meilleure série réalisée en vert.
    const history = read('ExerciseHistory');
    expect(history).toMatch(/text-5xl font-bold leading-tight tabular-nums text-foreground">\s*\{formatKgNumber\(overallPR\)\}/);
    expect(history).toContain('font-semibold text-success">{overallPRSet.reps}');
    expect(read('SessionSummary')).toContain('text-success">Nouveau niveau !');
  });

  it.each(['StatsTab', 'ExerciseHistory', 'SessionSummary', 'SessionDetailView'])('ne remet aucun chiffre de record en magenta (%s)', file => {
    const recordLines = read(file).split('\n').filter(l => /\{pr(\.e1rm|\.reps)?\}|\{overallPR\}|Nouveau niveau/.test(l));
    expect(recordLines.filter(l => /\btext-primary\b/.test(l))).toEqual([]);
  });

  it('garde la couronne et le cadre en dégradé qui les font ressortir', () => {
    expect(read('StatsTab')).toMatch(/record-card/);
    expect(read('StatsTab')).toMatch(/<Crown size=\{16\} className="relative text-primary" \/>/);
    expect(read('SessionSummary')).toMatch(/record-card/);
  });
});

describe('règle de couleurs — drop set en bleu partout', () => {
  const files = ['WorkoutTab', 'SessionDetailView', 'SessionSummary', 'ExerciseHistory', 'SettingsPanel', 'SetupWizard', 'StatsTab', 'CalendarTab'];

  it.each(files)('aucun jaune sur ou autour d’un drop set (%s)', file => {
    const lines = readFileSync(`src/components/${file}.tsx`, 'utf-8').split('\n');
    // Les lignes qui nomment le drop set, et leurs voisines immédiates (case, icône, champs).
    const near = lines.filter((_, i) => /Drop set|Drop \{|dropSetStage|'dropSet'|stage \?|>Δ</.test(lines.slice(Math.max(0, i - 2), i + 3).join('\n')));
    expect(near.filter(l => /(text|bg|accent|border)-(accent-)?warning/.test(l))).toEqual([]);
  });

  it('colore en bleu les réglages de palier à l’accueil', () => {
    const wizard = readFileSync('src/components/SetupWizard.tsx', 'utf-8');
    expect(wizard).toMatch(/text-accent-blue">% \/ palier/);
    expect(wizard).toMatch(/text-accent-blue">reps \/ palier/);
  });
});

describe('règle de couleurs — page Statistiques', () => {
  const files = ['StatsUi', 'ForceSection', 'VolumeSection', 'CardioSection', 'RegularitySection']
    .map(f => `src/components/stats/${f}.tsx`);
  const source = files.map(f => readFileSync(f, 'utf-8')).join('\n');

  it('n’emploie ni violet, ni magenta de remplissage pour des données ou des boutons « Voir »', () => {
    expect(source).not.toMatch(/accent-purple|btn-neon|tone="(violet|magenta)"/);
  });

  it('dessine les données en bleu, le progrès en vert, la baisse en rouge', () => {
    // Bleu sauf demande contraire ; seule « Évolution par séance » est en blanc (maquette B choisie par Lisa).
    expect(source).toContain("lineTone = 'blue'");
    expect(source).toContain('stroke={color(lineTone)}');
    expect(source).not.toContain('lineTone="');
    const lines = readFileSync('src/components/stats/SessionLines.tsx', 'utf-8');
    expect(lines).toContain('lineTone="neutral"');
    expect(lines).toContain("pct > 0 ? 'text-success' : pct < 0 ? 'text-destructive'");
    expect(lines).not.toMatch(/accent-purple|btn-neon|text-primary|bg-primary/);
    expect(source).toContain("success: '--success', danger: '--destructive'");
  });

  it('écrit les menus (régler) en cyan, le tonnage et le meilleur 1RM en blanc', () => {
    expect(source).toContain("'bg-accent-blue/15 text-accent-blue'");
    expect(source).toContain('<span>{tons(');
    expect(source).toContain('<span>{frWeight(best.value, best.name)}');
  });
});
