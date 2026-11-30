import { ReactNode } from 'react';
import { useRememberedScreen } from '@/hooks/useRememberedScreen';
import { ScreenId } from '@/lib/screenMemory';

// Page de départ (sans flèche retour) qu'une autre page recouvre : voir lib/screenMemory.
const RememberedScreen = ({ id, className, children }: { id: ScreenId; className?: string; children: ReactNode }) => {
  const memory = useRememberedScreen(id, className);
  return (
    <div ref={memory.nodeRef} className={memory.className}>
      {children}
    </div>
  );
};

export default RememberedScreen;
