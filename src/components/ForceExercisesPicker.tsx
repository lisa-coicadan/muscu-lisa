import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import './onboarding.css';

// Choix des « Exercices en Force », partagé par Réglages et par la pop-up de l'onglet Force
// des Statistiques (quand rien n'est encore choisi) : les deux écrans restent identiques.
// La présence dans `value` EST l'état coché ; « Autre » ajoute un mouvement à la main, qui
// devient sa propre case, sans limite.
const ForceExercisesPicker = ({ value, onChange, onDone, doneDisabled = false }: {
  value: string[];
  onChange: (next: string[]) => void;
  /** Absent (Réglages) : chaque case s'enregistre toute seule, pas de bouton « Terminé ». */
  onDone?: () => void;
  doneDisabled?: boolean;
}) => {
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherName, setOtherName] = useState('');
  const toggle = (m: string) => onChange(value.includes(m) ? value.filter(x => x !== m) : [...value, m]);
  const submitOther = () => {
    const trimmed = otherName.trim();
    if (!trimmed) return;
    if (!value.includes(trimmed)) onChange([...value, trimmed]);
    setOtherOpen(false);
  };

  return (
    <>
      <h2 className="text-2xl font-bold text-foreground text-center mb-5">Les records à suivre</h2>
      <p className="text-sm text-foreground mb-2 px-1">Pour chaque exercice coché :</p>
      <ul className="space-y-1.5 mb-4 px-1">
        {['Suivi détaillé du RPE', 'Accompagnement au test 1RM', 'Statistiques à part'].map(t => (
          <li key={t} className="flex gap-2 text-sm text-foreground/90"><Check size={14} className="text-success mt-0.5 shrink-0" />{t}</li>
        ))}
      </ul>
      <div className="onb space-y-2 mb-3" style={{ background: 'none' }} role="group" aria-label="Exercices en Force">
        {[...FORCE_ELIGIBLE_MOVEMENTS, ...value.filter(m => !FORCE_ELIGIBLE_MOVEMENTS.some(f => f === m))].map(m => {
          const on = value.includes(m);
          return (
            <button key={m} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(m)}
              className="w-full glass-card px-4 py-3 touch-target flex items-center justify-between text-left text-foreground">
              {m}
              <span className={`onb-box ${on ? 'on' : ''}`}>{on && <Check size={16} />}</span>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => { setOtherName(''); setOtherOpen(true); }}
        className="flex items-center gap-1.5 text-sm font-medium text-accent-blue touch-target px-1 mb-4">
        <Plus size={14} /> Autre
      </button>
      {onDone && (
        <button type="button" onClick={onDone} disabled={doneDisabled}
          className="w-full btn-neon font-semibold py-4 rounded-2xl touch-target text-lg disabled:opacity-40">
          Terminé
        </button>
      )}

      {/* window.prompt() ne s'affiche pas dans une PWA iOS installée : petite fenêtre maison. */}
      {otherOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in" onClick={() => setOtherOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="force-other-title" className="glass-card p-6 max-w-sm w-full" onClick={e => e.stopPropagation()}>
            <h3 id="force-other-title" className="text-lg font-bold text-foreground mb-3">Nom de l’exercice à suivre en Force</h3>
            <input autoFocus value={otherName} onChange={e => setOtherName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') submitOther(); }}
              className="w-full bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none mb-4" placeholder="ex. Presse à cuisses" />
            <div className="flex gap-3">
              <button type="button" onClick={() => setOtherOpen(false)} className="flex-1 bg-secondary text-secondary-foreground font-medium py-2.5 rounded-xl text-sm touch-target">Annuler</button>
              <button type="button" onClick={submitOther} className="flex-1 btn-neon font-medium py-2.5 rounded-xl text-sm touch-target">Valider</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ForceExercisesPicker;
