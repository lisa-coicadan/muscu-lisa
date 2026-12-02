#!/usr/bin/env node
// PreToolUse (Bash) : refuse tout `git push` vers une branche de production qui n'a pas été
// essayé sur « Muscu DEV » puis validé par Lisa. Voir lib.mjs.
import { config, git, hasOpenQuote, judgePush, parsePushes, projectDirOf, pushTargets, readStdinJson, stripHeredocs } from './lib.mjs';

function deny(reason) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
}

async function main() {
  const event = await readStdinJson();
  if (!event || event.tool_name !== 'Bash') return;
  const command = event.tool_input?.command ?? '';
  if (!/\bgit\b[^|;&\n]*\bpush\b/.test(command)) return;
  const projectDir = projectDirOf(event);

  // En cas de doute sur la lecture de la commande, on refuse : un envoi non lu ne doit jamais passer.
  const visible = stripHeredocs(command);
  const unquoted = visible.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
  const pushes = parsePushes(command, event.cwd || process.cwd());
  if ((hasOpenQuote(visible) && /\bpush\b/.test(visible)) || (!pushes.length && /(^|[;&|\n]\s*)git\b[^;&|\n]*\bpush\b/.test(unquoted))) {
    deny("⛔ Je n'arrive pas à lire cette commande avec certitude (guillemet ouvert ou forme inhabituelle) : par prudence, l'envoi est refusé. Écris le « git push » seul, dans une commande simple.");
    return;
  }

  for (const push of pushes) {
    if (push.flags.dryRun) continue;
    const remote = push.remote ?? config.remote;
    const current = git(push.cwd, ['symbolic-ref', '--short', 'HEAD']);
    for (const target of pushTargets(push, current)) {
      if (target.all) {
        deny(`⛔ « git push --all/--mirror » est refusé : il enverrait aussi ${config.protectedBranches.join(' et ')} sans validation. Précise la branche (par exemple : git push ${remote} ${config.devBranch}).`);
        return;
      }
      if (target.delete || !config.protectedBranches.includes(target.dest)) continue;
      const refusal = judgePush({ cwd: push.cwd, remote, src: target.src, dest: target.dest, projectDir });
      if (refusal) {
        deny(refusal);
        return;
      }
    }
  }
}

main().catch(() => {}).finally(() => process.exit(0));
