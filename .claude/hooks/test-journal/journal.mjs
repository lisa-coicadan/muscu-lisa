#!/usr/bin/env node
/**
 * Test journal — garde docs/fiches-de-test.md à jour à chaque modification de l'app
 * (les fiches détaillées ; le programme d'essai lu par Lisa est SUIVI-TESTS.md).
 *
 * Un hook ne sait pas écrire en français comment tester un changement. Il fait donc deux
 * choses : noter automatiquement dans le document chaque fichier modifié (bloc « pas encore
 * décrites »), puis empêcher Claude de terminer son tour tant que les fichiers que CETTE
 * session a modifiés n'ont pas leur fiche à jour.
 *
 * - PreToolUse (Bash) : relève ce qui avait déjà changé avant la commande (autre session,
 *   éditeur…), pour ne pas l'attribuer à celle-ci.
 * - PostToolUse / PostToolUseFailure (Edit|Write|MultiEdit|Bash) : relève les changements
 *   et les attribue à la session.
 * - Stop : bloque une fois si des fichiers de la session n'ont pas de fiche à jour.
 *
 * Un fichier est « décrit » quand une fiche (titre ###) qui cite son chemin entre accents
 * graves a été réécrite après le changement. Cocher une case ou écrire un commentaire
 * (lignes « > ») ne compte pas. Le hook ne réécrit QUE le bloc automatique : les cases et
 * les commentaires ne sont jamais touchés.
 *
 * En ligne de commande : `--verify` (tout est-il décrit ?), `--baseline` (premier
 * remplissage : valide les fichiers déjà cités dans une fiche).
 */

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DOC = 'docs/fiches-de-test.md';
const STATE = '.claude/hooks/test-journal/state/journal.json';
const START = '<!-- journal-auto:debut (rempli par le hook, ne pas modifier) -->';
const END = '<!-- journal-auto:fin -->';

/** Les fichiers qui peuvent changer ce qu'on voit dans l'app (les tests n'en font pas partie). */
export function isTracked(file) {
  if (file.startsWith('src/')) {
    return !file.startsWith('src/test/') && !/\.(test|spec)\.[tj]sx?$/.test(file);
  }
  return file.startsWith('public/') || ['index.html', 'tailwind.config.ts', 'vite.config.ts'].includes(file);
}

function changedFiles(root) {
  const out = execFileSync('git', ['status', '--porcelain', '-z', '--untracked-files=all'], { cwd: root, encoding: 'utf8' });
  const tokens = out.split('\0').filter(Boolean);
  const files = [];
  for (let i = 0; i < tokens.length; i++) {
    const status = tokens[i].slice(0, 2);
    files.push(tokens[i].slice(3));
    if (/[RC]/.test(status)) files.push(tokens[++i]); // ancien nom d'un fichier renommé
  }
  return files.filter(isTracked);
}

function fingerprint(root, file) {
  try {
    return createHash('sha1').update(fs.readFileSync(path.join(root, file))).digest('hex');
  } catch {
    return 'supprime';
  }
}

function readText(file, fallback = '') {
  try { return fs.readFileSync(file, 'utf8'); } catch { return fallback; }
}

function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

function withoutBlock(doc) {
  const a = doc.indexOf(START);
  const b = doc.indexOf(END);
  return a === -1 || b < a ? doc : doc.slice(0, a) + doc.slice(b + END.length);
}

