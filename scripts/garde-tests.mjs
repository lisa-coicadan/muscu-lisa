#!/usr/bin/env node
// Garde des tests : refuse qu'un test soit retiré, désactivé ou allégé sans l'accord de Lisa.
// Compare la version envoyée à la dernière mise en production. Lancé par la CI (.github/workflows/ci.yml).
//   node scripts/garde-tests.mjs [base]                 : la liste en français ; sortie 1 s'il manque un accord
//   node scripts/garde-tests.mjs accord "<ses mots>" <fichiers> : note l'accord de Lisa, SEULEMENT avec ce qu'elle a écrit et pour les fichiers dont elle a parlé
// L'accord vaut pour les points affichés à ce moment-là : un test allégé ensuite en demande un nouveau.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

export const ACCORDS = '.github/accords-tests.json';
const isTest = f => /^(src|e2e)\/.*\.(test|spec)\.tsx?$/.test(f) || /^supabase\/tests\/[^/]+\.check\.mjs$/.test(f);
// Ce qui décide quels tests tournent et ce qui les fait échouer.
const isRule = f => ['.github/workflows/ci.yml', 'vitest.config.ts', 'playwright.config.ts', 'scripts/garde-tests.mjs', 'src/test/setup.ts', 'supabase/tests/package.json'].includes(f);
const SCRIPTS = ['test', 'test:coverage', 'test:e2e', 'lint'];

const TEST = new Set(['it', 'test']);
const SQL_CHECKS = new Set(['check', 'denied', 'expectOk', 'expectDenied']);
const OFF = new Set(['skip', 'only', 'todo', 'fails', 'fixme', 'skipIf', 'runIf']);
const LOOSE = new Set(['toBeTruthy', 'toBeFalsy', 'toBeDefined', 'toBeUndefined', 'anything', 'any']);

/** « it.skip.each([...]) » → { root: 'it', mods: ['skip', 'each'], rows } */
function chainOf(expr) {
  const mods = [];
  let rows = 0;
  while (true) {
    if (ts.isPropertyAccessExpression(expr)) { mods.unshift(expr.name.text); expr = expr.expression; }
    else if (ts.isCallExpression(expr)) { if (expr.arguments[0] && ts.isArrayLiteralExpression(expr.arguments[0])) rows = expr.arguments[0].elements.length; expr = expr.expression; }
    else if (ts.isTaggedTemplateExpression(expr)) expr = expr.tag;
    else return { root: ts.isIdentifier(expr) ? expr.text : '', mods, rows };
  }
}

/** Les tests d'un fichier : nom complet → nombre de vérifications, vérifications vagues, cas joués, désactivé ou non. */
export function readTests(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : undefined);
  const sql = file.endsWith('.check.mjs');
  const tests = new Map();
  const outside = { name: '', checks: 0, loose: 0, rows: 0, off: 0, body: '' };
  const visit = (node, path, current, off) => {
    if (ts.isCallExpression(node)) {
      const { root, mods, rows } = chainOf(node.expression);
      const switched = mods.some(m => OFF.has(m)) || /^x(it|test|describe)$|^f(it|describe)$/.test(root);
      const title = node.arguments[0] && (ts.isStringLiteralLike(node.arguments[0]) ? node.arguments[0].text : node.arguments[0].getText(source));
      const named = node.arguments.length > 1 || mods.includes('todo');
      if (sql && SQL_CHECKS.has(root) && !mods.length && named) {
        add(tests, { name: title, checks: 1, loose: 0, rows: 0, off: 0, body: node.getText(source) });
        return;
      }
      if (/^[xf]?describe$/.test(root) && named || (root === 'test' && mods.includes('describe') && named)) {
        node.arguments.forEach(a => visit(a, [...path, title], current, off || switched));
        return;
      }
      if ((TEST.has(root) || /^[xf](it|test)$/.test(root)) && named && (!mods.length || mods.every(m => m === 'each' || m === 'concurrent' || OFF.has(m)))) {
        const body = node.arguments.slice(1).map(a => a.getText(source).replace(/\s+/g, ' ')).join(',');
        const t = { name: [...path, title].join(' > '), checks: 0, loose: 0, rows, off: off || switched ? 1 : 0, body };
        node.arguments.slice(1).forEach(a => visit(a, path, t, off));
        add(tests, t);
        return;
      }
      const inside = current;
      if (switched && (TEST.has(root) || root === 'ctx' || root === 'context')) inside.off = 1; // test.skip(condition) dans un test
      if (root === 'expect' && ts.isIdentifier(node.expression) || (root === 'expect' && mods.length === 1 && ['poll', 'soft'].includes(mods[0]))) inside.checks++;
    }
    if (ts.isPropertyAccessExpression(node) && LOOSE.has(node.name.text) && chainOf(node).root === 'expect') current.loose++;
    ts.forEachChild(node, child => visit(child, path, current, off));
  };
  visit(source, [], outside, false);
  return { tests, outside };
}
function add(tests, t) {
  const same = tests.get(t.name);
  if (!same) { tests.set(t.name, { ...t, count: 1 }); return; }
  for (const k of ['checks', 'loose', 'rows', 'off']) same[k] += t[k];
  same.count++; same.body += t.body;
}

