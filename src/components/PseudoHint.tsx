import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { PSEUDO_RULES, pseudoProblem } from '@/lib/pseudo';

export const PSEUDO_TAKEN = 'Ce pseudo est déjà pris. Choisis-en un autre.';

/** Sous le champ du pseudo, pendant la frappe : ce qui ne va pas suivi des règles, « déjà pris » ou « disponible ». Rien sinon. */
const PseudoHint = ({ pseudo, kept, check, error }: {
  pseudo: string;
  /** Pseudo déjà enregistré sur ce compte : toujours accepté. */
  kept?: string;
  /** `null` : la base n'a pas répondu, on n'affirme rien. */
  check?: (pseudo: string) => Promise<boolean | null>;
  /** Refus affiché sous le champ après un appui sur le bouton : ne pas le dire deux fois. */
  error?: string;
}) => {
  const p = pseudo.trim();
  const problem = p && p !== kept ? pseudoProblem(p) : null;
  const [answer, setAnswer] = useState<{ pseudo: string; free: boolean | null }>();
  const ask = useRef(check);
  ask.current = check;
  useEffect(() => {
    if (!p || p === kept || problem || !ask.current) return;
    let live = true;
    const wait = setTimeout(() => { void ask.current!(p).then((free) => { if (live) setAnswer({ pseudo: p, free }); }); }, 400);
    return () => { live = false; clearTimeout(wait); };
  }, [p, kept, problem]);
  const free = answer?.pseudo === p ? answer.free : null;
  return (
    <div className="mt-1 px-1 text-xs leading-snug">
      <div aria-live="polite">
        {!error && problem && <p className="mb-1 text-warning">{problem}</p>}
        {!error && !problem && free === false && <p className="mb-1 text-warning">{PSEUDO_TAKEN}</p>}
        {!error && !problem && free && <p className="mb-1 text-success"><Check size={14} className="-mt-0.5 mr-1 inline" />Disponible</p>}
      </div>
      {problem && <p className="text-muted-foreground">{PSEUDO_RULES}</p>}
    </div>
  );
};

export default PseudoHint;
