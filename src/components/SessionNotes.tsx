interface SessionNotesProps {
  idPrefix: string;
  caption: string;
  onCaptionChange: (caption: string) => void;
  notes: string;
  onNotesChange: (notes: string) => void;
}

// Les deux textes de fin de séance, les mêmes en muscu, en séance libre et en cardio :
// la légende part chez les amis, la note reste sur mon compte.
const SessionNotes = ({ idPrefix, caption, onCaptionChange, notes, onNotesChange }: SessionNotesProps) => (
  <>
    <div className="mb-3 rounded-[22px] border border-accent-blue/30 bg-accent-blue/5 p-4">
      <label htmlFor={`${idPrefix}-caption`} className="mb-2 block text-lg font-semibold text-foreground">Légende pour les amis</label>
      <textarea id={`${idPrefix}-caption`} value={caption} rows={3} maxLength={300} onChange={e => onCaptionChange(e.target.value)}
        placeholder="Raconte ta séance à tes potes" className="w-full resize-none rounded-[14px] bg-secondary px-3.5 py-3 text-base text-foreground outline-none" />
    </div>
    <div className="mb-4 rounded-[22px] border border-border p-4">
      <label htmlFor={`${idPrefix}-notes`} className="mb-2 block text-[13px] font-semibold text-muted-foreground">Ma note · pour moi seulement</label>
      <textarea id={`${idPrefix}-notes`} value={notes} rows={1} onChange={e => onNotesChange(e.target.value)}
        className="min-h-[48px] w-full resize-none rounded-[14px] bg-secondary px-3.5 py-3 text-base text-muted-foreground outline-none" />
    </div>
  </>
);

/** Les deux mêmes textes, relus dans le récap d'une séance enregistrée. */
export const SavedNotes = ({ caption, notes }: { caption?: string; notes?: string }) => (
  <>
    {caption && <div className="pj-note mb-2 border border-accent-blue/30"><p className="mb-1 text-xs text-accent-blue">Légende pour les amis</p>{caption}</div>}
    {notes && <div className="pj-note"><p className="mb-1 text-xs text-muted-foreground">Ma note · pour moi seulement</p>{notes}</div>}
  </>
);

export default SessionNotes;
