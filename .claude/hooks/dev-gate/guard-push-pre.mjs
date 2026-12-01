#!/usr/bin/env node
// PreToolUse (Bash) : refuse tout `git push` vers une branche de production qui n'a pas été
// essayé sur « Muscu DEV » puis validé par Lisa. Voir lib.mjs.
import { config, git, judgePush, parsePushes, projectDirOf, pushTargets, readStdinJson } from './lib.mjs';

function deny(reason) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
}

async function main() {
  const event = await readStdinJson();
  if (!event || event.tool_name !== 'Bash') return;
  const command = event.tool_input?.command ?? '';
  if (!/\bgit\b[^|;&\n]*\bpush\b/.test(command)) return;
  const projectDir = projectDirOf(event);

  for (const push of parsePushes(command, event.cwd || process.cwd())) {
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
