import type { UserHabits } from './cloudSync/account';

// Aides d'affichage pour l'espace admin : versions et habitudes. Purs, sans React.

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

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

/** La version la plus récente parmi les comptes (null si aucune n'est connue). */
export function latestVersion(versions: (string | null | undefined)[]): string | null {
  const known = versions.filter((v): v is string => !!v);
  return known.length === 0 ? null : known.reduce((best, v) => (compareVersions(v, best) > 0 ? v : best));
}

export function isOutdated(version: string | null | undefined, latest: string | null): boolean {
  return !!latest && (!version || compareVersions(version, latest) < 0);
}

const peak = (counts: Record<string, number>) => {
  const entries = Object.entries(counts).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  return entries.length ? { key: Number(entries[0][0]), count: entries[0][1] } : null;
};

/** « surtout le mardi, vers 18 h » (ou « pas encore assez d'ouvertures »). */
export function usagePattern(h: Pick<UserHabits, 'weekdays' | 'hours' | 'opens30d'>): string {
  if (h.opens30d < 3) return 'pas encore assez d’ouvertures';
  const d = peak(h.weekdays);
  const hr = peak(h.hours);
  return [d ? `surtout le ${DAYS[d.key - 1]}` : null, hr ? `vers ${hr.key} h` : null].filter(Boolean).join(', ');
}

/** Libellé lisible d'une fonction du journal. */
export function featureLabel(name: string, detail: string | null): string {
  const base: Record<string, string> = { tab_view: 'Onglet', share_image: 'Partage d’image', mode_change: 'Changement de mode' };
  const tabs: Record<string, string> = { calendrier: 'Calendrier', seance: 'Séance', stats: 'Stats', amis: 'Amis', moi: 'Moi' };
  const label = base[name] ?? name;
  if (!detail) return label;
  return `${label} ${name === 'tab_view' ? tabs[detail] ?? detail : detail}`;
}
