import { useEffect, useState } from 'react';
import { Check, Infinity as InfinityIcon, MoreHorizontal, Trash2 } from 'lucide-react';
import EquipmentSelect from './EquipmentSelect';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { ExerciseEquipment } from '@/lib/types';

export const METHOD_LABELS = { '531': '5/3/1', cluster: 'Cluster', emom: 'EMOM' } as const;
export type MethodKind = keyof typeof METHOD_LABELS;
export type CardFlag = 'unilateral' | 'timed' | 'dropset';

/** Ce que la carte montre d'un exercice, quel que soit l'écran qui la contient. */
export interface CardValue {
  name: string;
  sets: number;
  reps: number;
  maxReps?: boolean;
  timed?: boolean;
  dropset?: boolean;
  unilateral?: boolean;
  method?: MethodKind;
  inSuperset?: boolean;
  /** Matériel affiché (celui choisi, ou à défaut celui qu'on devine). */
  equipment?: ExerciseEquipment;
}

interface Props {
  /** « onboarding » : vérifier ce qui a été lu. « settings » : tout modifier. */
  context: 'onboarding' | 'settings';
  value: CardValue;
  /** Exercices avec lesquels on peut faire un superset. */
  partners: { id: string; name: string }[];
  /** Matériel demandé (premier démarrage : seulement en cas de doute). */
  askEquipment?: boolean;
  /** Le matériel demandé a reçu une réponse (même « je ne sais pas »). */
  equipmentAnswered?: boolean;
  /** Méthodes proposées dans le menu (cachées en mode Simple). */
  showMethods?: boolean;
  onName: (name: string) => void;
  onSets: (n: number) => void;
  onReps: (n: number) => void;
  onMaxReps: (on: boolean) => void;
  onEquipment: (v: ExerciseEquipment | undefined) => void;
  onFlag: (flag: CardFlag, on: boolean) => void;
  onMethod: (method: MethodKind | undefined) => void;
  onPair: (partnerId: string) => void;
  onUnpair: () => void;
  onRemove: () => void;
  /** Réglages seulement : remplacer par un autre exercice (nouvel historique). */
  onReplace?: (name: string) => void;
  /** Réglages : toucher la méthode en rose ouvre ses réglages sous la carte. */
  onMethodTap?: () => void;
  methodOpen?: boolean;
  /** Réglages sous la ligne (Training Max, cycle…). */
  below?: React.ReactNode;
  /** Lignes ajoutées sous le nom (choix « A ou B » du premier démarrage). */
  children?: React.ReactNode;
}

const chip = (on: boolean) => `touch-target rounded-full border px-3 text-sm ${on ? 'border-accent-blue bg-accent-blue/15 text-accent-blue' : 'border-border text-foreground'}`;
const box = (missing: boolean) => `onb-num text-foreground outline-none ${missing ? 'missing' : ''}`;
const number = (v: string) => Math.max(0, Math.min(999, parseInt(v.replace(/\D/g, ''), 10) || 0));

