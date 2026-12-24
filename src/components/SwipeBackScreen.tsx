import { CSSProperties, ReactNode, useCallback, useEffect, useRef } from 'react';
import { useSwipeToClose } from '@/hooks/useSwipeToClose';
import { useRememberedScreen } from '@/hooks/useRememberedScreen';
import { ScreenId, markRevealed, recallScreen } from '@/lib/screenMemory';
import { registerPage } from '@/lib/tabReturn';
import ScreenUnderlay from './ScreenUnderlay';

interface SwipeBackScreenProps {
  /** Ce que fait la flèche retour de la page. */
  onClose: () => void;
  /** Retourne false pour empêcher la fermeture ; `onBlocked` prend alors le relais. */
  canClose?: () => boolean;
  onBlocked?: () => void;
  /** Nom de cette page, si une autre peut la recouvrir. */
  id?: ScreenId;
  /** Page sur laquelle on revient : montrée dessous pendant le glissement. */
  under?: ScreenId;
  className?: string;
  /** Page déjà en plein écran fixe : elle ne doit pas être repositionnée pendant le glissement. */
  fixed?: boolean;
  /** Onglet déjà affiché retouché : 'stay' = page de base (la séance en cours), fonction = à faire au lieu de fermer. */
  tabReturn?: 'stay' | (() => void);
  children: ReactNode;
}

// La page qui glisse doit cacher entièrement celle du dessous là où elle se trouve.
const LIFTED: CSSProperties = {
  position: 'relative',
  zIndex: 31,
  minHeight: '100vh',
  boxShadow: '-12px 0 24px -12px rgb(0 0 0 / 0.7)',
};

// Page à flèche retour qu'on peut aussi fermer en glissant depuis le bord gauche. Un
// composant plutôt que le hook seul : l'état du glissement disparaît avec la page, il ne
// peut pas laisser la suivante décalée hors de l'écran. Quand deux pages se succèdent au
// même endroit de l'arbre, leur donner des `key` différentes.
const SwipeBackScreen = ({ onClose, canClose, onBlocked, id, under, className, fixed = false, tabReturn, children }: SwipeBackScreenProps) => {
  const { panelRef, panelStyle, dragX, dragging, revealing } = useSwipeToClose({
    onClose: () => {
      if (under && recallScreen(under)) markRevealed(under);
      onClose();
    },
    canClose,
    onBlocked,
  });
  const memory = useRememberedScreen(id, className);
  const { nodeRef } = memory;
  const setRefs = useCallback((node: HTMLDivElement | null) => {
    nodeRef.current = node;
    panelRef(node);
  }, [nodeRef, panelRef]);

  // Même règle que le glissement : une page qui ne peut pas se fermer affiche sa confirmation.
  const closeFromTab = useRef<() => boolean>(() => false);
  closeFromTab.current = () => {
    if (tabReturn === 'stay') return false;
    if (tabReturn) { tabReturn(); return false; }
    if (canClose && !canClose()) { onBlocked?.(); return false; }
    onClose();
    return true;
  };
  useEffect(() => registerPage({ element: () => nodeRef.current, close: () => closeFromTab.current() }), [nodeRef]);

  const snapshot = revealing && under ? recallScreen(under) : undefined;

  return (
    <>
      {snapshot && dragX >= 0 && (
        <ScreenUnderlay snapshot={snapshot} progress={dragX / window.innerWidth} settling={!dragging} />
      )}
      <div
        ref={setRefs}
        // `bg-background` seulement pendant le glissement ; une page qui a déjà son fond
        // (Réglages) le garde tel quel.
        className={snapshot ? `${memory.className} bg-background` : memory.className}
        style={snapshot ? { ...panelStyle, ...(fixed ? { boxShadow: LIFTED.boxShadow } : LIFTED) } : panelStyle}
      >
        {children}
      </div>
    </>
  );
};

export default SwipeBackScreen;
