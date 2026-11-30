import { describe, it, expect } from 'vitest';
import { checkDeploy } from '../../scripts/check-deploy.mjs';

const site = (over: Record<string, { status?: number; cache?: string; body?: string }> = {}) =>
  (async (url: URL) => {
    const { status = 200, cache = 'no-cache', body = '<meta name="app-version" content="1.75.0" />' } = over[url.pathname] ?? {};
    return new Response(body, { status, headers: { 'cache-control': cache } });
  }) as unknown as typeof fetch;

describe('contrôle après mise en ligne', () => {
  it('ne signale rien quand tout va bien', async () => {
    await expect(checkDeploy('https://exemple.test', '1.75', site())).resolves.toEqual([]);
  });

  it('signale une ancienne version, un cache et un fichier absent', async () => {
    const problems = await checkDeploy('https://exemple.test', '1.76', site({
      '/sw.js': { cache: 'max-age=3600' },
      '/manifest.webmanifest': { status: 404 },
    }));
    expect(problems).toHaveLength(3);
    expect(problems.join(' ')).toMatch(/1\.75\.0 au lieu de 1\.76.*sw\.js : mis en cache.*réponse 404/);
  });

  it('ne confond pas 1.7 et 1.75', async () => {
    await expect(checkDeploy('https://exemple.test', '1.7', site())).resolves.toHaveLength(1);
  });
});