/** Un exercice = un bloc : son nom, ses séries et répétitions, son matériel. « ⋯ » pour le reste. */
const ExerciseCard = ({
  context, value: e, partners, askEquipment = false, equipmentAnswered, showMethods = true,
  onName, onSets, onReps, onMaxReps, onEquipment, onFlag, onMethod, onPair, onUnpair, onRemove, onReplace, onMethodTap, methodOpen, below, children,
}: Props) => {
  const [open, setOpen] = useState(false);
  const [replacing, setReplacing] = useState<string | null>(null);
  const settings = context === 'settings';
  const label = e.name || 'exercice';

  // Premier démarrage : le matériel demandé s'efface en douceur une fois choisi.
  const answered = equipmentAnswered ?? e.equipment !== undefined;
  const [gone, setGone] = useState(answered);
  useEffect(() => {
    if (!answered) { setGone(false); return; }
    const t = setTimeout(() => setGone(true), 600);
    return () => clearTimeout(t);
  }, [answered]);
  const asking = !settings && askEquipment && !gone;

  const tags = [e.dropset && 'Drop set', e.unilateral && 'Unilatéral'].filter(Boolean).join(' · ');
  const close = () => { setOpen(false); setReplacing(null); };

  return (
    <div className="rounded-2xl bg-secondary/40 px-3 py-1">
      <div className="flex items-start gap-1">
        {/* Le nom s'écrit directement ; la copie invisible donne sa hauteur au champ (noms sur deux lignes). */}
        <div className="grid min-w-0 flex-1 self-center text-base font-medium">
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 whitespace-pre-wrap break-words py-1">{e.name || ' '}</span>
          <textarea
            rows={1}
            value={e.name}
            onChange={ev => onName(ev.target.value.replace(/\n/g, ''))}
            onKeyDown={ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.currentTarget.blur(); } }}
            aria-label={`Nom de l’exercice : ${label}`}
            placeholder="Nom de l’exercice"
            className="onb-name col-start-1 row-start-1 resize-none overflow-hidden break-words text-foreground outline-none focus:text-accent-blue"
          />
        </div>
        <button type="button" onClick={() => setOpen(true)} aria-label={`Options de ${label}`} className="touch-target -mr-2 flex shrink-0 items-center justify-center text-muted-foreground active:scale-95">
          <MoreHorizontal size={20} />
        </button>
      </div>
      <div className="flex min-h-11 flex-wrap items-center gap-x-1.5">
        {e.method ? (
          onMethodTap ? (
            <button type="button" onClick={onMethodTap} aria-expanded={!!methodOpen} aria-label={`Régler ${METHOD_LABELS[e.method]} de ${label}`} className="touch-target flex items-center text-sm font-semibold text-[#ff1fa9] active:scale-95">
              {METHOD_LABELS[e.method]} <span aria-hidden className="ml-1">{methodOpen ? '⌃' : '›'}</span>
            </button>
          ) : (
            <span className="flex min-h-9 items-center text-sm font-semibold text-[#ff1fa9]">{METHOD_LABELS[e.method]}</span>
          )
        ) : (
          <>
            <input inputMode="numeric" value={e.sets || ''} onChange={ev => onSets(number(ev.target.value))} aria-label={`Séries : ${label}`} className={box(!e.sets)} />
            <span className="text-muted-foreground">×</span>
            <input
              inputMode="numeric"
              value={e.maxReps ? '' : e.reps || ''}
              placeholder={e.maxReps ? 'max' : ''}
              onChange={ev => onReps(number(ev.target.value))}
              aria-label={`${e.timed ? 'Secondes' : 'Répétitions'} : ${label}`}
              className={`${box(!e.reps && !e.maxReps)} placeholder:italic placeholder:text-foreground`}
            />
            {e.timed ? (
              <span className="text-xs text-muted-foreground">sec</span>
            ) : (
              <button
                type="button"
                aria-pressed={!!e.maxReps}
                aria-label={`Au maximum : ${label}`}
                onClick={() => onMaxReps(!e.maxReps)}
                className={`flex h-11 w-9 items-center justify-center rounded-xl active:scale-95 ${e.maxReps ? 'text-accent-blue' : 'text-muted-foreground'}`}
              >
                <InfinityIcon size={18} />
              </button>
            )}
          </>
        )}
        {/* Réglages : le matériel est toujours là, discret. */}
        {settings && (
          <span className="ml-auto flex items-center [&_select]:text-muted-foreground [&_svg]:text-muted-foreground">
            <EquipmentSelect compact exerciseName={e.name} value={e.equipment} onChange={onEquipment} />
          </span>
        )}
      </div>
      {(tags || asking) && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{tags}</span>
          {asking && (
            <span className={`ml-auto flex items-center transition-opacity duration-500 ${answered ? 'opacity-0' : 'opacity-100'}`}>
              <EquipmentSelect compact exerciseName={e.name} value={e.equipment} onChange={onEquipment} />
              <button type="button" onClick={() => onEquipment(e.equipment)} aria-label={`Valider le matériel : ${label}`} className="-mr-2 flex h-11 w-9 items-center justify-center text-success active:scale-95">
                <Check size={18} />
              </button>
            </span>
          )}
        </div>
      )}
      {!tags && !asking && <div className="h-1" />}
      {below}
      {children}

      <Sheet open={open} onOpenChange={o => (o ? setOpen(true) : close())}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl" onOpenAutoFocus={ev => ev.preventDefault()}>
          <SheetHeader>
            <SheetTitle>{e.name}</SheetTitle>
            <SheetDescription className="sr-only">Options de l’exercice</SheetDescription>
          </SheetHeader>
          <div className="mt-3 space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Matériel</span>
              <EquipmentSelect compact exerciseName={e.name} value={e.equipment} onChange={onEquipment} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={!!e.unilateral} onClick={() => onFlag('unilateral', !e.unilateral)} className={chip(!!e.unilateral)}>Unilatéral</button>
              <button type="button" aria-pressed={!!e.timed} onClick={() => onFlag('timed', !e.timed)} className={chip(!!e.timed)}>Au temps</button>
              <button type="button" aria-pressed={!!e.maxReps} onClick={() => onMaxReps(!e.maxReps)} className={chip(!!e.maxReps)}>Max de reps</button>
              <button type="button" aria-pressed={!!e.dropset} onClick={() => onFlag('dropset', !e.dropset)} className={chip(!!e.dropset)}>Drop set</button>
            </div>
            {showMethods && !e.inSuperset && (
              <div>
                <p className="mb-1 text-muted-foreground">Méthode de force</p>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(METHOD_LABELS) as MethodKind[]).map(m => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={e.method === m}
                      onClick={() => onMethod(e.method === m ? undefined : m)}
                      className={`touch-target rounded-full border px-3 text-sm ${e.method === m ? 'border-[#ff1fa9] bg-[#ff1fa9]/10 text-[#ff1fa9]' : 'border-border text-foreground'}`}
                    >
                      {METHOD_LABELS[m]}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {e.inSuperset ? (
              <button type="button" onClick={() => { close(); onUnpair(); }} className="touch-target text-primary">Dissocier le superset</button>
            ) : !e.method && partners.length > 0 && (
              <div>
                <p className="mb-1 text-muted-foreground">Superset avec</p>
                <div className="flex flex-wrap gap-2">
                  {partners.map(p => (
                    <button key={p.id} type="button" onClick={() => { close(); onPair(p.id); }} className={chip(false)}>{p.name || 'Sans nom'}</button>
                  ))}
                </div>
              </div>
            )}
            {settings && onReplace && (
              replacing === null ? (
                <button type="button" onClick={() => setReplacing('')} className="touch-target block text-primary">Remplacer par un autre exercice</button>
              ) : (
                <div>
                  <p className="mb-1 text-muted-foreground">Le nouvel exercice repart sans historique.</p>
                  <div className="flex items-center gap-2">
                    <input value={replacing} onChange={ev => setReplacing(ev.target.value)} autoFocus placeholder="Nouvel exercice" aria-label="Nouvel exercice"
                      className="min-h-11 min-w-0 flex-1 rounded-xl bg-secondary px-3 text-base outline-none" />
                    <button type="button" disabled={!replacing.trim()} onClick={() => { const n = replacing.trim(); close(); onReplace(n); }} className="touch-target rounded-xl bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-40">Remplacer</button>
                  </div>
                </div>
              )
            )}
            <button type="button" onClick={() => { close(); onRemove(); }} className="touch-target flex items-center gap-2 text-destructive">
              <Trash2 size={16} /> Supprimer l’exercice
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default ExerciseCard;
