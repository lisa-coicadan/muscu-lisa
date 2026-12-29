// Règles des pseudos, validées par Lisa le 29/12/2026. La base applique les mêmes
// (supabase/migrations/20261229010000_regles_pseudo.sql) : les changer ensemble.
export const PSEUDO_MIN = 3;
export const PSEUDO_MAX = 30;
export const PSEUDO_RULES = `${PSEUDO_MIN} à ${PSEUDO_MAX} caractères : lettres sans accent, chiffres, «\u00a0.\u00a0» ou «\u00a0_\u00a0». Au moins une lettre, et pas de point au début ni à la fin.`;

const RESERVED = ['admin', 'support', 'contact', 'officiel', 'muscu'];

/** Pendant la frappe : tout en minuscules et sans accent. Le reste est signalé, jamais retiré en silence. */
export const typedPseudo = (raw: string) =>
  raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFC');

/** Ce qui ne va pas, ou `null` si le pseudo respecte les règles. */
export function pseudoProblem(raw: string): string | null {
  const p = raw.trim();
  if (!p) return 'Choisis un pseudo.';
  if (/\s/.test(p)) return `Pas d’espace dans le pseudo : essaie ${p.replace(/\s+/g, '.')} ou ${p.replace(/\s+/g, '_')}.`;
  if (/[^a-z0-9._]/.test(p)) return 'Seulement des lettres minuscules sans accent, des chiffres, « . » ou « _ ».';
  if (p.startsWith('.') || p.endsWith('.')) return 'Pas de point au début ni à la fin.';
  if (p.includes('..')) return 'Pas deux points de suite.';
  if (p.length < PSEUDO_MIN) return `${PSEUDO_MIN} caractères minimum.`;
  if (p.length > PSEUDO_MAX) return `${PSEUDO_MAX} caractères maximum.`;
  if (!/[a-z]/.test(p)) return 'Il faut au moins une lettre.';
  const bare = p.replace(/[._]/g, '');
  if (RESERVED.includes(bare) || bare.includes('musculisa')) return 'Ce pseudo est réservé. Choisis-en un autre.';
  return null;
}
