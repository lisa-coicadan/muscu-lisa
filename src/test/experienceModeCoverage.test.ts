import { describe, it, expect } from 'vitest';

// Garde-fou « rien d'oublié » du mode Simple / Complet : tout écran qui utilise un élément
// d'optimisation (RPE, effort, difficulté, méthodes, Training Max, test 1RM, deload, records
// de force) doit connaître le mode Simple. Si un nouvel écran en importe un sans traiter le
// mode, ce test échoue et force à décider.
const sources = import.meta.glob('../components/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const ADVANCED = [
  /from '\.\/RpeSlider'/, /from '\.\/EffortPicker'/, /from '\.\/LegacyDifficulty'/,
  /from '\.\/ProgramCard'/, /from '@\/lib\/deload'/, /from '@\/lib\/trainingMax'/,
  /from '@\/lib\/oneRepMaxTest'/, /from '@\/lib\/strengthStandards'/, /from '@\/lib\/cluster'/, /from '@\/lib\/emom'/,
];
// Briques d'affichage elles-mêmes (le mode est décidé par l'écran qui les place) et écrans
// volontairement identiques dans les deux modes.
const EXEMPT = new Set(['EffortPicker', 'RpeSlider', 'LegacyDifficulty', 'ProgramCard',
  // Caché en Simple par Réglages et par Stats : vérifié dans SettingsPanel.test.tsx et StatsTab.test.tsx.
  'ForceExercisesPicker',
  // Briques de DeloadCard et DeloadPage, qui décident du mode.
  'DeloadParts']);

describe('mode Simple / Complet — couverture de tous les écrans', () => {
  const screens = Object.entries(sources)
    .filter(([path]) => !path.includes('.test.'))
    .map(([path, src]) => [path.split('/').pop()!.replace('.tsx', ''), src] as const)
    .filter(([name]) => !EXEMPT.has(name));

  it('trouve bien les écrans à vérifier', () => {
    expect(screens.length).toBeGreaterThan(10);
  });

  it.each(screens.filter(([, src]) => ADVANCED.some(re => re.test(src))))(
    '%s utilise des options avancées et gère le mode Simple',
    (name, src) => {
      expect(src, `${name} importe une option avancée sans jamais tester le mode Simple`).toMatch(/isSimpleMode|\bsimple\b/);
    },
  );

  it('chaque écran qui place un RpeSlider / EffortPicker / LegacyDifficulty le conditionne par le mode', () => {
    for (const [name, src] of screens) {
      if (!/<(RpeSlider|EffortPicker|LegacyDifficulty)\b/.test(src)) continue;
      expect(src, `${name} affiche un sélecteur d'effort sans condition Simple`).toMatch(/isSimpleMode|\bsimple\b/);
    }
  });
});
