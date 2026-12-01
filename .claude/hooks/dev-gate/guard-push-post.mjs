#!/usr/bin/env node
// PostToolUse (Bash) : après un envoi sur `dev`, rappelle à Claude de donner à Lisa la liste
// exacte de ce qu'elle doit essayer dans « Muscu DEV ».
import { config, git, parsePushes, projectDirOf, pushTargets, readStdinJson, remoteRef, testListFor } from './lib.mjs';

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
