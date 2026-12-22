import { fingerprint } from './fingerprint';

// Réglages modifiés sur deux appareils : on envoie seulement ce que CE téléphone a changé depuis son dernier envoi,
// par-dessus ce que l'autre appareil a déjà enregistré. Fonctions pures.

/** Empreintes des réglages du téléphone au dernier envoi : par réglage, et par élément pour les listes ci-dessous. */
export type SettingsBase = Record<string, { fp: string; items?: Record<string, string> }>;

// Listes réunies élément par élément. Les autres réglages se remplacent d'un bloc.
const LISTS = ['workoutTypes', 'programs', 'plannedSessions', 'bodyWeightLogs', 'trueOneRepMaxes'];

type Settings = Record<string, unknown>;
const keyOf = (x: unknown) => { const id = (x as { id?: unknown } | null)?.id; return typeof id === 'string' && id ? `id:${id}` : `v:${fingerprint(x)}`; };
const byKey = (list: unknown[]) => new Map(list.map((x) => [keyOf(x), x]));

export function settingsBaseOf(settings: Settings): SettingsBase {
  const out: SettingsBase = {};
  for (const [k, v] of Object.entries(settings)) {
    if (v === undefined) continue;
    out[k] = { fp: fingerprint(v), ...(LISTS.includes(k) && Array.isArray(v) ? { items: Object.fromEntries([...byKey(v)].map(([id, x]) => [id, fingerprint(x)])) } : {}) };
  }
  return out;
}

function mergeList(local: unknown[], cloud: unknown[], base: Record<string, string>): unknown[] {
  const mine = byKey(local), theirs = byKey(cloud);
  const out: unknown[] = [];
  for (const [id, x] of mine) {
    if (base[id] !== fingerprint(x)) out.push(x); // ajouté ou modifié ici
    else if (theirs.has(id)) out.push(theirs.get(id)); // pas touché ici : la version du compte
    // sinon : supprimé sur l'autre appareil
  }
  // Inconnu ici : ajouté ailleurs. Connu au dernier envoi mais absent : supprimé ici.
  for (const [id, x] of theirs) if (!mine.has(id) && !(id in base)) out.push(x);
  return out;
}

/** Deux pesées le même jour : la dernière de la liste compte. Celles ajoutées ici passent donc après celles du compte. */
function mergeWeighIns(local: unknown[], cloud: unknown[], base: Record<string, string>): unknown[] {
  const theirs = byKey(cloud);
  const addedHere = (x: unknown) => !(keyOf(x) in base) && !theirs.has(keyOf(x));
  const merged = mergeList(local, cloud, base);
  return [...merged.filter((x) => !addedHere(x)), ...merged.filter(addedHere)];
}

/** `base` absente (jamais envoyé, ou ancienne version de l'app) : rien n'est retiré, le téléphone gagne en cas de désaccord. */
export function mergeSettings(local: Settings, cloud: Settings, base: SettingsBase = {}): Settings {
  const out: Settings = {};
  for (const k of new Set([...Object.keys(cloud), ...Object.keys(local)])) {
    const mine = local[k], theirs = cloud[k], before = base[k];
    if (mine === undefined) { if (!before) out[k] = theirs; continue; }
    if (before?.fp === fingerprint(mine)) { if (theirs !== undefined) out[k] = theirs; continue; }
    out[k] = LISTS.includes(k) && Array.isArray(mine) && Array.isArray(theirs) ? (k === 'bodyWeightLogs' ? mergeWeighIns : mergeList)(mine, theirs, before?.items ?? {}) : mine;
  }
  return out;
}
