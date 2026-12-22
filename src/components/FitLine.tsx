import { useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * Une seule ligne, quoi qu'il arrive : le texte rétrécit juste assez pour tenir dans la largeur.
 * `min` : taille la plus petite (px). `wrap` : passe à la ligne si même cette taille ne suffit pas.
 */
const FitLine = ({ children, className = '', min = 8, wrap = false }: { children: ReactNode; className?: string; min?: number; wrap?: boolean }) => {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = -1;
    const fit = () => {
      width = el.clientWidth;
      el.style.fontSize = '';
      el.style.whiteSpace = '';
      if (!width || el.scrollWidth <= width) return;
      const size = Math.floor(parseFloat(getComputedStyle(el).fontSize) * (width / el.scrollWidth) * 10) / 10;
      el.style.fontSize = `${Math.max(min, size)}px`;
      if (wrap && size < min) el.style.whiteSpace = 'normal';
    };
    fit();
    // Largeur changée (écran tourné, liste dépliée) ou police arrivée après coup : on remesure.
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => { if (el.clientWidth !== width) fit(); });
    observer?.observe(el);
    let alive = true;
    void document.fonts?.ready?.then(() => { if (alive) fit(); });
    return () => { alive = false; observer?.disconnect(); };
  });
  return <span ref={ref} className={`block min-w-0 overflow-hidden whitespace-nowrap ${className}`}>{children}</span>;
};

export default FitLine;
