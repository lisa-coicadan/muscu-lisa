// Mémoire des pages quittées. Quand on revient en arrière en glissant, la page précédente
// n'existe plus à l'écran : on en garde une copie figée, telle qu'elle était (défilement
// compris), pour la montrer sous la page qui glisse. Copie du DOM uniquement : rien n'est
// recalculé, rien n'est écrit dans les données.

export type ScreenId = 'calendar:month' | 'stats:main' | 'seance:select' | 'seance:recap' | 'seance:cardio' | 'compte:main' | 'admin:people' | 'moi:profil';

export interface ScreenSnapshot {
  node: HTMLElement;
  top: number;
  left: number;
  width: number;
  scrollY: number;
}

const snapshots = new Map<ScreenId, ScreenSnapshot>();
let revealed: ScreenId | null = null;

export function rememberScreen(id: ScreenId, element: HTMLElement): void {
  const rect = element.getBoundingClientRect();
  // Page masquée (onglet inactif) : rien de fidèle à retenir.
  if (!rect.width) return;
  const node = element.cloneNode(true) as HTMLElement;
  node.removeAttribute('style');
  node.classList.remove('animate-tab-fade', 'animate-slide-up');
  // La copie est posée telle quelle : une page intérieure ne doit pas y rejouer son arrivée par la droite.
  node.querySelectorAll('.animate-page-in').forEach((el) => el.classList.remove('animate-page-in'));
  // Une copie du DOM oublie le choix fait dans les listes déroulantes.
  const chosen = element.querySelectorAll('select');
  node.querySelectorAll('select').forEach((el, i) => { el.value = chosen[i].value; });
  snapshots.set(id, { node, top: rect.top, left: rect.left, width: rect.width, scrollY: window.scrollY });
}

export function recallScreen(id: ScreenId): ScreenSnapshot | undefined {
  return snapshots.get(id);
}

/** La prochaine page `id` affichée vient d'être découverte par un glissement. */
export function markRevealed(id: ScreenId): void {
  revealed = id;
}

export function isRevealed(id: ScreenId): boolean {
  return revealed === id;
}

export function clearRevealed(): void {
  revealed = null;
}

export function forgetScreens(): void {
  snapshots.clear();
  revealed = null;
}
