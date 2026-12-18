import { inject } from '@vercel/analytics';

// Statistiques de visites anonymes de Vercel (pays, appareil, pages vues).
// Sans cookie, sans identifiant, rien sur le contenu des séances.
export function startVisitStats(): void {
  try {
    inject();
  } catch {
    // Une panne des statistiques ne doit jamais gêner l'app.
  }
}
