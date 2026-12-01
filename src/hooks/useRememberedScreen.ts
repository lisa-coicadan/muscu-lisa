import { useLayoutEffect, useRef, useState } from 'react';
import { ScreenId, clearRevealed, isRevealed, recallScreen, rememberScreen } from '@/lib/screenMemory';

// Une page qui s'ouvre commence en haut : les pages se remplacent sur place (pas de
// routes), elle hériterait sinon du défilement de la précédente. Seule exception, la page
// retrouvée en glissant vers l'arrière : elle reprend le défilement de sa copie et ne
// rejoue pas son fondu d'entrée, elle est déjà sous les yeux. Mémorise aussi la page au
// moment où on la quitte.
export function useRememberedScreen(id: ScreenId | undefined, className = '') {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const [revealed] = useState(() => id !== undefined && isRevealed(id));

  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (revealed && id) {
      const snapshot = recallScreen(id);
      if (snapshot) window.scrollTo(0, snapshot.scrollY);
      clearRevealed();
    } else {
      window.scrollTo(0, 0);
    }
    if (!id) return;
    return () => { if (node) rememberScreen(id, node); };
  }, [id, revealed]);

  return {
    nodeRef,
    className: revealed ? className.replace('animate-tab-fade', '').trim() : className,
  };
}
