import type { AppChannel } from './appChannel';

// package.json porte le numéro de commit (« 2.6.0 » = 6e version d'essai). En production on
// affiche « 2.1.6 » : 12e mise en production, construite sur la 65e version d'essai.
export function formatAppVersion(raw: string | null | undefined, channel: AppChannel, prodCount?: string | number | null): string {
  if (!raw) return '';
  const [major, minor] = raw.split('.');
  const dev = `${major}.${minor}`;
  const prod = Number(prodCount);
  if (channel === 'dev' || !Number.isInteger(prod) || prod < 0) return dev;
  return `${major}.${prod}.${minor}`;
}

export function readAppVersion(channel: AppChannel): string {
  const meta = (name: string) => document.querySelector(`meta[name="${name}"]`)?.getAttribute('content');
  return formatAppVersion(meta('app-version'), channel, meta('app-release'));
}
