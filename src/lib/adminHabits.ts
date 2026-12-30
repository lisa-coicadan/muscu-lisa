import { isShareEvent, usageLabel } from './usageFeatures';

// Aides d'affichage pour l'espace admin : versions et noms des fonctions. Purs, sans React.

/** Compare deux versions « 2.5 », « 2.1.4 » ou « 1.130 » nombre par nombre. Renvoie > 0 si a est plus récente. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

// Convention des versions (voir src/lib/appVersion.ts) : sur dev « 2.N » (N avance à chaque modification
// enregistrée), en production « 2.P.N » (P = numéro de la mise en production, N = version de dev envoyée).
// Les comptes notés avant le 21/12 portent la valeur brute du package : « 2.N.0 ». Seul N dit qui est le plus récent.

/** [majeur, N] : de quoi comparer « 2.56 », « 2.3.55 » et l'ancien « 2.55.0 ». */
function versionKey(v: string): [number, number] {
  const p = v.split('.').map((n) => parseInt(n, 10) || 0);
  if (p.length >= 3) return [p[0], p[2] === 0 ? p[1] : p[2]];
  return [p[0] ?? 0, p[1] ?? 0];
}
function compareBuilds(a: string, b: string): number {
  const [ma, na] = versionKey(a);
  const [mb, nb] = versionKey(b);
  return ma - mb || na - nb;
}

/** Version telle que Lisa la lit : « 2.3.55 » en production, « 2.56 » sur dev ; l'ancien « 2.55.0 » devient « 2.55 ». */
export function displayVersion(v: string | null | undefined): string {
  if (!v) return '';
  const p = v.split('.');
  return p.length >= 3 && p[2] === '0' ? `${p[0]}.${p[1]}` : v;
}

/** La version la plus récente parmi les comptes (null si aucune n'est connue). */
export function latestVersion(versions: (string | null | undefined)[]): string | null {
  const known = versions.filter((v): v is string => !!v);
  return known.length === 0 ? null : known.reduce((best, v) => {
    const d = compareBuilds(v, best);
    // À N égal, on garde la forme « 2.P.N » (plus parlante que l'ancien « 2.N.0 »).
    return d > 0 || (d === 0 && v.split('.').length === 3 && !v.endsWith('.0') && best.endsWith('.0')) ? v : best;
  });
}

export function isOutdated(version: string | null | undefined, latest: string | null): boolean {
  return !!latest && (!version || compareBuilds(version, latest) < 0);
}

/** Libellé lisible d'une fonction du journal. */
export function featureLabel(name: string, detail: string | null): string {
  if (isShareEvent(name)) return usageLabel(name, detail);
  const base: Record<string, string> = { tab_view: 'Onglet', mode_change: 'Changement de mode' };
  const tabs: Record<string, string> = { calendrier: 'Calendrier', seance: 'Séance', stats: 'Stats', amis: 'Amis', moi: 'Moi' };
  const label = base[name] ?? name;
  if (!detail) return label;
  return `${label} ${name === 'tab_view' ? tabs[detail] ?? detail : detail}`;
}
