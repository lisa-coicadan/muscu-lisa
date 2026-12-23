import { useEffect, useState } from 'react';
import { StickyNote, X } from 'lucide-react';

interface NoteDialogProps {
  name: string;
  initial: string;
  onSave: (note: string | undefined) => void;
  onClose: () => void;
}

/** Barre « ✓ » que l'iPhone pose par-dessus la page, juste au-dessus du clavier. */
const KEYBOARD_BAR = 60;

// Note d'un exercice. Le bouton qui l'enregistre est au-dessus du texte : avec le clavier ouvert, la
// fenêtre se pose juste au-dessus de lui et rien d'utile ne passe dessous.
const NoteDialog = ({ name, initial, onSave, onClose }: NoteDialogProps) => {
  const [draft, setDraft] = useState(initial);
  const [visible, setVisible] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    // Plus de 120 px cachés : c'est un clavier, pas une barre du navigateur.
    const place = () => setVisible(window.innerHeight - vv.height > 120 ? { top: vv.offsetTop, height: vv.height } : null);
    place();
    vv.addEventListener('resize', place);
    vv.addEventListener('scroll', place);
    return () => { vv.removeEventListener('resize', place); vv.removeEventListener('scroll', place); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 bg-black/60 animate-fade-in" onClick={onClose}>
      <div
        data-keyboard={visible ? 'open' : undefined}
        className={`absolute inset-x-0 flex justify-center overflow-y-auto px-4 ${visible ? 'items-end' : 'inset-y-0 items-center'}`}
        style={visible ? { top: visible.top, height: visible.height, paddingBottom: KEYBOARD_BAR } : undefined}
      >
        <div role="dialog" aria-modal="true" aria-labelledby="reminder-note-title" className="glass-card w-full max-w-sm p-4" onClick={e => e.stopPropagation()}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <button type="button" onClick={onClose} aria-label="Fermer sans enregistrer" className="touch-target -ml-2 grid shrink-0 place-items-center rounded-full text-muted-foreground active:text-foreground"><X size={22} aria-hidden /></button>
            <button type="button" onClick={() => { onSave(draft.trim() || undefined); onClose(); }} className="btn-neon min-h-11 rounded-xl px-4 text-sm font-medium">{initial && !draft.trim() ? 'Effacer la note' : 'Me le rappeler la prochaine fois'}</button>
          </div>
          <h3 id="reminder-note-title" className="flex items-center gap-1.5 text-sm font-bold text-foreground">
            <StickyNote size={14} className="shrink-0 text-accent-blue" aria-hidden /> <span className="min-w-0 truncate">Note · {name}</span>
          </h3>
          <p className="mb-2 mt-1 text-[11px] text-muted-foreground">S'affichera au-dessus de cet exercice à ta prochaine séance de ce type.</p>
          <textarea
            autoFocus
            aria-labelledby="reminder-note-title"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            placeholder="Ex. augmenter la charge de 2,5 kg la prochaine fois"
            rows={3}
            className="w-full resize-none rounded-xl bg-secondary px-3 py-2.5 text-base text-foreground outline-none"
          />
        </div>
      </div>
    </div>
  );
};

export default NoteDialog;
