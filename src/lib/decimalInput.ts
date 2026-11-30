// Saisie d'un nombre à virgule (poids du corps, vrai 1RM) : la virgule et le point sont
// acceptés. Ces champs sont en type="text" + inputMode="decimal", comme les poids de séance :
// un type="number" peut refuser la virgule selon le navigateur.

interface DecimalOptions {
  /** Pour un vrai 1RM : une charge négative représente une assistance (tractions, dips). */
  allowNegative?: boolean;
}

/** Ne garde que les chiffres et un seul séparateur, tel que tapé (la virgule reste visible). */
export function sanitizeDecimalInput(raw: string, { allowNegative = false }: DecimalOptions = {}): string {
  const sign = allowNegative && raw.trim().startsWith('-') ? '-' : '';
  const cleaned = raw.replace(/[^\d.,]/g, '');
  const sep = cleaned.search(/[.,]/);
  if (sep === -1) return sign + cleaned;
  return sign + cleaned.slice(0, sep + 1) + cleaned.slice(sep + 1).replace(/[.,]/g, '');
}

/** Valeur à enregistrer, ou null si la saisie ne contient pas de nombre : ne jamais écrire NaN. */
export function parseDecimalInput(raw: string, { allowNegative = false }: DecimalOptions = {}): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(normalized)) return null;
  if (!allowNegative && normalized.startsWith('-')) return null;
  return parseFloat(normalized);
}