const point = (kind, file, name, detail, extra = '') => ({ kind, file, name, detail, id: createHash('sha256').update([kind, file, name, detail, extra].join('\n')).digest('hex').slice(0, 12) });
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** `before` et `after` : { chemin: contenu }. `points` demande un accord ; `infos` est seulement montré. */
export function compare(before, after) {
  const points = [], infos = [];
  const all = {}, cache = {};
  const beforeTests = file => (cache[file] ??= readTests(file, before[file]));
  for (const [file, text] of Object.entries(after)) if (isTest(file)) all[file] = readTests(file, text);
  const news = Object.entries(all).flatMap(([file, r]) => [...r.tests.values()].filter(t => !(before[file] && beforeTests(file).tests.has(t.name))));
  for (const file of Object.keys(before).filter(isTest).sort()) {
    if (before[file] === after[file]) continue;
    const old = beforeTests(file), now = all[file];
    for (const t of old.tests.values()) {
      let n = now?.tests.get(t.name);
      if (!n) {
        // Déplacé dans un autre fichier, ou renommé sans toucher à ce qu'il vérifie : rien n'est perdu.
        const i = news.findIndex(x => x.name === t.name || (x.body === t.body && x.rows >= t.rows));
        if (i >= 0) [n] = news.splice(i, 1);
      }
      if (!n) { points.push(point('retiré', file, t.name, `${plural(t.checks, 'vérification')} en moins`, t.body)); continue; }
      if (n.off > t.off) points.push(point('désactivé', file, t.name, 'il ne tourne plus à chaque fois'));
      if (n.checks < t.checks || n.count < t.count) points.push(point('allégé', file, t.name, `${plural(t.checks, 'vérification')} avant, ${n.checks} maintenant`, n.body));
      else if (n.loose > t.loose && n.checks - t.checks < n.loose - t.loose) points.push(point('allégé', file, t.name, 'une vérification précise est devenue vague', n.body));
      if (n.rows < t.rows) points.push(point('allégé', file, t.name, `${plural(t.rows, 'cas')} essayés avant, ${n.rows} maintenant`, n.body));
      if (n.body !== t.body && !points.some(p => p.file === file && p.name === t.name)) infos.push({ file, name: t.name });
    }
    if (now && now.outside.checks < old.outside.checks) points.push(point('allégé', file, 'vérifications communes du fichier', `${old.outside.checks} avant, ${now.outside.checks} maintenant`));
    if (now && now.outside.off > old.outside.off) points.push(point('désactivé', file, 'tout le fichier', 'il ne tourne plus à chaque fois'));
  }
  // Un test ajouté déjà désactivé, ou « only », qui fait taire tous les autres du fichier.
  for (const [file, r] of Object.entries(all)) for (const t of r.tests.values()) {
    if (t.off && !(before[file] && beforeTests(file).tests.has(t.name))) points.push(point('désactivé', file, t.name, 'ajouté mais il ne tourne pas à chaque fois'));
  }
  for (const file of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (isRule(file) && before[file] !== undefined && before[file] !== after[file]) points.push(point('règle', file, 'réglage des contrôles', after[file] === undefined ? 'supprimé' : 'modifié', after[file] ?? ''));
  }
  const scripts = text => JSON.stringify(SCRIPTS.map(s => text && JSON.parse(text).scripts?.[s]));
  if (before['package.json'] && scripts(before['package.json']) !== scripts(after['package.json'])) points.push(point('règle', 'package.json', 'commandes de test', 'modifiées', scripts(after['package.json'])));
  return { points, infos };
}

