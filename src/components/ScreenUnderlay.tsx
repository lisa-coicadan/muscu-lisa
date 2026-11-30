import { useLayoutEffect, useRef } from 'react';
import { ScreenSnapshot } from '@/lib/screenMemory';

/** Voile posé sur la page du dessous au début du glissement ; il s'efface en avançant. */
export const UNDERLAY_VEIL_MAX = 0.55;

interface ScreenUnderlayProps {
  snapshot: ScreenSnapshot;
  /** Part du chemin parcourue, de 0 à 1. */
  progress: number;
  /** Vrai quand le doigt est levé : le voile accompagne alors la page en douceur. */
  settling: boolean;
}

// La page précédente, figée et inerte, derrière celle qu'on fait glisser.
const ScreenUnderlay = ({ snapshot, progress, settling }: ScreenUnderlayProps) => {
  const hostRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const copy = snapshot.node.cloneNode(true) as HTMLElement;
    copy.style.cssText = `position:absolute;margin:0;top:${snapshot.top}px;left:${snapshot.left}px;width:${snapshot.width}px`;
    const host = hostRef.current;
    host?.appendChild(copy);
    return () => copy.remove();
  }, [snapshot]);

  return (
    <div
      data-screen-underlay
      aria-hidden="true"
      ref={node => node?.setAttribute('inert', '')}
      className="fixed inset-0 z-30 overflow-hidden bg-background pointer-events-none"
    >
      <div ref={hostRef} />
      <div
        data-underlay-veil
        className="absolute inset-0 bg-black"
        style={{
          opacity: UNDERLAY_VEIL_MAX * (1 - Math.min(1, Math.max(0, progress))),
          transition: settling ? 'opacity 0.22s ease-out' : 'none',
        }}
      />
    </div>
  );
};

export default ScreenUnderlay;
