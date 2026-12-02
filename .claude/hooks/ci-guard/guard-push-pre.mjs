#!/usr/bin/env node
/**
 * CI guard — PreToolUse entry point for Bash, gates `git push` only.
 *
 * This repo pushes straight to `main` with no Pull Request, so GitHub
 * Actions CI (.github/workflows/ci.yml) can only report a failure *after*
 * the push already happened — it can't block it. This hook runs the same
 * blocking checks (typecheck + tests) locally, before the push leaves the
 * machine, and denies the push outright if either fails.
 *
 * Volontairement léger (décision de Lisa, 2026-12-02) : la suite complète
 * (1000+ tests) saturait la machine et faisait expirer des tests à tort. Ici :
 * lint (erreurs seulement, les warnings shadcn connus ne bloquent pas) + tsc
 * + SEULEMENT les tests liés aux fichiers modifiés, 2 processus au plus.
 * La suite complète et Playwright tournent sur GitHub Actions après le push.
 * Un dépassement de délai ne bloque jamais le push (ce n'est pas un échec).
 */

import { execSync } from 'node:child_process';

async function readStdinJson() {
  try {
    if (process.stdin.isTTY) return null;
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf-8');
    if (!raw.trim()) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isGitPushCommand(command) {
  return typeof command === 'string' && /\bgit\s+push\b/.test(command);
}

function run(cmd, cwd, timeoutMs = 120000) {
  try {
    execSync(cmd, { cwd, stdio: 'pipe', encoding: 'utf-8', timeout: timeoutMs });
    return { ok: true };
  } catch (err) {
    if (err.code === 'ETIMEDOUT' || err.signal === 'SIGTERM') return { ok: true, timedOut: true };
    const output = `${err.stdout || ''}\n${err.stderr || ''}`.trim();
    // Keep the tail: for tsc/vitest the actionable summary (error count,
    // failing test names) is at the end of the output, not the top.
    return { ok: false, output: output.slice(-4000) };
  }
}

function deny(reason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  }));
}

async function main() {
  const event = await readStdinJson();
  if (!event || event.tool_name !== 'Bash') return;

  const command = (event.tool_input && event.tool_input.command) || '';
  if (!isGitPushCommand(command)) return;

  const projectDir = process.env.CLAUDE_PROJECT_DIR || (event && event.cwd) || process.cwd();

  const tsc = run('npx tsc -p tsconfig.app.json --noEmit', projectDir);
  if (!tsc.ok) {
    deny(`⛔ Push bloqué : erreurs de typage (tsc -p tsconfig.app.json --noEmit).\n\n${tsc.output}\n\nCorrige les erreurs ci-dessus puis retente le push.`);
    return;
  }

  const lint = run('npm run lint --silent -- --quiet', projectDir);
  if (!lint.ok) {
    deny(`⛔ Push bloqué : erreurs de lint (npm run lint).\n\n${lint.output}\n\nCorrige les erreurs ci-dessus puis retente le push.`);
    return;
  }

  // Fichiers du code touchés par ce qui part : comparés à dev (ou main) distant.
  let base = '';
  for (const ref of ['origin/dev', 'origin/main']) {
    if (run(`git rev-parse --verify -q ${ref}`, projectDir).ok) { base = ref; break; }
  }
  if (!base) return;
  let files = [];
  try {
    files = execSync(`git diff --name-only ${base} HEAD`, { cwd: projectDir, encoding: 'utf-8' })
      .split('\n').filter((f) => /^src\/.*\.(ts|tsx)$/.test(f));
  } catch { return; }
  if (!files.length) return; // rien dans le code : pas de test à lancer

  const list = files.map((f) => JSON.stringify(f)).join(' ');
  const test = run(`npx vitest related --run --maxWorkers=2 ${list}`, projectDir, 180000);
  if (!test.ok) {
    deny(`⛔ Push bloqué : des tests liés aux fichiers modifiés échouent.\n\n${test.output}\n\nCorrige les tests ci-dessus puis retente le push.`);
    return;
  }
}

main()
  .catch(() => {})
  .finally(() => process.exit(0));
