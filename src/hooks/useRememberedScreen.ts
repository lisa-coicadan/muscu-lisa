import { useLayoutEffect, useRef, useState } from 'react';
import { ScreenId, clearRevealed, isRevealed, recallScreen, rememberScreen } from '@/lib/screenMemory';

// Mémorise la page au moment où on la quitte. Si elle réapparaît parce qu'on a glissé
// jusqu'à elle, elle reprend le défilement de sa copie et ne rejoue pas son fondu
// d'entrée : elle est déjà sous les yeux.
export function useRememberedScreen(id: ScreenId | undefined, className = '') {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const [revealed] = useState(() => id !== undefined && isRevealed(id));

  useLayoutEffect(() => {
    if (!id) return;
    const node = nodeRef.current;
    if (revealed) {
      const snapshot = recallScreen(id);
      if (snapshot) window.scrollTo(0, snapshot.scrollY);
      clearRevealed();
    }
    return () => { if (node) rememberScreen(id, node); };
  }, [id, revealed]);

  return {
    nodeRef,
    className: revealed ? className.replace('animate-tab-fade', '').trim() : className,
  };
}
