import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('réglage « Réduire les animations » du téléphone', () => {
  const css = readFileSync('src/index.css', 'utf-8');
  const start = css.indexOf('Réglage « Réduire les animations »');
  const block = css.slice(start, css.indexOf('Pop-ups (maquette', start));

  it('existe, et coupe animations et transitions pour tous les éléments', () => {
    expect(start).toBeGreaterThan(-1);
    expect(block).toMatch(/\*,\s*\*::before,\s*\*::after/);
    expect(block).toContain('animation-duration: 0.01ms !important');
    expect(block).toContain('animation-iteration-count: 1 !important');
    expect(block).toContain('transition-duration: 0.01ms !important');
  });

  it('laisse la coche « Séance enregistrée » visible (sinon elle finit transparente)', () => {
    expect(block).toMatch(/\.animate-saved-veil,\s*\.animate-saved-pop\s*\{\s*animation: none !important/);
  });
});

describe('écran Réglages : arrive de la droite, comme il se referme', () => {
  const source = readFileSync('src/components/SettingsPanel.tsx', 'utf-8');
  it('utilise le glissement latéral (page-in), pas celui du bas, et respecte le réglage du téléphone', () => {
    const line = source.split('\n').find(l => l.includes('fixed inset-0 z-40 bg-background overflow-y-auto overscroll-contain'))!;
    expect(line).toContain('animate-page-in');
    expect(line).toContain('motion-reduce:animate-none');
    expect(line).not.toContain('animate-slide-up');
  });
});

describe('Cluster et EMOM : roses comme le 5/3/1', () => {
  it('récap de séance et choix de méthode du démarrage n\'utilisent plus le violet pour le Cluster', () => {
    const recap = readFileSync('src/components/SessionSummary.tsx', 'utf-8');
    expect(recap).toContain("const methodColorClass = 'text-primary';");
    const wizard = readFileSync('src/components/SetupWizard.tsx', 'utf-8');
    expect(wizard).toContain("cluster: 'text-primary bg-primary/10 border-primary/20'");
    expect(wizard).toContain("emom: 'text-primary bg-primary/10 border-primary/20'");
  });
});

describe('plus de pulsation en boucle', () => {
  it.each(['RestTimer', 'SetupWizard', 'Onboarding', 'StatsTab'])('%s : aucun halo qui bat sans fin', name => {
    expect(readFileSync(`src/components/${name}.tsx`, 'utf-8')).not.toContain('animate-pulse-glow');
  });
});

describe('pop-ups et pages : jamais d\'apparition brutale', () => {
  const has = (file: string, snippet: string, cls: string) => {
    const line = readFileSync(`src/components/${file}.tsx`, 'utf-8').split('\n').find(l => l.includes(snippet));
    expect(line, `${file} : ${snippet}`).toBeDefined();
    expect(line).toContain(cls);
  };
  it('confirmation de la liste de séances : fondu', () => has('SessionList', 'role="alertdialog"', 'animate-fade-in'));
  it('feuille du compte : voile en fondu', () => has('AccountFlow', 'z-50 flex items-end justify-center bg-black/70', 'animate-tab-fade'));
  it('page de l\'onglet Amis : fondu d\'onglet', () => has('FriendsTab', 'min-h-[100dvh] flex flex-col gap-4', 'animate-tab-fade'));
  it('sous-page Amis/Compte : arrive de la droite', () => has('FriendsTab', 'fixed inset-0 z-40 bg-background', 'animate-page-in'));
  it('badge de sauvegarde en ligne : fondu', () => has('AutoSyncBadge', 'pointer-events-none fixed', 'animate-tab-fade'));
});
