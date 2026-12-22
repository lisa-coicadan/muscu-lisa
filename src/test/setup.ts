import { beforeEach } from "vitest";
import "@testing-library/jest-dom";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// Écran de séance : « Série en cours » part baissée dans les tests, qui vérifient la carte
// elle-même. Ceux de « Série en cours » la remontent (SessionDock.test.tsx).
beforeEach(() => { try { localStorage.setItem('fitness-tracker-session-dock', 'off'); } catch { /* sans stockage */ } });
