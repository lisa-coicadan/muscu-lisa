// Le hook « testé sur dev avant main » (.claude/hooks/dev-gate) : lecture des commandes git,
// liste de ce qu'il faut essayer, et refus ou accord d'un vrai envoi dans un dépôt temporaire.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildTestList, changedFiches, hasOpenQuote, isVisibleFile, parsePushes, pushTargets, sectionsOf, splitSegments, stripHeredocs, testListFor, tokenize,
} from '../../.claude/hooks/dev-gate/lib.mjs';

const HOOK = path.resolve('.claude/hooks/dev-gate');

describe('lecture des commandes git push', () => {
  it('découpe et lit sans se laisser tromper par les guillemets', () => {
    expect(splitSegments('cd "/a b" && git push origin main; echo "x && y"')).toEqual(['cd "/a b"', 'git push origin main', 'echo "x && y"']);
    expect(tokenize(`git commit -m "un message ; avec 'tout'"`)).toEqual(['git', 'commit', '-m', "un message ; avec 'tout'"]);
  });

  it('retrouve le dossier, la destination et les options de chaque envoi', () => {
    const [p] = parsePushes('cd "/projet/copie" && git push -u origin migration', '/ailleurs');
    expect(p).toMatchObject({ cwd: '/projet/copie', remote: 'origin', refspecs: ['migration'] });
    expect(parsePushes('git -C /x/y push origin dev:main', '/z')[0]).toMatchObject({ cwd: '/x/y', refspecs: ['dev:main'] });
    expect(parsePushes('git push -o ci.skip origin main', '/z')[0]).toMatchObject({ remote: 'origin', refspecs: ['main'] });
    expect(parsePushes('git push --dry-run origin main', '/z')[0].flags.dryRun).toBe(true);
    expect(parsePushes('git push --all', '/z')[0].flags.all).toBe(true);
    expect(parsePushes('git status && git log', '/z')).toEqual([]);
    expect(parsePushes('git pushd', '/z')).toEqual([]);
  });

  it('ne se laisse pas tromper par un message de commit écrit en here-document, avec une apostrophe', () => {
    const commande = "git commit -F - <<'EOF'\nMet à jour l'app, d'accord\nEOF\ngit push origin main 2>&1 | tail -2";
    expect(stripHeredocs(commande)).toBe("git commit -F - <<'EOF'\ngit push origin main 2>&1 | tail -2");
    expect(parsePushes(commande, '/z')).toHaveLength(1);
    expect(parsePushes(commande, '/z')[0]).toMatchObject({ remote: 'origin', refspecs: ['main', '2>&1'] });
    expect(hasOpenQuote("echo l'app && git push origin main")).toBe(true);
    expect(hasOpenQuote(commande)).toBe(false || hasOpenQuote(stripHeredocs(commande)));
  });

  it('trouve la branche visée, même sans la nommer', () => {
    const targets = (cmd: string, current = 'dev') => pushTargets(parsePushes(cmd, '/z')[0], current);
    expect(targets('git push')).toEqual([{ src: 'dev', dest: 'dev' }]);
    expect(targets('git push origin')).toEqual([{ src: 'dev', dest: 'dev' }]);
    expect(targets('git push origin main')).toEqual([{ src: 'main', dest: 'main' }]);
    expect(targets('git push origin HEAD')).toEqual([{ src: 'dev', dest: 'dev' }]);
    expect(targets('git push origin HEAD:main')).toEqual([{ src: 'dev', dest: 'main' }]);
    expect(targets('git push origin +dev:refs/heads/main')).toEqual([{ src: 'dev', dest: 'main' }]);
    expect(targets('git push origin :main')).toEqual([{ delete: true, dest: 'main' }]);
    expect(targets('git push --mirror')).toEqual([{ all: true }]);
  });
});

