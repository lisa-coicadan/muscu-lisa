#!/usr/bin/env node
// Affiche ce que Lisa doit essayer : node .claude/hooks/dev-gate/a-tester.mjs [version] [depuis]
//   version : commit ou branche (défaut : HEAD)   depuis : point de départ (défaut : la production)
import { config, git, remoteRef, testListFor } from './lib.mjs';

const [target = 'HEAD', since] = process.argv.slice(2);
const sha = git(process.cwd(), ['rev-parse', '--verify', `${target}^{commit}`]);
if (!sha) { console.error(`Version introuvable : ${target}`); process.exit(1); }
const base = since ? git(process.cwd(), ['rev-parse', '--verify', `${since}^{commit}`]) : git(process.cwd(), ['rev-parse', '--verify', remoteRef(config.remote, config.productionBranch)]);
console.log(`À essayer dans « Muscu DEV » (${sha.slice(0, 7)}${base ? `, depuis ${base.slice(0, 7)}` : ''}) :\n`);
console.log(testListFor(process.cwd(), base, sha));
