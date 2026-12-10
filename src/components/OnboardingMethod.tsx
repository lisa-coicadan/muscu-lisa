import { useState } from 'react';
import { ArrowDown, ChevronDown, Minus, Plus, Trash2 } from 'lucide-react';
import { METHOD_LABELS } from './OnboardingExercise';
import { methodFor, type DraftExercise, type MethodSettings } from '@/lib/onboardingProgram';
import { CLUSTER_PRESETS, getClusterConfig, getMiniSeriesWeight } from '@/lib/cluster';
import { getWeekLabel, getWeekSets } from '@/lib/531';
import { getDefaultEmomPercentage, getEmomConfig, getEmomWeight } from '@/lib/emom';
import { estimateOneRepMax, estimateTrainingMax } from '@/lib/trainingMax';
import { parseDecimalInput, sanitizeDecimalInput } from '@/lib/decimalInput';

const input = 'h-11 min-w-0 rounded-xl bg-background/60 px-2 text-center text-base font-semibold text-foreground outline-none';
const chip = (on: boolean) => `touch-target rounded-xl px-3 text-sm active:scale-95 ${on ? 'bg-[#ff1fa9]/15 text-[#ff1fa9] font-semibold' : 'bg-background/60 text-foreground'}`;

const kg = (v: number) => `${String(v).replace('.', ',')} kg`;

/** Champ à virgule : garde « 92, » pendant la frappe. */
const Decimal = ({ value, onChange, label, className = 'w-24', showZero = false }: { value: number; onChange: (v: number) => void; label: string; className?: string; showZero?: boolean }) => {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      inputMode="decimal"
      aria-label={label}
      value={text ?? (value || showZero ? String(value).replace('.', ',') : '')}
      onChange={e => { const t = sanitizeDecimalInput(e.target.value); setText(t); onChange(parseDecimalInput(t) || 0); }}
      onBlur={() => setText(null)}
      className={`${input} ${className}`}
    />
  );
};

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex min-h-11 items-center justify-between gap-3">
    <span className="text-sm text-muted-foreground">{label}</span>
    <div className="flex items-center gap-1">{children}</div>
  </div>
);

const Stepper = ({ label, value, min = 1, onChange }: { label: string; value: number; min?: number; onChange: (v: number) => void }) => (
  <Row label={label}>
    <button type="button" aria-label={`${label} : moins`} onClick={() => onChange(Math.max(min, value - 1))} className="touch-target flex items-center justify-center rounded-xl bg-background/60 active:scale-95"><Minus size={16} /></button>
    <span className="w-8 text-center font-semibold text-foreground">{value}</span>
    <button type="button" aria-label={`${label} : plus`} onClick={() => onChange(value + 1)} className="touch-target flex items-center justify-center rounded-xl bg-background/60 active:scale-95"><Plus size={16} /></button>
  </Row>
);

/** Training Max d'un exercice à méthode, calculable, puis ses réglages fins un niveau plus bas. */
const sets531 = (tm: number, week: number) => getWeekSets(tm, week);

/** Ce que donnera la première séance avec ce Training Max : une ligne par série, déjà aux bonnes charges. */
const NextSession = ({ method }: { method: ReturnType<typeof methodFor> }) => {
  if (!method || !method.trainingMax) return null;
  const tm = method.trainingMax;
  let sub = '';
  let lines: { left: string; right: string; steps?: { reps: number; weight: string }[] }[] = [];
  if (method.type === '531') {
    sub = getWeekLabel(method.currentWeek);
    lines = sets531(tm, method.currentWeek).map(x => ({ left: x.reps.endsWith('+') ? `${x.reps.slice(0, -1)} AMRAP` : `${x.reps} reps`, right: `à ${kg(x.weight)}` }));
  } else if (method.type === 'cluster') {
    const c = getClusterConfig(method);
    const weights = c.miniSeries.map(m => getMiniSeriesWeight(tm, m.percentage));
    const uniform = weights.every(w => w === weights[0]);
    // Charges toutes pareilles : reps à gauche, charge à droite. Sinon « 1 à 55 kg - 2 à 62,5 kg - 3 à 50 kg ».
    lines = Array.from({ length: c.numSeries }, () => uniform
      ? { left: c.miniSeries.map(m => m.reps).join(' - '), right: `à ${kg(weights[0])}` }
      : { left: '', right: '', steps: c.miniSeries.map((m, i) => ({ reps: m.reps, weight: kg(weights[i]) })) });
  } else {
    const c = getEmomConfig(method);
    lines = [{ left: `${c.durationMinutes} min × ${c.repsPerMinute} reps`, right: `à ${kg(getEmomWeight(tm, c.percentage))}` }];
  }
  return (
    <div className="mt-3 border-t border-border pt-3" role="group" aria-label="Prochaine séance">
      <p className="mb-2 text-sm font-semibold text-foreground">Prochaine séance{sub && <span className="ml-2 text-xs font-normal text-muted-foreground">{sub}</span>}</p>
      <ul className="divide-y divide-foreground/10 rounded-xl bg-foreground/10 px-3">
        {lines.map((l, i) => (
          l.steps ? (
            <li key={i} className="flex flex-wrap items-baseline gap-x-2 py-2.5 text-lg font-bold">
              {l.steps.map((st, k) => (
                <span key={k} className="whitespace-nowrap">
                  {k > 0 && <span className="mr-2 text-foreground">-</span>}
                  <span className="text-xl text-foreground">{st.reps}</span> <span className="text-[#ff1fa9]">à {st.weight}</span>
                </span>
              ))}
            </li>
          ) : (
            <li key={i} className="flex items-baseline justify-between gap-3 py-2.5">
              <span className="text-xl font-bold text-foreground">{l.left}</span>
              <span className="text-lg font-bold text-[#ff1fa9]">{l.right}</span>
            </li>
          )
        ))}
      </ul>
    </div>
  );
};