describe('ce qui se voit dans l\'app', () => {
  it('compte l\'écran, les icônes et les réglages, pas les tests ni la documentation', () => {
    ['src/components/WorkoutTab.tsx', 'src/index.css', 'public/pwa-192x192.png', 'index.html', 'vite.config.ts', 'package.json', 'vercel.json']
      .forEach(f => expect(isVisibleFile(f), f).toBe(true));
    ['src/lib/storage.test.ts', 'src/test/setup.ts', 'README.md', 'SUIVI-TESTS.md', 'docs/guide.md', '.github/workflows/ci.yml', 'package-lock.json', 'e2e/parcours.spec.ts']
      .forEach(f => expect(isVisibleFile(f), f).toBe(false));
  });
});

describe('liste de ce qu\'il faut essayer', () => {
  const fiche = (id: string, title: string, extra = '') =>
    `### ${id} · ${title}\n\n**Changement (pas encore publié) :** x.\n\n- [ ] ✅ ok\n- [ ] ❌ pas ok\n\n> Pourquoi :\n\nFichiers : \`src/a.ts\`${extra}\n\n`;

  it('ne retient que les fiches nouvelles ou réécrites, jamais une case cochée ou un commentaire', () => {
    const avant = fiche('T01', 'Un') + fiche('T02', 'Deux');
    const apres = fiche('T01', 'Un').replace('- [ ] ✅', '- [x] ✅').replace('> Pourquoi :', '> Pourquoi : bien') + fiche('T02', 'Deux', ', `src/b.ts`') + fiche('T03', 'Trois');
    expect(changedFiches(avant, apres).map(f => f.id)).toEqual(['T02', 'T03']);
    expect([...sectionsOf(apres).keys()]).toEqual(['T01', 'T02', 'T03']);
  });

  it('la liste nomme les commits, les fiches à passer et les fichiers sans fiche', () => {
    const fiches = [...sectionsOf(fiche('T09', 'Crayon') + fiche('D01', 'Charger le jeu complet')).values()];
    const text = buildTestList({ commits: ['abc1234 Colle le crayon'], files: ['src/a.ts', 'src/orphelin.tsx'], fiches });
    expect(text).toContain('abc1234 Colle le crayon');
    expect(text).toContain('T09 · Crayon');
    expect(text).toContain('D01 · Charger le jeu complet');
    expect(text).toMatch(/sans fiche de test[^]*src\/orphelin\.tsx/);
    expect(text).not.toMatch(/sans fiche de test[^]*src\/a\.ts/);
    expect(text).toContain('nombre de séances');
  });

  it('dit qu\'il n\'y a rien à essayer quand rien ne se voit', () => {
    expect(buildTestList({ commits: ['abc README'], files: [], fiches: [] })).toContain('rien à tester');
  });
});

