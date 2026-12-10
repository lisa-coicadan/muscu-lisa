#!/usr/bin/env node
// PostToolUse (Bash) : après un envoi sur `dev`, rappelle à Claude de donner à Lisa la liste
// exacte de ce qu'elle doit essayer dans « Muscu DEV ».
import fs from 'node:fs';
import path from 'node:path';
import { config, git, parsePushes, projectDirOf, pushTargets, readStdinJson, remoteRef, testListFor } from './lib.mjs';

// Après un envoi réussi vers la production : release.json passe au numéro suivant (la version
// envoyée affichait lastProd+1, la prochaine affichera lastProd+2). Le fichier modifié part avec
// le prochain commit ; rien à faire à la main.
function countProdRelease(push, current) {
  try {
    const target = pushTargets(push, current).find(t => t.dest === config.productionBranch && t.src && !t.delete);
    if (!target) return;
    const shipped = JSON.parse(git(push.cwd, ['show', `${target.src}:release.json`]) || 'null');
    if (!shipped || !Number.isInteger(shipped.lastProd)) return;
    const top = git(push.cwd, ['rev-parse', '--show-toplevel']);
    const file = path.join(top, 'release.json');
    const now = JSON.parse(fs.readFileSync(file, 'utf-8'));
    if (now.lastProd > shipped.lastProd) return; // déjà compté
    fs.writeFileSync(file, JSON.stringify({ ...now, lastProd: shipped.lastProd + 1 }) + '\n');
  } catch { /* meilleur effort */ }
}

async function main() {
  const event = await readStdinJson();
  if (!event || event.tool_name !== 'Bash') return;
  const command = event.tool_input?.command ?? '';
  if (!/\bgit\b[^|;&\n]*\bpush\b/.test(command)) return;
  const output = JSON.stringify(event.tool_response ?? '');
  if (/rejected|error|fatal|refused|erreur/i.test(output) && !/->/.test(output)) return;

  for (const push of parsePushes(command, event.cwd || process.cwd())) {
    if (push.flags.dryRun) continue;
    const remote = push.remote ?? config.remote;
    const current = git(push.cwd, ['symbolic-ref', '--short', 'HEAD']);
    countProdRelease(push, current);
    const target = pushTargets(push, current).find(t => t.dest === config.devBranch && t.src);
    if (!target) continue;
    const sha = git(push.cwd, ['rev-parse', '--verify', `${target.src}^{commit}`]);
    if (!sha) continue;
    const base = git(push.cwd, ['rev-parse', '--verify', remoteRef(remote, config.productionBranch)]);
    const list = testListFor(push.cwd, base, sha);
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext: `Envoi sur « ${config.devBranch} » réussi (${sha.slice(0, 7)}). OBLIGATOIRE : donne maintenant à Lisa, en français simple, la liste exacte à essayer dans « Muscu DEV » (ci-dessous). `
          + `N'enregistre sa validation (node .claude/hooks/dev-gate/validate.mjs ${sha.slice(0, 7)} "<ses mots>") qu'après son accord explicite : sans elle, aucun envoi vers ${config.protectedBranches.join(' / ')} ne passera.\n\n${list}`,
      },
    }));
    return;
  }
}

main().catch(() => {}).finally(() => process.exit(0));
