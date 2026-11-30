// Écriture des charges totales (tonnage) pour la lecture : arrondies à l'unité, milliers
// séparés par une espace insécable (« 4 762 »). Affichage uniquement, jamais stocké.
// Volontairement sans toLocaleString : son séparateur (U+202F en fr-FR) varie selon le
// moteur et n'est pas garanti dans la police de l'app ni dans le canvas de partage.
export function formatLoad(kg: number): string {
  return String(Math.round(kg)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
