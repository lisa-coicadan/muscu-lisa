// Portail « testé sur dev avant main » : fonctions communes aux hooks et aux commandes.
// Règle de Lisa (30/11/2026) : rien ne part vers une branche de production (main, et migration
// tant qu'elle alimente muscu-lisa.fr) sans avoir été envoyé sur `dev`, essayé sur son iPhone
// dans « Muscu DEV », puis validé par elle (validate.mjs). Le contenu envoyé doit être
// exactement celui qu'elle a validé.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const config = JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8'));

export async function readStdinJson() {
  try {
    if (process.stdin.isTTY) return null;
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf8');
    return raw.trim() ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function git(cwd, args) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim();
  } catch {
    return null;
  }
}

export const projectDirOf = event => process.env.CLAUDE_PROJECT_DIR || event?.cwd || process.cwd();
// La validation de Lisa est UNE seule pour tout le dépôt : on la range dans le dossier principal
// (pas dans un worktree), sinon valider depuis un worktree n'est pas vu par le hook lancé ailleurs.
export function mainCheckoutOf(projectDir) {
  const common = git(projectDir, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  return common && path.basename(common) === '.git' ? path.dirname(common) : projectDir;
}
export const stateDir = projectDir => process.env.DEV_GATE_STATE_DIR || path.join(mainCheckoutOf(projectDir), '.claude/hooks/dev-gate/state');

// ---------- Lecture d'une commande shell ----------

/** Retire le texte des « here-documents » (<<'EOF' … EOF) : un message de commit avec une apostrophe
 *  ne doit pas fausser la lecture des commandes qui suivent. */
export function stripHeredocs(command) {
  const lines = command.split('\n');
  const kept = [];
  let tag = null;
  for (const line of lines) {
    if (tag) {
      if (line.trim() === tag) tag = null;
      continue;
    }
    kept.push(line);
    const m = line.match(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/);
    if (m) tag = m[2];
  }
  return kept.join('\n');
}

/** Vrai si un guillemet reste ouvert à la fin : la commande ne peut pas être lue avec certitude. */
export function hasOpenQuote(command) {
  let quote = null;
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"') i++;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '\\') i++;
  }
  return quote !== null;
}