describe('le portail dans un vrai dépôt', () => {
  let dir: string;
  let origin: string;
  let work: string;
  let state: string;
  const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = (file: string, text: string) => { fs.mkdirSync(path.dirname(path.join(work, file)), { recursive: true }); fs.writeFileSync(path.join(work, file), text); };
  const commit = (message: string) => { sh(work, 'add', '-A'); sh(work, 'commit', '-q', '-m', message); return sh(work, 'rev-parse', 'HEAD'); };
  const FICHE = '### T01 · Le bouton bleu\n\n**Changement (pas encore publié) :** il est bleu.\n\nFichiers : `src/a.ts`\n';

  // Ce que fait l'application avant une commande Bash : on lui présente la commande, elle répond.
  const askHook = (script: string, command: string, extra: Record<string, unknown> = {}) => {
    const run = spawnSync('node', [path.join(HOOK, script)], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: work, ...extra }),
      encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: work, DEV_GATE_STATE_DIR: state },
    });
    return run.stdout ? JSON.parse(run.stdout).hookSpecificOutput : null;
  };
  const guard = (command: string) => askHook('guard-push-pre.mjs', command);

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-gate-'));
    origin = path.join(dir, 'origin.git');
    work = path.join(dir, 'work');
    state = path.join(dir, 'state');
    sh(dir, 'init', '-q', '--bare', '-b', 'main', origin);
    sh(dir, 'clone', '-q', origin, work);
    sh(work, 'config', 'user.email', 'test@example.test');
    sh(work, 'config', 'user.name', 'Test');
    sh(work, 'checkout', '-q', '-b', 'main');
    write('src/a.ts', 'export const a = 1;\n');
    write('docs/fiches-de-test.md', '# Suivi\n');
    write('package.json', '{\n  "version": "1.0.0"\n}\n');
    commit('départ');
    sh(work, 'push', '-q', 'origin', 'main');
  });

  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('refuse main tant que le contenu n\'a pas été envoyé sur dev, et donne la liste à essayer', () => {
    write('src/a.ts', 'export const a = 2;\n');
    write('docs/fiches-de-test.md', `# Suivi\n\n${FICHE}`);
    commit('Bouton bleu');
    const refus = guard('git push origin main');
    expect(refus?.permissionDecision).toBe('deny');
    expect(refus?.permissionDecisionReason).toMatch(/jamais été envoyé sur « dev »/);
    expect(refus?.permissionDecisionReason).toContain('T01 · Le bouton bleu');
    expect(refus?.permissionDecisionReason).toContain('Bouton bleu');
  });

  it('refuse toujours main tant que Lisa n\'a pas validé, et laisse passer dev', () => {
    expect(guard('git push origin main:dev')).toBeNull();
    sh(work, 'push', '-q', 'origin', 'main:dev');
    sh(work, 'fetch', '-q', 'origin');
    const refus = guard('git push origin main');
    expect(refus?.permissionDecisionReason).toMatch(/pas encore validé/);
    expect(refus?.permissionDecisionReason).toMatch(/validate\.mjs/);
    expect(guard('git push origin HEAD:main')?.permissionDecision).toBe('deny');
    expect(guard(`cd "${work}" && git push`)?.permissionDecision).toBe('deny');
  });

  it('refuse d\'enregistrer une validation pour un contenu absent de dev', () => {
    write('src/a.ts', 'export const a = 3;\n');
    const sha = commit('Pas encore sur dev');
    const run = spawnSync('node', [path.join(HOOK, 'validate.mjs'), sha, '« validé »'], { cwd: work, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: work, DEV_GATE_STATE_DIR: state } });
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/pas sur origin\/dev/);
    sh(work, 'reset', '-q', '--hard', 'HEAD~1');
  });

  it('accepte main pour la version exacte que Lisa a validée, et pas pour la suivante', () => {
    const sha = sh(work, 'rev-parse', 'HEAD');
    const run = spawnSync('node', [path.join(HOOK, 'validate.mjs'), sha, 'Oui,', 'validé', 'sur', 'mon', 'iPhone'], { cwd: work, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: work, DEV_GATE_STATE_DIR: state } });
    expect(run.status).toBe(0);
    expect(JSON.parse(fs.readFileSync(path.join(state, 'validated.json'), 'utf8'))).toMatchObject({ sha, words: 'Oui, validé sur mon iPhone' });
    expect(guard('git push origin main')).toBeNull();
    expect(guard('git push origin HEAD:main')).toBeNull();

    write('src/a.ts', 'export const a = 4;\n');
    commit('Autre changement');
    expect(guard('git push origin main')?.permissionDecision).toBe('deny');
    sh(work, 'reset', '-q', '--hard', sha);
  });

  it('laisse passer la documentation et les numéros de version sans essai', () => {
    sh(work, 'push', '-q', 'origin', 'main');
    sh(work, 'fetch', '-q', 'origin');
    write('README.md', 'texte\n');
    write('package.json', '{\n  "version": "1.1.0"\n}\n');
    commit('Documentation');
    expect(guard('git push origin main')).toBeNull();
    write('package.json', '{\n  "version": "1.1.0",\n  "dependencies": { "x": "1" }\n}\n');
    commit('Nouvelle bibliothèque');
    expect(guard('git push origin main')?.permissionDecision).toBe('deny');
    sh(work, 'reset', '-q', '--hard', 'HEAD~1');
  });

  it('refuse une commande qu\'il ne sait pas lire, au lieu de la laisser passer', () => {
    write('src/c.ts', 'export const c = 1;\n');
    commit('Autre encore');
    // Guillemet laissé ouvert : tout ce qui suit était ignoré, y compris le push.
    expect(guard("echo l'app && git push origin main")?.permissionDecision).toBe('deny');
    // Un message de commit en here-document, même avec des apostrophes, n'empêche pas de voir le push.
    const avecMessage = "git commit -F - <<'EOF'\nMessage d'essai, l'app\nEOF\ngit push origin main 2>&1 | tail -2";
    expect(guard(avecMessage)?.permissionDecision).toBe('deny');
    // Un commit qui parle de « git push » dans son message n'est pas un envoi.
    expect(guard("git commit -F - <<'EOF'\nExplique le git push origin main d'hier\nEOF")).toBeNull();
    expect(guard('git commit -m "ne pas faire git push origin main ici"')).toBeNull();
    sh(work, 'reset', '-q', '--hard', 'HEAD~1');
  });

  it('refuse --all et --mirror, accepte --dry-run, ignore les commandes sans push', () => {
    expect(guard('git push --all origin')?.permissionDecision).toBe('deny');
    expect(guard('git push --mirror')?.permissionDecision).toBe('deny');
    write('src/b.ts', 'export const b = 1;\n');
    commit('Autre');
    expect(guard('git push --dry-run origin main')).toBeNull();
    expect(guard('git status && git log --oneline')).toBeNull();
    expect(guard('git push origin dev')).toBeNull();
  });

  it('après un envoi sur dev, rappelle de donner la liste à Lisa', () => {
    const rappel = askHook('guard-push-post.mjs', 'git push origin HEAD:dev', { tool_response: { stdout: 'abc..def  HEAD -> dev' } });
    expect(rappel?.additionalContext).toMatch(/donne maintenant à Lisa/);
    expect(rappel?.additionalContext).toMatch(/validate\.mjs/);
    expect(askHook('guard-push-post.mjs', 'git push origin main', { tool_response: { stdout: 'ok' } })).toBeNull();
    expect(askHook('guard-push-post.mjs', 'git push origin HEAD:dev', { tool_response: { stderr: 'error: failed to push' } })).toBeNull();
  });
});