const MethodCard = ({ exercise, simple, onChange, defaultFine = false, tmFilled = false }: { exercise: DraftExercise; simple: boolean; onChange: (patch: MethodSettings) => void; defaultFine?: boolean; /** Training Max rempli (même à 0) : le « 0 » s'affiche alors dans le champ. */ tmFilled?: boolean }) => {
  const [computing, setComputing] = useState(false);
  const [fine, setFine] = useState(defaultFine);
  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(0);
  const method = methodFor(exercise);
  const oneRM = estimateOneRepMax(weight, reps);

  // La saisie de la série passée remplit le Training Max au fur et à mesure.
  const compute = (w: number, r: number) => {
    setWeight(w);
    setReps(r);
    const rm = estimateOneRepMax(w, r);
    if (rm > 0) onChange({ trainingMax: estimateTrainingMax(rm) });
  };

  // En mode Simple, ni méthode ni Training Max.
  if (simple) return null;

  return (
    <section className="glass-card p-4" aria-label={exercise.name}>
      <p className="text-2xl font-extrabold leading-tight text-[#ff1fa9]">{METHOD_LABELS[exercise.method]}</p>
      <h3 className="mb-2 font-semibold text-foreground">{exercise.name}</h3>
      <Row label="Training Max">
        <Decimal value={method.trainingMax} showZero={tmFilled} onChange={v => onChange({ trainingMax: v })} label={`Training Max : ${exercise.name}`} />
        <span className="w-6 text-sm text-muted-foreground">kg</span>
      </Row>
      <button type="button" aria-expanded={computing} onClick={() => setComputing(c => !c)} className="touch-target text-sm text-accent-blue">Le calculer</button>
      {computing && (
        <div className="mb-2 rounded-xl bg-secondary/40 p-3">
          <p className="mb-2 text-sm text-foreground">Ta meilleure série au {exercise.name} ?</p>
          <div className="flex items-center gap-2">
            <Decimal value={weight} onChange={v => compute(v, reps)} label={`Charge de ta meilleure série : ${exercise.name}`} className="w-20" />
            <span className="text-sm text-muted-foreground">kg ×</span>
            <input inputMode="numeric" aria-label={`Répétitions de ta meilleure série : ${exercise.name}`} value={reps || ''} onChange={e => compute(weight, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0)} className={`${input} w-16`} />
            <span className="text-sm text-muted-foreground">rép.</span>
          </div>
          {oneRM > 0 && (
            <div className="mt-3" role="status">
              <p className="text-sm text-foreground">1RM{reps === 1 ? '' : ' estimé'} : {kg(oneRM)}</p>
              <p className="flex items-center gap-1 py-1 text-xs text-muted-foreground"><ArrowDown size={14} /> −10 %</p>
              <p className="text-base font-bold text-[#ff1fa9]">TM estimé : {kg(estimateTrainingMax(oneRM))}</p>
            </div>
          )}
        </div>
      )}
      {method.type === '531' && (
        <div className="space-y-2 border-t border-border pt-2">
          <Row label="Ajout par cycle">
            <Decimal value={method.increment} onChange={v => onChange({ increment: v })} label="Ajout par cycle (kg)" />
            <span className="w-6 text-sm text-muted-foreground">kg</span>
          </Row>
          <Stepper label="Cycle actuel" value={method.currentCycle} onChange={v => onChange({ currentCycle: v })} />
          <Row label="Semaine">
            {([1, 2, 3, 4] as const).map(w => (
              <button key={w} type="button" aria-label={w === 4 ? 'Semaine 4, deload' : `Semaine ${w}`} aria-pressed={method.currentWeek === w} onClick={() => onChange({ currentWeek: w })} className={chip(method.currentWeek === w)}>
                {w === 4 ? 'D' : `S${w}`}
              </button>
            ))}
          </Row>
        </div>
      )}
      {method.type === 'cluster' && (() => {
        const config = getClusterConfig(method);
        const rows = (miniSeries: typeof config.miniSeries) => onChange({ miniSeries });
        const same = (a: typeof config.miniSeries, b: typeof config.miniSeries) => a.length === b.length && a.every((m, i) => m.reps === b[i].reps && m.percentage === b[i].percentage);
        return (
          <div className="space-y-1">
            <div className="grid gap-1 pt-1" role="radiogroup" aria-label="Format de référence">
              {CLUSTER_PRESETS.map(p => {
                const on = same(p.miniSeries, config.miniSeries);
                return (
                  <button key={p.key} type="button" role="radio" aria-checked={on} onClick={() => rows(p.miniSeries)} className={`${chip(on)} flex items-center justify-between text-left`}>
                    <span>{p.label.replace(/ \(.*\)$/, '')}</span>
                    <span className="font-mono text-xs opacity-80">{p.miniSeries.map(m => m.reps).join('-')}</span>
                  </button>
                );
              })}
            </div>
            <Row label="Repos entre mini-séries"><Decimal value={config.restMiniSeries} onChange={v => onChange({ restMiniSeries: Math.round(v) })} label="Repos entre mini-séries (secondes)" className="w-20" /><span className="w-8 text-sm text-muted-foreground">sec</span></Row>
            <Row label="Repos entre séries"><Decimal value={config.restSeries} onChange={v => onChange({ restSeries: Math.round(v) })} label="Repos entre séries (secondes)" className="w-20" /><span className="w-8 text-sm text-muted-foreground">sec</span></Row>
            <button type="button" aria-expanded={fine} onClick={() => setFine(f => !f)} className="flex touch-target w-full items-center justify-between border-t border-border text-sm text-foreground">
              Réglages avancés <ChevronDown size={16} className={`text-muted-foreground transition-transform ${fine ? 'rotate-180' : ''}`} />
            </button>
            {fine && (
              <div className="space-y-2">
                <Stepper label="Nombre de séries" value={config.numSeries} onChange={v => onChange({ numSeries: v })} />
                {config.miniSeries.map((m, i) => (
                  <div key={i} className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Decimal value={m.reps} onChange={v => rows(config.miniSeries.map((x, k) => (k === i ? { ...x, reps: Math.round(v) } : x)))} label={`Répétitions, mini-série ${i + 1}`} className="w-14" />
                    rép. à
                    <Decimal value={Math.round(m.percentage * 1000) / 10} onChange={v => rows(config.miniSeries.map((x, k) => (k === i ? { ...x, percentage: v / 100 } : x)))} label={`Pourcentage, mini-série ${i + 1}`} className="w-16" />
                    %
                    {config.miniSeries.length > 1 && (
                      <button type="button" aria-label={`Supprimer la mini-série ${i + 1}`} onClick={() => rows(config.miniSeries.filter((_, k) => k !== i))} className="touch-target ml-auto flex items-center justify-center"><Trash2 size={16} /></button>
                    )}
                  </div>
                ))}
                <button type="button" onClick={() => rows([...config.miniSeries, { reps: 2, percentage: 0.85 }])} className="touch-target text-sm text-accent-blue">Ajouter une mini-série</button>
              </div>
            )}
          </div>
        );
      })()}
      {method.type === 'emom' && (() => {
        const config = getEmomConfig(method);
        // Comme dans Réglages : changer la durée ou les répétitions repropose le pourcentage.
        const set = (durationMinutes: number, repsPerMinute: number) =>
          onChange({ durationMinutes, repsPerMinute, percentage: getDefaultEmomPercentage(durationMinutes, repsPerMinute) });
        return (
          <div className="space-y-2 border-t border-border pt-2">
            <Stepper label="Durée (min)" value={config.durationMinutes} onChange={v => set(v, config.repsPerMinute)} />
            <Stepper label="Répétitions par minute" value={config.repsPerMinute} onChange={v => set(config.durationMinutes, v)} />
            <Row label="% du Training Max"><Decimal value={Math.round(config.percentage * 1000) / 10} onChange={v => onChange({ percentage: v / 100 })} label="% du Training Max" className="w-20" /></Row>
          </div>
        );
      })()}
      <NextSession method={method} />
    </section>
  );
};

export default MethodCard;
