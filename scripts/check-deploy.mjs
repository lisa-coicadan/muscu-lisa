// Contrôle après mise en ligne : le site répond, la version est la bonne, et les fichiers
// qui annoncent une nouvelle version ne sont pas mis en cache.
//   node scripts/check-deploy.mjs https://muscu-lisa.fr 1.75
import { pathToFileURL } from 'node:url';

export async function checkDeploy(base, expectedVersion, fetcher = fetch) {
  const problems = [];
  for (const path of ['/', '/index.html', '/sw.js', '/manifest.webmanifest']) {
    const response = await fetcher(new URL(path, base));
    if (response.status !== 200) {
      problems.push(`${path} : réponse ${response.status}`);
      continue;
    }
    const cache = response.headers.get('cache-control') ?? '';
    if (!cache.includes('no-cache')) problems.push(`${path} : mis en cache (« ${cache} »)`);
    if (path === '/') {
      const version = (await response.text()).match(/<meta name="app-version" content="([^"]+)"/)?.[1];
      if (!version) problems.push('/ : numéro de version introuvable');
      else if (expectedVersion && version !== expectedVersion && !version.startsWith(`${expectedVersion}.`)) {
        problems.push(`/ : version ${version} au lieu de ${expectedVersion}`);
      }
    }
  }
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [base, version] = process.argv.slice(2);
  const problems = await checkDeploy(base, version);
  if (problems.length) {
    console.error(`Mise en ligne à vérifier :\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log('Mise en ligne conforme.');
}