/** Découpe une ligne de commande sur && || ; | et retours à la ligne, hors guillemets. */
export function splitSegments(command) {
  const segments = [];
  let current = '';
  let quote = null;
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote) {
      current += c;
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"') current += command[++i] ?? '';
    } else if (c === '"' || c === "'") {
      quote = c;
      current += c;
    } else if (c === '\\') {
      current += c + (command[++i] ?? '');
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

export function tokenize(segment) {
  const tokens = [];
  let current = '';
  let started = false;
  let quote = null;
  for (let i = 0; i < segment.length; i++) {
    const c = segment[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"') current += segment[++i] ?? '';
      else current += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      started = true;
    } else if (c === '\\') {
      current += segment[++i] ?? '';
      started = true;
    } else if (/\s/.test(c)) {
      if (started) tokens.push(current);
      current = '';
      started = false;
    } else {
      current += c;
      started = true;
    }
  }
  if (started) tokens.push(current);
  return tokens;
}

const PUSH_VALUE_FLAGS = new Set(['-o', '--push-option', '--repo', '--receive-pack', '--exec']);

/** Tous les `git push` d'une commande, avec le dossier où chacun s'exécute. */
export function parsePushes(rawCommand, startCwd = process.cwd()) {
  const command = stripHeredocs(rawCommand);
  const pushes = [];
  let cwd = startCwd;
  for (const segment of splitSegments(command)) {
    const t = tokenize(segment);
    while (t.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(t[0])) t.shift();
    if (t[0] === 'cd' && t[1]) {
      cwd = path.resolve(cwd, t[1]);
      continue;
    }
    if (t[0] !== 'git') continue;
    let i = 1;
    let gitCwd = cwd;
    while (i < t.length && t[i] !== 'push') {
      if (t[i] === '-C' && t[i + 1]) { gitCwd = path.resolve(gitCwd, t[i + 1]); i += 2; }
      else if (t[i] === '-c') i += 2;
      else if (t[i].startsWith('-')) i += 1;
      else break;
    }
    if (t[i] !== 'push') continue;
    const flags = { all: false, mirror: false, delete: false, dryRun: false };
    const positional = [];
    for (i += 1; i < t.length; i++) {
      const arg = t[i];
      if (arg === '--all') flags.all = true;
      else if (arg === '--mirror') flags.mirror = true;
      else if (arg === '-d' || arg === '--delete') flags.delete = true;
      else if (arg === '-n' || arg === '--dry-run') flags.dryRun = true;
      else if (PUSH_VALUE_FLAGS.has(arg)) i += 1;
      else if (arg.startsWith('-')) continue;
      else positional.push(arg);
    }
    pushes.push({ cwd: gitCwd, remote: positional[0] ?? null, refspecs: positional.slice(1), flags });
  }
  return pushes;
}

const branchName = ref => ref.replace(/^refs\/heads\//, '');

/** Les couples source → branche de destination d'un `git push`. */
export function pushTargets(push, currentBranch) {
  if (push.flags.all || push.flags.mirror) return [{ all: true }];
  if (!push.refspecs.length) return currentBranch ? [{ src: currentBranch, dest: currentBranch }] : [];
  return push.refspecs.map(raw => {
    const spec = raw.replace(/^\+/, '');
    const colon = spec.indexOf(':');
    const src = colon === -1 ? spec : spec.slice(0, colon);
    const dest = colon === -1 ? spec : spec.slice(colon + 1);
    if (colon !== -1 && src === '') return { delete: true, dest: branchName(dest) };
    const realSrc = src === 'HEAD' && currentBranch ? currentBranch : src;
    return { src: realSrc, dest: dest === 'HEAD' ? currentBranch : branchName(dest) };
  });
}

// ---------- Ce qui change à l'écran ----------

/** Un fichier dont la modification se voit ou se sent dans l'app (les tests et la doc, non). */
export function isVisibleFile(file) {
  if (file.startsWith('src/')) return !file.startsWith('src/test/') && !/\.(test|spec)\.[cm]?[tj]sx?$/.test(file);
  return file.startsWith('public/') || ['index.html', 'vite.config.ts', 'tailwind.config.ts', 'package.json', 'vercel.json'].includes(file);
}

function packageJsonChangedBeyondVersion(cwd, base, sha) {
  const diff = git(cwd, ['diff', '-U0', `${base}..${sha}`, '--', 'package.json']) ?? '';
  return diff.split('\n').some(line => /^[+-]/.test(line) && !/^(\+\+\+|---)/.test(line) && !/^[+-]\s*"version":/.test(line));
}

export function visibleChanges(cwd, base, sha) {
  const out = base ? git(cwd, ['diff', '--name-only', `${base}..${sha}`]) : git(cwd, ['ls-tree', '-r', '--name-only', sha]);
  return (out ?? '').split('\n').filter(Boolean).filter(isVisibleFile)
    .filter(file => file !== 'package.json' || !base || packageJsonChangedBeyondVersion(cwd, base, sha));
}

// ---------- Les fiches de test (docs/fiches-de-test.md, avant le 02/12/2026 : SUIVI-TESTS.md) ----------
export const FICHES_FILE = 'docs/fiches-de-test.md';
const fichesAt = (cwd, rev) => git(cwd, ['show', `${rev}:${FICHES_FILE}`]) ?? git(cwd, ['show', `${rev}:SUIVI-TESTS.md`]) ?? '';

export function sectionsOf(markdown) {
  const sections = new Map();
  for (const part of markdown.split(/^(?=#{1,3} )/m)) {
    const head = part.match(/^### (\S+) · (.*)/);
    if (!head) continue;
    sections.set(head[1], { id: head[1], title: head[2].trim(), text: part });
  }
  return sections;
}

const normalized = text => text.split('\n').filter(l => !l.startsWith('>')).join('\n').replace(/\[[xX ]\]/g, '[ ]').replace(/\s+/g, ' ').trim();

/** Fiches nouvelles ou réécrites entre deux versions du suivi (cases cochées et commentaires ignorés). */
export function changedFiches(oldMarkdown, newMarkdown) {
  const before = sectionsOf(oldMarkdown ?? '');
  return [...sectionsOf(newMarkdown ?? '').values()].filter(s => !before.has(s.id) || normalized(before.get(s.id).text) !== normalized(s.text));
}

const filesCited = text => [...(text.match(/^Fichiers : (.*)$/m)?.[1] ?? '').matchAll(/`([^`]+)`/g)].map(m => m[1]);
/** Le texte « voici quoi tester » : commits, fiches concernées, fichiers sans fiche. */
export function buildTestList({ commits, files, fiches }) {
  // Une fiche réécrite sans la mention « pas encore publié » décrit déjà du publié : rien à essayer.
  const changes = fiches.filter(f => !f.id.startsWith('D') && /pas encore publié/.test(f.text));
  const baseline = changes.length ? fiches.filter(f => f.id.startsWith('D')) : [];
  const covered = new Set(changes.flatMap(f => filesCited(f.text)));
  const uncovered = files.filter(f => !covered.has(f));
  const lines = [];
  if (commits.length) lines.push('Commits concernés :', ...commits.map(c => `  - ${c}`), '');
  if (changes.length) lines.push(`Changements à essayer (${changes.length} fiches de docs/fiches-de-test.md) :`, ...changes.map(f => `  • ${f.id} · ${f.title}`), '');
  if (baseline.length) lines.push(`Parcours de base à refaire pour vérifier que rien d'ancien ne casse (${baseline.length}) :`, ...baseline.map(f => `  • ${f.id} · ${f.title}`), '');
  if (uncovered.length) lines.push('Fichiers modifiés sans fiche de test (à décrire avant de demander un essai) :', ...uncovered.map(f => `  - ${f}`), '');
  if (!changes.length && !uncovered.length) lines.push("Aucun changement visible dans l'app : rien à tester sur le téléphone.", '');
  lines.push('Toujours : ouvre « Muscu DEV », vérifie que le nombre de séances est le bon, valide une série et exporte une sauvegarde.');
  return lines.join('\n');
}

/** La liste à tester pour ce qui sépare `base` de `sha`. */
export function testListFor(cwd, base, sha) {
  const range = base ? `${base}..${sha}` : sha;
  const commits = (git(cwd, ['log', '--no-merges', '--format=%h %s', range]) ?? '').split('\n').filter(Boolean);
  const files = visibleChanges(cwd, base, sha);
  const oldMd = base ? fichesAt(cwd, base) : '';
  const newMd = fichesAt(cwd, sha);
  return buildTestList({ commits, files, fiches: changedFiches(oldMd, newMd) });
}

// ---------- Validation de Lisa ----------

const validatedFile = dir => path.join(stateDir(dir), 'validated.json');

export function readValidated(projectDir) {
  try { return JSON.parse(fs.readFileSync(validatedFile(projectDir), 'utf8')); } catch { return null; }
}

export function writeValidated(projectDir, record) {
  fs.mkdirSync(stateDir(projectDir), { recursive: true });
  fs.writeFileSync(validatedFile(projectDir), JSON.stringify(record, null, 2) + '\n');
  fs.appendFileSync(path.join(stateDir(projectDir), 'audit.log.jsonl'), JSON.stringify({ kind: 'validated', ...record }) + '\n');
}

export const remoteRef = (remote, branch) => `refs/remotes/${remote}/${branch}`;
export const isOnDev = (cwd, sha, remote = config.remote) =>
  (git(cwd, ['branch', '-r', '--contains', sha]) ?? '').split('\n').some(line => line.trim() === `${remote}/${config.devBranch}`);

/**
 * Décision pour un envoi vers une branche protégée.
 * Retourne null (autorisé) ou le texte du refus.
 */
export function judgePush({ cwd, remote, src, dest, projectDir }) {
  const sha = git(cwd, ['rev-parse', '--verify', `${src}^{commit}`]);
  if (!sha) return `Envoi vers « ${dest} » bloqué : impossible de lire « ${src} » pour savoir ce qui part.`;
  const base = git(cwd, ['rev-parse', '--verify', remoteRef(remote, dest)]);
  if (base === sha) return null;
  const visible = visibleChanges(cwd, base, sha);
  if (!visible.length) return null; // documentation, tests, numéro de version : rien à essayer
  const validated = readValidated(projectDir);
  const list = testListFor(cwd, base, sha);
  if (!isOnDev(cwd, sha, remote)) {
    return `⛔ Envoi vers « ${dest} » bloqué : ce contenu n'a jamais été envoyé sur « ${config.devBranch} », donc jamais essayé sur ton téléphone.\n\n`
      + `1. Envoie d'abord sur ${config.devBranch} : git push ${remote} ${src}:${config.devBranch}\n2. Essaie dans « Muscu DEV » ce qui suit.\n3. Dis « validé » : j'enregistre ta validation, puis l'envoi sur ${dest} passera.\n\n${list}`;
  }
  if (validated?.sha !== sha) {
    return `⛔ Envoi vers « ${dest} » bloqué : ce contenu est sur ${config.devBranch} mais Lisa ne l'a pas encore validé${validated ? ' (sa dernière validation porte sur une autre version)' : ''}.\n\n`
      + `Fais-lui essayer dans « Muscu DEV » ce qui suit, puis enregistre sa validation avec ses mots exacts :\nnode .claude/hooks/dev-gate/validate.mjs ${sha.slice(0, 7)} "<ses mots>"\n\n${list}`;
  }
  return null;
}
