// Le hook de numéro de version (.claude/hooks/version-bump) : il compte dans le dépôt où le
// commit est fait, passe de 1.x à 2.0 à la main puis continue de +1, et laisse le reste intact.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bumpMinor, parseCommits } from '../../.claude/hooks/version-bump/bump-on-commit.mjs';

const HOOK = path.resolve('.claude/hooks/version-bump/bump-on-commit.mjs');
let dir: string;

const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const makeRepo = (name: string, version: string) => {
  const repo = path.join(dir, name);
  fs.mkdirSync(repo);
  sh(repo, 'init', '-q');
  sh(repo, 'config', 'user.email', 't@example.test');
  sh(repo, 'config', 'user.name', 'T');
  fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ name: 'x', version }, null, 2) + '\n');
  fs.writeFileSync(path.join(repo, 'package-lock.json'), JSON.stringify({ name: 'x', version, packages: { '': { name: 'x', version } } }, null, 2) + '\n');
  sh(repo, 'add', '-A');
  sh(repo, 'commit', '-q', '-m', 'départ');
  return repo;
};
const versionOf = (repo: string, file = 'package.json') => JSON.parse(fs.readFileSync(path.join(repo, file), 'utf8')).version;
const stagedVersion = (repo: string) => /"version"/.test(sh(repo, 'diff', '--cached', '--', 'package.json'));
// Ce que fait l'application juste avant une commande Bash. `projectDir` : le dossier du projet,
// qui n'est PAS forcément celui où le commit se fait.
const beforeCommand = (command: string, cwd: string, projectDir: string) =>
  spawnSync('node', [HOOK], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd }), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir } });

beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'version-bump-')); });
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('numéro de version à chaque commit', () => {
  it('augmente le mineur de 1, dans package.json et package-lock.json, et les met en attente', () => {
    const repo = makeRepo('a', '1.78.0');
    beforeCommand('git commit -m "x"', repo, repo);
    expect(versionOf(repo)).toBe('1.79.0');
    expect(versionOf(repo, 'package-lock.json')).toBe('1.79.0');
    expect(JSON.parse(fs.readFileSync(path.join(repo, 'package-lock.json'), 'utf8')).packages[''].version).toBe('1.79.0');
    expect(sh(repo, 'diff', '--cached', '--name-only').split('\n').sort()).toEqual(['package-lock.json', 'package.json']);
  });

  it('passe de 1.x à 2.0.0 à la main, puis repart à 2.1, 2.2 : +1 à chaque commit', () => {
    const repo = makeRepo('a', '1.79.0');
    fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ name: 'x', version: '2.0.0' }, null, 2) + '\n');
    sh(repo, 'add', 'package.json');
    beforeCommand('git commit -m "Bascule : version 2.0"', repo, repo);
    expect(versionOf(repo)).toBe('2.0.0'); // un numéro déjà modifié dans le commit est respecté
    sh(repo, 'commit', '-q', '-m', 'Bascule');
    for (const attendu of ['2.1.0', '2.2.0', '2.3.0']) {
      fs.writeFileSync(path.join(repo, 'fichier.txt'), attendu);
      sh(repo, 'add', 'fichier.txt');
      beforeCommand('git commit -m "suite"', repo, repo);
      expect(versionOf(repo)).toBe(attendu);
      sh(repo, 'commit', '-q', '-m', 'suite');
    }
  });

  it('compte dans la copie où le commit est fait, sans toucher au dossier du projet', () => {
    const principal = makeRepo('principal', '1.50.0');
    const copie = makeRepo('copie', '1.70.0');
    beforeCommand(`cd "${copie}" && git commit -m "x"`, principal, principal);
    expect(versionOf(copie)).toBe('1.71.0');
    expect(versionOf(principal)).toBe('1.50.0');
    expect(stagedVersion(principal)).toBe(false);

    const autre = makeRepo('autre', '3.1.0');
    beforeCommand(`git -C "${autre}" commit -m "y"`, principal, principal);
    expect(versionOf(autre)).toBe('3.2.0');
    expect(versionOf(principal)).toBe('1.50.0');
  });

  it('ne change rien pour --amend, pour un commit avec liste de fichiers, ni sans commit', () => {
    const repo = makeRepo('a', '1.10.0');
    beforeCommand('git commit --amend --no-edit', repo, repo);
    beforeCommand('git commit -m "x" -- package.json', repo, repo);
    beforeCommand('git status && git log', repo, repo);
    beforeCommand('git commitment', repo, repo);
    expect(versionOf(repo)).toBe('1.10.0');
    expect(stagedVersion(repo)).toBe(false);
  });

  it('reste silencieux sans package.json, hors dépôt ou avec un fichier illisible', () => {
    const vide = path.join(dir, 'vide');
    fs.mkdirSync(vide);
    expect(beforeCommand('git commit -m x', vide, vide).status).toBe(0);
    const repo = makeRepo('cassé', '1.0.0');
    fs.writeFileSync(path.join(repo, 'package.json'), '{ pas du json');
    expect(beforeCommand('git commit -m x', repo, repo).status).toBe(0);
  });

  it('lit les commandes composées', () => {
    const lues = parseCommits('cd "/a b" && git add -A && git commit -m "m ; n" && git push', '/z');
    expect(lues).toEqual([{ cwd: '/a b', amend: false, pathspec: false }]);
    expect(parseCommits('git -C /x commit --amend', '/z')[0]).toMatchObject({ cwd: '/x', amend: true });
    expect(typeof bumpMinor).toBe('function');
  });

  it('passe de 1.9 à 1.10, pas à 2.0', () => {
    const repo = makeRepo('a', '1.9.0');
    beforeCommand('git commit -m x', repo, repo);
    expect(versionOf(repo)).toBe('1.10.0');
  });
});
