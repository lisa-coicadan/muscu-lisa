import { useState } from 'react';
import PseudoHint from '@/components/PseudoHint';
import { pseudoProblem, typedPseudo } from '@/lib/pseudo';

/** Réglages > Mon pseudo : le changer. L'ancien reste tant que la base n'a pas accepté le nouveau. */
const MyPseudo = ({ now, check, onSave }: { now: string; check?: (p: string) => Promise<boolean | null>; onSave: (p: string) => Promise<void> }) => {
  const [text, setText] = useState(now);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const p = text.trim();
  const ready = !busy && p !== now && !pseudoProblem(p);
  const save = async () => {
    if (!ready) return;
    setBusy(true);
    setError('');
    try { await onSave(p); } catch (e) { setError((e as Error)?.message || 'Ton pseudo n’a pas été changé. Réessaie.'); }
    setBusy(false);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <input aria-label="Mon pseudo" value={text} onChange={(e) => { setText(typedPseudo(e.target.value)); setError(''); }}
        autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" enterKeyHint="done"
        className="min-h-[52px] w-full rounded-2xl border border-[#2a2a33] bg-card px-4 text-[17px] text-foreground" />
      <PseudoHint pseudo={text} kept={now} check={check} error={error} />
      {error && <p role="alert" className="mt-1 px-1 text-sm text-destructive">{error}</p>}
      <p className="mt-3 px-1 text-sm text-muted-foreground">Tes amis voient ton pseudo, et te retrouvent avec.</p>
      <button type="submit" disabled={!ready} className="btn-neon mt-5 min-h-[52px] w-full rounded-2xl text-base font-bold disabled:opacity-40">{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
    </form>
  );
};

export default MyPseudo;
