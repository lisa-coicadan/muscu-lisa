import { useEffect } from 'react';

// Fige la page derrière un volet ou une fenêtre : on ne fait défiler que ce qui est devant.
export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const targets = [document.documentElement, document.body];
    const before = targets.map(t => t.style.overflow);
    targets.forEach(t => { t.style.overflow = 'hidden'; });
    return () => targets.forEach((t, i) => { t.style.overflow = before[i]; });
  }, [active]);
}
