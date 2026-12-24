import { flushSync } from 'react-dom';

// Retoucher l'onglet déjà affiché ramène à sa page de base, quel que soit le nombre de pages ouvertes.
// Chaque page à flèche retour (SwipeBackScreen) s'inscrit ici ; on les referme une à une avec leur propre
// flèche, pour garder leurs garde-fous (modifications non enregistrées, séance en cours).

export interface OpenPage {
  element: () => HTMLElement | null;
  /** Referme la page. Retourne false si elle doit rester (elle a pu ouvrir sa confirmation). */
  close: () => boolean;
}

const pages = new Set<OpenPage>();
// Bien plus que le nombre de niveaux possible : évite seulement de tourner sans fin.
const MAX_LEVELS = 20;

export function registerPage(page: OpenPage): () => void {
  pages.add(page);
  return () => { pages.delete(page); };
}

// Séance reste montée, masquée, sous les autres onglets : ses pages ne comptent que quand on la voit.
function isShown(element: HTMLElement): boolean {
  for (let el: HTMLElement | null = element; el; el = el.parentElement) {
    if (el.hidden || el.style.display === 'none') return false;
  }
  return true;
}

// Celle du dessus est la dernière dans la page (une page contenue dans une autre vient après elle).
function topPage(): OpenPage | undefined {
  let top: { page: OpenPage; element: HTMLElement } | undefined;
  pages.forEach((page) => {
    const element = page.element();
    if (!element || !isShown(element)) return;
    if (!top || top.element.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) top = { page, element };
  });
  return top?.page;
}

const popupOpen = () => Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]')).some(isShown);

/** Referme toutes les pages ouvertes de l'onglet affiché. Une fenêtre ouverte attend d'abord sa réponse. */
export function returnToTabBase(): void {
  for (let level = 0; level < MAX_LEVELS; level++) {
    if (popupOpen()) return;
    const page = topPage();
    if (!page) return;
    let closed = false;
    // Immédiat : la page du dessous doit être à jour avant de la refermer à son tour.
    flushSync(() => { closed = page.close(); });
    if (!closed) return;
  }
}