export const missing = (points, accords) => {
  const agreed = new Set(accords.filter(a => a.mots?.trim()).flatMap(a => a.points.map(p => p.id)));
  return points.filter(p => !agreed.has(p.id));
};

/** Un « oui » ne vaut que pour les fichiers dont Lisa a parlé. */
export const about = (points, files) => points.filter(p => files.includes(p.file));

export function report({ points, infos }, accords) {
  const wait = new Set(missing(points, accords));
  const line = p => `- **${p.kind}** : « ${p.name} » (${p.detail}) — \`${p.file}\``;
  const waiting = points.filter(p => wait.has(p)), agreed = points.filter(p => !wait.has(p));
  return [
    '## Tests : ce qui change depuis la dernière mise en production', '',
    waiting.length ? `⛔ ${plural(waiting.length, 'point')} à faire accepter par Lisa :` : '✅ Aucun test retiré, désactivé ou allégé sans accord.', ...waiting.map(line),
    ...(agreed.length ? ['', `Déjà acceptés par Lisa (${agreed.length}) :`, ...agreed.map(line)] : []),
    ...(infos.length ? ['', `Tests réécrits avec au moins autant de vérifications, à relire (${infos.length}) :`, ...infos.map(i => `- « ${i.name} » — \`${i.file}\``)] : []),
  ].join('\n');
}

// ---------- Commande ----------
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
const watched = f => isTest(f) || isRule(f) || f === 'package.json';
const fromGit = rev => Object.fromEntries(git('-c', 'core.quotepath=off', 'ls-tree', '-r', '--name-only', rev).split('\n').filter(watched).map(f => [f, git('show', `${rev}:${f}`)]));
const fromDisk = () => Object.fromEntries(git('-c', 'core.quotepath=off', 'ls-files', '-co', '--exclude-standard').split('\n').filter(f => watched(f) && fs.existsSync(f)).map(f => [f, fs.readFileSync(f, 'utf8')]));

function main([command, ...rest]) {
  const agree = command === 'accord';
  // En CI, sur la branche de production elle-même : la version d'avant l'envoi.
  const wanted = (!agree && command) || process.env.GARDE_BASE || 'origin/migration';
  const base = git('merge-base', wanted, 'HEAD').trim();
  const accords = fs.existsSync(ACCORDS) ? JSON.parse(fs.readFileSync(ACCORDS, 'utf8')) : [];
  const result = compare(fromGit(base), fromDisk());
  if (agree) {
    const mots = rest[0]?.trim(), files = rest.slice(1);
    const points = about(missing(result.points, accords), files).map(({ id, kind, file, name, detail }) => ({ id, kind, file, name, detail }));
    if (!mots || !files.length) { console.error('Usage : node scripts/garde-tests.mjs accord "<mots exacts de Lisa>" <fichiers concernés…>'); process.exit(2); }
    if (!points.length) { console.log('Rien à accepter.'); return; }
    fs.writeFileSync(ACCORDS, JSON.stringify([...accords, { date: new Date().toISOString().slice(0, 10), mots, points }], null, 2) + '\n');
    console.log(`Accord noté pour ${plural(points.length, 'point')} : « ${mots} »`);
    return;
  }
  const text = report(result, accords);
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
  if (missing(result.points, accords).length) process.exit(1);
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) main(process.argv.slice(2));
