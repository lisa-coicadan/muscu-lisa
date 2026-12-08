// Champs communs au premier démarrage et aux Réglages : même rendu aux deux endroits.
import { Check } from 'lucide-react';
import type { ExperienceMode } from '@/lib/experienceMode';

const MODE_OPTIONS: { value: ExperienceMode; title: string; items: string[] }[] = [
  { value: 'simple', title: 'Simple', items: ['Noter mes séries', 'Suivre mon historique', 'Voir mes stats'] },
  {
    value: 'complete',
    title: 'Complet',
    items: ['Méthodes d’intensification (5/3/1, Cluster, EMOM)', 'Training Max et tests de 1RM', 'Suivi du RPE', 'Proposition de décharge (deload)', 'Records de force'],
  },
];

export const ModeCards = ({ value, onChange, advised }: { value: ExperienceMode; onChange: (m: ExperienceMode) => void; advised?: boolean }) => (
        <div className="space-y-3 mb-3" role="radiogroup" aria-label="Mode d'utilisation">
          {MODE_OPTIONS.map(o => {
            const selected = value === o.value;
            return (
              <button
                key={o.value}
                role="radio"
                aria-checked={selected}
                aria-label={o.title}
                onClick={() => onChange(o.value)}
                className={`w-full glass-card p-4 text-left transition-all active:scale-[0.99] ${selected ? 'border-primary/60 ring-1 ring-primary/40' : ''}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <p className="text-foreground font-semibold flex items-center gap-2">
                    {o.title}
                    {o.value === 'complete' && advised && <span className="onb-chip">Conseillé</span>}
                  </p>
                  {selected && <Check size={18} className="text-primary" />}
                </div>
                <ul className="space-y-1.5">
                  {o.items.map(t => (
                    <li key={t} className="flex gap-2 text-sm text-foreground/90"><Check size={14} className="text-success mt-0.5 shrink-0" />{t}</li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
);

export const GoalSlider = ({ label, name, min, value, unit, tone, accent, onChange }: { tone: string; accent: string; label: string; name: string; min: number; value: number; unit: string; onChange: (v: number) => void }) => (
  <div className="mb-2 last:mb-0">
    <div className="flex items-center justify-between text-sm">
      <span className="text-foreground">{label}</span>
      <span className={`font-bold ${tone}`}>{value} {unit}{value > 1 ? 's' : ''}</span>
    </div>
    <input type="range" aria-label={name} min={min} max={7} value={value} onChange={e => onChange(parseInt(e.target.value, 10))} className={`w-full h-11 ${accent}`} />
  </div>
);