/** Empreinte du texte des fiches qui citent ce fichier, hors cases cochées et commentaires. */
function entryHash(doc, file) {
  const text = withoutBlock(doc)
    .split(/^(?=#{1,3} )/m)
    .filter(section => section.startsWith('### ') && section.includes(`\`${file}\``))
    .join('')
    .split('\n')
    .filter(line => !line.startsWith('>'))
    .join('\n')
    .replace(/\[[ xX]\]/g, '[ ]')
    .replace(/\s+/g, ' ')
    .trim();
  return text ? createHash('sha1').update(text).digest('hex') : '';
}

function renderBlock(pending) {
  const body = pending.length
    ? pending.map(file => `- \`${file}\``).join('\n')
    : '_Rien en attente : chaque modification a sa fiche._';
  return `${START}\n## ⏳ Modifications pas encore décrites\n\n${body}\n${END}`;
}

function updateDoc(root, pending) {
  const file = path.join(root, DOC);
  const doc = readText(file, '# Suivi des modifications à tester\n');
  const block = renderBlock(pending);
  const a = doc.indexOf(START);
  const b = doc.indexOf(END);
  const next = a === -1 || b < a
    ? `${doc.trimEnd()}\n\n${block}\n`
    : doc.slice(0, a) + block + doc.slice(b + END.length);
  if (next !== doc || !fs.existsSync(file)) writeAtomic(file, next);
}

function loadState(root) {
  try { return JSON.parse(readText(path.join(root, STATE))); } catch { return { files: {} }; }
}

/**
 * Relève les changements, valide ceux qui ont reçu leur fiche et réécrit le bloc automatique.
 * `ownerOf(file)` donne la session à qui attribuer un changement nouvellement vu.
 */
export function sync(root, ownerOf = () => null, { baseline = false } = {}) {
  const state = loadState(root);
  const doc = readText(path.join(root, DOC));
  const changed = new Set(changedFiles(root));
  const waiting = Object.keys(state.files).filter(file => state.files[file].pending);

  for (const file of new Set([...changed, ...waiting])) {
    const entry = (state.files[file] ||= { acked: null, pending: null });
    const fp = fingerprint(root, file);
    const hash = entryHash(doc, file);
    const fresh = { fp, entry: hash, session: ownerOf(file) };
    if (baseline && hash) {
      entry.acked = fp;
      entry.pending = null;
    } else if (entry.pending) {
      if (fp === entry.acked) entry.pending = null;
      else if (fp !== entry.pending.fp) entry.pending = fresh;
      else if (hash && hash !== entry.pending.entry) {
        entry.acked = fp;
        entry.pending = null;
      }
    } else if (changed.has(file) && fp !== entry.acked) {
      entry.pending = fresh;
    }
  }

  const pending = Object.keys(state.files).filter(file => state.files[file].pending).sort();
  updateDoc(root, pending);
  writeAtomic(path.join(root, STATE), JSON.stringify(state, null, 2));
  return { state, pending, changed: [...changed].sort() };
}

function blockReason(files) {
  return [
    `Suivi des tests : ces fichiers que tu as modifiés n'ont pas de fiche à jour dans ${DOC} :`,
    ...files.map(file => `- ${file}`),
    '',
    'Mets à jour la fiche concernée (titre « ### ») ou crées-en une, en suivant le format du document :',
    'ce qui change et comment le tester sur le téléphone, en français simple sans jargon, avec les chemins entre accents graves sur la ligne « Fichiers ».',
    "Si une fiche déjà testée change, remets ses cases à vide et dis ce qui a changé. N'efface jamais les commentaires (lignes « > »).",
    "N'écris pas qu'un comportement marche si tu ne l'as pas observé. Si le changement est annulé ou invisible dans l'app, dis-le dans la fiche.",
    "Relis le document avant de l'éditer : le hook vient peut-être de le réécrire.",
  ].join('\n');
}

function runHook(event) {
  const root = process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();
  const session = event.session_id ?? null;
  const name = event.hook_event_name;

  if (name === 'PreToolUse') {
    sync(root);
  } else if (name === 'PostToolUse' || name === 'PostToolUseFailure') {
    if (event.tool_name === 'Bash') {
      sync(root, () => session);
    } else {
      const target = event.tool_input?.file_path;
      const rel = target && path.relative(root.normalize('NFC'), target.normalize('NFC'));
      sync(root, file => (file.normalize('NFC') === rel ? session : null));
    }
  } else if (name === 'Stop') {
    const { state, pending } = sync(root);
    // `stop_hook_active` : Claude continue déjà à cause d'un hook, ne pas boucler.
    if (event.stop_hook_active) return;
    const mine = pending.filter(file => state.files[file].pending.session === session);
    if (mine.length) process.stdout.write(JSON.stringify({ decision: 'block', reason: blockReason(mine) }));
  }
}

function runCli(flag) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
  const { pending, changed } = sync(root, () => null, { baseline: flag === '--baseline' });
  const doc = readText(path.join(root, DOC));
  const missing = [...new Set([...pending, ...changed.filter(file => !entryHash(doc, file))])].sort();
  if (missing.length) {
    console.log(`Non décrit (${missing.length}) :\n${missing.map(f => `- ${f}`).join('\n')}`);
    process.exitCode = 1;
  } else {
    console.log(`Tout est décrit (${changed.length} fichiers modifiés non commités).`);
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const flag = process.argv[2];
  if (flag === '--verify' || flag === '--baseline') {
    runCli(flag);
  } else {
    // Un suivi en panne ne doit jamais bloquer le travail : on signale et on sort proprement.
    try {
      runHook(JSON.parse(fs.readFileSync(0, 'utf8')));
    } catch (error) {
      process.stderr.write(`test-journal : ${error.message}\n`);
    }
  }
}
