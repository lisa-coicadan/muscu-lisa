#!/usr/bin/env node
/**
 * Demo-data guard — PostToolUse entry point for Edit|Write|MultiEdit.
 *
 * The recruiter demo (src/lib/demoData.ts, wired from Index.tsx's "I'm a
 * recruiter, view a demo" flow) generates a full fake AppData object by
 * hand — it does not derive its shape from types.ts automatically. So any
 * edit to src/lib/types.ts (a new AppData/Exercise/SessionLog/... field, a
 * new method/feature) can silently go unrepresented in the demo: nothing
 * breaks, the demo just won't show an example of it.
 *
 * Out of scope files: exits immediately, no output. In scope (types.ts
 * touched with a real content change, not just a comment/whitespace edit):
 * emits a non-blocking reminder via PostToolUse additionalContext — this
 * never blocks the edit or asks for permission, it just nudges the
 * in-progress turn to also check src/lib/demoData.ts.
 */

import path from 'node:path';
import { readStdinJson, resolveProjectDir, extractOldNew } from '../data-risk-guard/lib.mjs';

function isCommentOrBlank(line) {
  const t = line.trim();
  return t === '' || t.startsWith('//') || t.startsWith('*') || t.startsWith('/*');
}

function hasRealChange(oldText, newText) {
  const oldLines = new Set(oldText.split('\n').map(l => l.trim()).filter(l => !isCommentOrBlank(l)));
  const newLines = newText.split('\n').map(l => l.trim()).filter(l => !isCommentOrBlank(l));
  return newLines.some(l => !oldLines.has(l));
}

async function main() {
  const event = await readStdinJson();
  if (!event || !['Edit', 'Write', 'MultiEdit'].includes(event.tool_name)) return;

  const input = event.tool_input || {};
  const filePath = input.file_path;
  if (!filePath) return;

  const projectDir = resolveProjectDir(event);
  const rel = path.relative(projectDir.normalize('NFC'), filePath.normalize('NFC')).replace(/\\/g, '/');
  if (!rel.endsWith('src/lib/types.ts')) return;

  const { oldText, newText } = extractOldNew(event.tool_name, input);
  if (!hasRealChange(oldText, newText)) return;

  const message = [
    'src/lib/types.ts a changé.',
    "Si ça ajoute ou modifie un champ/une fonctionnalité des données (AppData, Exercise, SessionLog, CardioSession, ...), pense à l'illustrer aussi dans src/lib/demoData.ts",
    '(le générateur de données pour la démo recruteur, voir la fonction generateDemoData) — sinon la démo continuera de fonctionner mais n\'en montrera pas d\'exemple.',
  ].join(' ');

  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: message },
  }));
}

main()
  .catch(() => {}) // never break the turn on an unexpected hook bug
  .finally(() => process.exit(0));