describe('où sont les fiches', () => {
  it('lit docs/fiches-de-test.md, et SUIVI-TESTS.md pour les anciens commits', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-gate-fiches-'));
    const sh = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
    const fiche = (id: string) => `# Suivi\n\n### ${id} · Essai de ${id}\n\n**Changement (pas encore publié) :** x.\n\nFichiers : \`src/a.ts\`\n`;
    try {
      sh('init', '-q');
      sh('config', 'user.email', 't@example.test');
      sh('config', 'user.name', 'T');
      fs.mkdirSync(path.join(dir, 'src'));
      fs.writeFileSync(path.join(dir, 'src/a.ts'), '1');
      fs.writeFileSync(path.join(dir, 'SUIVI-TESTS.md'), '# Suivi\n');
      sh('add', '-A'); sh('commit', '-q', '-m', 'départ');
      const base = sh('rev-parse', 'HEAD');
      fs.writeFileSync(path.join(dir, 'src/a.ts'), '2');
      fs.writeFileSync(path.join(dir, 'SUIVI-TESTS.md'), fiche('T01'));
      sh('add', '-A'); sh('commit', '-q', '-m', 'ancien emplacement');
      expect(testListFor(dir, base, sh('rev-parse', 'HEAD'))).toContain('T01 · Essai de T01');

      fs.mkdirSync(path.join(dir, 'docs'));
      fs.writeFileSync(path.join(dir, 'docs/fiches-de-test.md'), fiche('T02'));
      fs.writeFileSync(path.join(dir, 'src/a.ts'), '3');
      sh('add', '-A'); sh('commit', '-q', '-m', 'nouvel emplacement');
      const liste = testListFor(dir, base, sh('rev-parse', 'HEAD'));
      expect(liste).toContain('T02 · Essai de T02');
      expect(liste).not.toContain('T01');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
