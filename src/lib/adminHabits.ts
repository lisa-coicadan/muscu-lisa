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

/** Exemple 100 % fictif pour voir à quoi ressemble la section Habitudes : jamais lu ni écrit dans la base. */
export function demoHabits(): UserHabits[] {
  return [
    { pseudo: 'Camille (exemple)', appVersion: '2.41', accountAgeDays: 40, lastSeen: new Date().toISOString(), opens30d: 38, activeDays30d: 19,
      weekdays: { '1': 9, '3': 8, '5': 10, '6': 6 }, hours: { '18': 21, '19': 9, '7': 5 },
      features: [{ name: 'tab_view', detail: 'seance', count: 41 }, { name: 'tab_view', detail: 'stats', count: 17 }, { name: 'share_image', detail: null, count: 6 }, { name: 'tab_view', detail: 'amis', count: 4 }],
      sessionsStarted: 17, sessionsSaved: 16, sessionsAbandoned: 1,
      programs: [{ name: '5/3/1', sessions: 12 }, { name: 'Haut du corps', sessions: 4 }], mode: 'complete' },
    { pseudo: 'Théo (exemple)', appVersion: '2.38', accountAgeDays: 25, lastSeen: new Date(Date.now() - 5 * 86_400_000).toISOString(), opens30d: 7, activeDays30d: 5,
      weekdays: { '2': 4, '7': 3 }, hours: { '12': 4, '21': 3 },
      features: [{ name: 'tab_view', detail: 'seance', count: 9 }, { name: 'tab_view', detail: 'calendrier', count: 3 }],
      sessionsStarted: 6, sessionsSaved: 3, sessionsAbandoned: 3,
      programs: [{ name: 'Full body', sessions: 3 }], mode: 'simple' },
    { pseudo: 'Inès (exemple)', appVersion: null, accountAgeDays: 4, lastSeen: null, opens30d: 1, activeDays30d: 1,
      weekdays: { '4': 1 }, hours: { '20': 1 }, features: [],
      sessionsStarted: 0, sessionsSaved: 0, sessionsAbandoned: 0, programs: [], mode: 'simple' },
  ];
}

/** « 2 programmes : 5/3/1 ×12 · Haut du corps ×4 » (ou « aucun programme »). */
export function programsLabel(programs: { name: string; sessions: number }[]): string {
  if (programs.length === 0) return 'aucun programme';
  return `${programs.length} programme${programs.length > 1 ? 's' : ''} : ${programs.map((p) => `${p.name} ×${p.sessions}`).join(' · ')}`;
}

/** Libellé lisible d'une fonction du journal. */
export function featureLabel(name: string, detail: string | null): string {
  const base: Record<string, string> = { tab_view: 'Onglet', share_image: 'Partage d’image', mode_change: 'Changement de mode' };
  const tabs: Record<string, string> = { calendrier: 'Calendrier', seance: 'Séance', stats: 'Stats', amis: 'Amis', moi: 'Moi' };
  const label = base[name] ?? name;
  if (!detail) return label;
  return `${label} ${name === 'tab_view' ? tabs[detail] ?? detail : detail}`;
}
