// Tests du hook, sur un dépôt git jetable. Nommé `.check.mjs` (et non `.test.mjs`) pour
// rester hors de la suite Vitest de l'app. Lancer : node --test <ce fichier>
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'journal.mjs');
const FILE = 'src/components/Timer.tsx';
let root;

const git = (...args) => execFileSync('git', args, { cwd: root });
const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};
const doc = () => fs.readFileSync(path.join(root, 'docs/fiches-de-test.md'), 'utf8');
const pendingBlock = () => doc().split('journal-auto:debut')[1].split('journal-auto:fin')[0];

function hook(name, extra = {}, session = 'moi') {
  const input = JSON.stringify({ hook_event_name: name, session_id: session, ...extra });
  const run = spawnSync('node', [SCRIPT], { input, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout ? JSON.parse(run.stdout) : null;
}

/** Une modification faite avec l'outil d'édition. */
function edit(file, text, session = 'moi') {
  write(file, text);
  hook('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: path.join(root, file) } }, session);
}

const card = (text, extra = '') => `### T01 · Minuteur\n${text}\n\n- [ ] ✅ Ça marche\n${extra}\nFichiers : \`${FILE}\`\n`;
const describeChange = (text, extra) => edit('docs/fiches-de-test.md', `${doc()}\n${card(text, extra)}`);

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-é-'));
  git('init', '-q');
  write(FILE, 'v1');
  git('add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base');
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('suivi des tests', () => {
  it('note chaque modification et retient Claude tant qu\'elle n\'a pas sa fiche', () => {
    edit(FILE, 'v2');
    assert.match(pendingBlock(), /Timer\.tsx/);
    const result = hook('Stop');
    assert.equal(result.decision, 'block');
    assert.match(result.reason, /Timer\.tsx/);
  });

  it('libère Claude une fois la fiche écrite', () => {
    edit(FILE, 'v2');
    describeChange('Lance le minuteur.');
    assert.match(pendingBlock(), /Rien en attente/);
    assert.equal(hook('Stop'), null);
  });

  it('redemande la fiche quand le fichier change encore', () => {
    edit(FILE, 'v2');
    describeChange('Lance le minuteur.');
    edit(FILE, 'v3');
    assert.equal(hook('Stop').decision, 'block');
    edit('docs/fiches-de-test.md', doc().replace('Lance le minuteur.', 'Lance puis arrête le minuteur.'));
    assert.equal(hook('Stop'), null);
  });

  it('ne se contente pas d\'une case cochée ou d\'un commentaire', () => {
    edit(FILE, 'v2');
    describeChange('Lance le minuteur.');
    edit(FILE, 'v3');
    edit('docs/fiches-de-test.md', `${doc().replace('- [ ] ✅', '- [x] ✅').replace('\nFichiers', '> trop lent\nFichiers')}`);
    assert.equal(hook('Stop').decision, 'block');
  });

  it('ne touche jamais aux cases ni aux commentaires', () => {
    edit(FILE, 'v2');
    describeChange('Lance le minuteur.');
    edit('docs/fiches-de-test.md', doc().replace('- [ ] ✅ Ça marche', '- [x] ✅ Ça marche\n> parfait'));
    edit('src/lib/autre.ts', 'x');
    assert.match(doc(), /- \[x\] ✅ Ça marche\n> parfait/);
  });

  it('attribue à la session ce que change sa commande', () => {
    hook('PreToolUse', { tool_name: 'Bash' });
    write(FILE, 'v2');
    hook('PostToolUse', { tool_name: 'Bash' });
    assert.equal(hook('Stop').decision, 'block');
  });

  it('liste le travail d\'une autre session sans bloquer celle-ci', () => {
    edit(FILE, 'v2', 'autre');
    hook('PreToolUse', { tool_name: 'Bash' });
    hook('PostToolUse', { tool_name: 'Bash' });
    assert.match(pendingBlock(), /Timer\.tsx/);
    assert.equal(hook('Stop'), null);
    assert.equal(hook('Stop', {}, 'autre').decision, 'block');
  });

  it('ne boucle pas : un seul rappel par fin de tour', () => {
    edit(FILE, 'v2');
    assert.equal(hook('Stop', { stop_hook_active: true }), null);
  });

  it('ignore les tests et les réglages, qui ne se voient pas dans l\'app', () => {
    edit('src/components/Timer.test.tsx', 'x');
    edit('.claude/notes.md', 'x');
    assert.equal(hook('Stop'), null);
  });

  it('n\'attend rien quand un fichier revient à la version déjà décrite', () => {
    edit(FILE, 'v2');
    describeChange('Lance le minuteur.');
    edit(FILE, 'v3');
    edit(FILE, 'v2');
    assert.equal(hook('Stop'), null);
  });

  it('ne bloque jamais le travail si l\'entrée est illisible', () => {
    const run = spawnSync('node', [SCRIPT], { input: 'pas du json', encoding: 'utf8' });
    assert.equal(run.status, 0);
    assert.equal(run.stdout, '');
  });
});
