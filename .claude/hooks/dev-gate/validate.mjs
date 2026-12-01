#!/usr/bin/env node
// Enregistre la validation de Lisa : node .claude/hooks/dev-gate/validate.mjs <version> "<ses mots exacts>"
// À n'exécuter qu'après son accord explicite, avec ce qu'elle a réellement écrit.
import { config, git, isOnDev, projectDirOf, writeValidated } from './lib.mjs';

const [target, ...words] = process.argv.slice(2);
const said = words.join(' ').trim();
if (!target || !said) {
  console.error('Usage : node .claude/hooks/dev-gate/validate.mjs <version> "<mots exacts de Lisa>"');
  process.exit(1);
}
const sha = git(process.cwd(), ['rev-parse', '--verify', `${target}^{commit}`]);
if (!sha) { console.error(`Version introuvable : ${target}`); process.exit(1); }
git(process.cwd(), ['fetch', '-q', config.remote, config.devBranch]);
if (!isOnDev(process.cwd(), sha)) {
  console.error(`Refusé : ${sha.slice(0, 7)} n'est pas sur ${config.remote}/${config.devBranch}. Envoie-la d'abord sur ${config.devBranch}.`);
  process.exit(1);
}
writeValidated(projectDirOf(null), { sha, at: new Date().toISOString(), words: said });
console.log(`Validation enregistrée pour ${sha.slice(0, 7)} : « ${said} ». Un envoi vers ${config.protectedBranches.join(' / ')} de cette version exacte est maintenant possible.`);
