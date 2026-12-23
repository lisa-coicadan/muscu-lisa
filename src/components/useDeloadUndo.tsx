import { useEffect, useState } from 'react';
import { AppData, DeloadState } from '@/lib/types';
import UndoToast from './UndoToast';

const UNDO_MS = 6000;

/** Applique un choix et propose de l'annuler pendant quelques secondes. */
export function useDeloadUndo(data: AppData, onUpdateData: (partial: Partial<AppData>) => void) {
  const [undo, setUndo] = useState<{ message: string; previous: DeloadState | undefined } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo]);
  const apply = (deload: DeloadState, message: string) => {
    setUndo({ message, previous: data.deload });
    onUpdateData({ deload });
  };
  const toast = (
    <UndoToast open={!!undo} message={undo?.message ?? ''} onUndo={() => {
      if (!undo) return;
      onUpdateData({ deload: undo.previous });
      setUndo(null);
    }} />
  );
  return { apply, toast };
}
