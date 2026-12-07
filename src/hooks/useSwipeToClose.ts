import { useEffect, useRef, useState } from 'react';
import { MotionSample, releaseVelocity } from '@/lib/momentum';
import { shouldSwipeClose, swipeOffset } from '@/lib/swipe';

// Left-edge swipe right, mirroring the OS back gesture — shared by every screen that has a
// back arrow in its top-left corner (through <SwipeBackScreen>). Ignored unless it starts
// within the edge zone (a swipe starting mid-screen is more likely scrolling a horizontal
// row) and is mostly horizontal (not a vertical page scroll). The panel follows the finger
// live (dragX, no transition) while dragging, then either snaps back or finishes sliding
// out (transition re-enabled) so the close reads as one continuous gesture instead of the
// panel just vanishing. A short, fast flick closes too (see shouldSwipeClose).
//
// `canClose` lets a caller veto the close at the last moment (e.g. Réglages: unsaved
// changes) — return false to snap back instead, and use `onBlocked` to surface its own
// confirmation UI at that point.
interface UseSwipeToCloseOptions {
  onClose: () => void;
  closeDelayMs?: number;
  canClose?: () => boolean;
  onBlocked?: () => void;
}

const EDGE_ZONE_PX = 32;
// Contrôles qui se manipulent déjà au doigt : un geste qui y démarre leur appartient.
const OWN_GESTURE_SELECTOR = 'input[type="range"], [aria-label="Réorganiser"]';

export function useSwipeToClose({ onClose, closeDelayMs = 220, canClose, onBlocked }: UseSwipeToCloseOptions) {
  // State rather than a plain ref: the listeners below must attach whenever the panel
  // appears, including when it shows up after the component that calls this hook.
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  // La page qui reste montée après la fermeture (page du compte) reprend sa place d'un coup, sans re-glisser.
  const [instant, setInstant] = useState(false);
  // Vrai du début du glissement jusqu'à ce que la page soit revenue en place (ou partie) :
  // c'est le moment où ce qu'il y a dessous se voit.
  const [revealing, setRevealing] = useState(false);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(settleTimerRef.current), []);

  // Read through a ref: these are fresh inline functions on every parent render, and
  // depending on them directly would re-attach listeners (or restart the close timer) on
  // any parent re-render.
  const optionsRef = useRef({ onClose, canClose, onBlocked });
  optionsRef.current = { onClose, canClose, onBlocked };

  // Native listeners rather than React's onTouchMove: React attaches touch listeners as
  // passive by default, so e.preventDefault() inside a JSX onTouchMove handler is silently
  // ignored (and warns in the console) — it would never actually stop the page from also
  // scrolling vertically underneath the horizontal drag.
  useEffect(() => {
    if (!panel) return;
    let start: MotionSample | null = null;
    let samples: MotionSample[] = [];
    let dragging = false;

    const toSample = (touch: Touch, t: number): MotionSample => ({ x: touch.clientX, y: touch.clientY, t });
    const cancel = () => {
      if (dragging) {
        settleTimerRef.current = setTimeout(() => setRevealing(false), closeDelayMs);
      }
      start = null;
      samples = [];
      dragging = false;
      setDragActive(false);
      setDragX(0);
    };

    const onStart = (e: TouchEvent) => {
      if (closingRef.current) return;
      cancel();
      setInstant(false);
      if (e.touches.length !== 1) return;
      // Une fenêtre de confirmation ouverte dans la page bloque le geste.
      if (panel.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if ((e.target as Element).closest?.(OWN_GESTURE_SELECTOR)) return;
      const first = toSample(e.touches[0], e.timeStamp);
      if (first.x > EDGE_ZONE_PX) return;
      start = first;
      samples = [first];
    };

    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const current = toSample(e.touches[0], e.timeStamp);
      samples.push(current);
      const dx = current.x - start.x;
      const dy = current.y - start.y;
      if (!dragging) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 2) {
          dragging = true;
          setDragActive(true);
          clearTimeout(settleTimerRef.current);
          setRevealing(true);
        } else {
          return;
        }
      }
      e.preventDefault();
      setDragX(swipeOffset(dx));
    };

    const onEnd = (e: TouchEvent) => {
      if (!start || !dragging) { if (!closingRef.current) cancel(); return; }
      const release = toSample(e.changedTouches[0], e.timeStamp);
      const dx = release.x - start.x;
      const { vx } = releaseVelocity([...samples, release]);
      cancel();
      if (!shouldSwipeClose(dx, vx)) return;
      const { canClose, onBlocked } = optionsRef.current;
      if (canClose && !canClose()) {
        onBlocked?.();
        return;
      }
      clearTimeout(settleTimerRef.current);
      closingRef.current = true;
      setClosing(true);
      setDragX(window.innerWidth);
    };

    const onCancel = () => { if (!closingRef.current) cancel(); };

    panel.addEventListener('touchstart', onStart, { passive: true });
    panel.addEventListener('touchmove', onMove, { passive: false });
    panel.addEventListener('touchend', onEnd);
    panel.addEventListener('touchcancel', onCancel);
    return () => {
      panel.removeEventListener('touchstart', onStart);
      panel.removeEventListener('touchmove', onMove);
      panel.removeEventListener('touchend', onEnd);
      panel.removeEventListener('touchcancel', onCancel);
    };
  }, [panel, closeDelayMs]);

  // Let the slide-out finish before unmounting (onClose), so it reads as a close
  // transition instead of a disappearance.
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => {
      optionsRef.current.onClose();
      closingRef.current = false;
      setClosing(false);
      setInstant(true);
      setDragX(0);
      setRevealing(false);
    }, closeDelayMs);
    return () => clearTimeout(timer);
  }, [closing, closeDelayMs]);

  return {
    panelRef: setPanel,
    dragX,
    dragging: dragActive,
    revealing,
    panelStyle: {
      transform: dragX ? `translateX(${dragX}px)` : undefined,
      transition: dragActive || instant ? 'none' : 'transform 0.22s ease-out',
      touchAction: 'pan-y' as const,
    },
  };
}
