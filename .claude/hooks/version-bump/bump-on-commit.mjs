#!/usr/bin/env node
/**
 * Version bump — PreToolUse entry point for Bash, triggers on `git commit` only.
 *
 * Augmente de 1 le numéro MINEUR de package.json (X.Y.0 -> X.(Y+1).0) et le met dans le commit,
 * pour que chaque commit porte un numéro neuf : l'app affiche « 2.N » (dev) ou « 2.P.N » (production) dans les réglages,
 * ce qui permet de savoir quelle version tourne sur un téléphone.
 *
 * Numérotation (mise à jour le 20/12/2026) : package.json porte « 2.N.0 », N = le numéro de commit.
 * Dans les réglages de l'app (plus dans l'onglet Séance), le canal dev affiche « 2.N » et la
 * production « 2.P.N » : P = le numéro de mise en production (release.json, compté par
 * dev-gate/guard-push-post.mjs après un envoi sur migration), N = la version d'essai sur laquelle
 * elle est construite (voir src/lib/appVersion.ts). Un numéro déjà modifié dans le commit est
 * respecté (jamais de double augmentation).
 *
 * Le hook travaille dans le dépôt où le commit est réellement fait (`cd`, `git -C`, copie de
 * travail séparée), pas dans le dossier du projet : sinon un commit fait dans une copie
 * « migration » changeait le numéro du dossier principal. Il met aussi à jour la version de
 * package-lock.json.
 *
 * Ne touche à rien pour : --amend, un commit avec une liste de fichiers (`git commit -- a b` :
 * package.json n'y serait pas inclus), ou l'absence de package.json. Silencieux, ne bloque jamais.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

async function readStdinJson() {
  try {
    if (process.stdin.isTTY) return null;
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf-8');
    return raw.trim() ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function splitSegments(command) {
  const segments = [];
  let current = '';
  let quote = null;
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote) {
      current += c;
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
      current += c;
    } else if (c === '\n' || c === ';' || c === '|' || (c === '&' && command[i + 1] === '&')) {
      if (c === '&' || (c === '|' && command[i + 1] === '|')) i++;
      segments.push(current);
      current = '';
    } else {
      current += c;
    }
  }
  segments.push(current);
  return segments.map(s => s.trim()).filter(Boolean);
}

function tokenize(segment) {
  const tokens = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(segment))) tokens.push(m[1] ?? m[2] ?? m[3]);
  return tokens;
}

/** Les `git commit` d'une commande : dossier où ils s'exécutent et options utiles. */
export function parseCommits(command, startCwd) {
  const commits = [];
  let cwd = startCwd;
  for (const segment of splitSegments(command)) {
    const t = tokenize(segment);
    while (t.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(t[0])) t.shift();
    if (t[0] === 'cd' && t[1]) { cwd = path.resolve(cwd, t[1]); continue; }
    if (t[0] !== 'git') continue;
    let i = 1;
    let gitCwd = cwd;
    while (i < t.length && t[i] !== 'commit') {
      if (t[i] === '-C' && t[i + 1]) { gitCwd = path.resolve(gitCwd, t[i + 1]); i += 2; }
      else if (t[i] === '-c') i += 2;
      else if (t[i].startsWith('-')) i += 1;
      else break;
    }
    if (t[i] !== 'commit') continue;
    const rest = t.slice(i + 1);
    commits.push({ cwd: gitCwd, amend: rest.includes('--amend'), pathspec: rest.includes('--') });
  }
  return commits;
}

const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

function versionAlreadyStaged(top) {
  try {
    return /"version"\s*:/.test(git(top, ['diff', '--cached', '--', 'package.json']));
  } catch {
    return false;
  }
}

export function bumpMinor(top) {
  const pkgPath = path.join(top, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
  const [major = 0, minor = 0] = String(pkg.version || '0.0.0').split('.').map(n => parseInt(n, 10) || 0);
  const next = `${major}.${minor + 1}.0`;
  pkg.version = next;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  const toAdd = ['package.json'];
  const lockPath = path.join(top, 'package-lock.json');
  if (fs.existsSync(lockPath)) {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf-8'));
    lock.version = next;
    if (lock.packages?.['']) lock.packages[''].version = next;
    fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
    toAdd.push('package-lock.json');
  }
  git(top, ['add', ...toAdd]);
  return next;
}

async function main() {
  const event = await readStdinJson();
  if (!event || event.tool_name !== 'Bash') return;
  const command = event.tool_input?.command ?? '';
  if (!/\bgit\b[^|;&\n]*\bcommit\b/.test(command)) return;

  const start = event.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  for (const commit of parseCommits(command, start)) {
    if (commit.amend || commit.pathspec) continue;
    let top;
    try {
      top = git(commit.cwd, ['rev-parse', '--show-toplevel']);
    } catch {
      continue;
    }
    if (!fs.existsSync(path.join(top, 'package.json')) || versionAlreadyStaged(top)) continue;
    try {
      bumpMinor(top);
    } catch {
      // Meilleur effort — un échec ici ne doit jamais bloquer le commit.
    }
  }
}

if (import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch(() => {}).finally(() => process.exit(0));
}
