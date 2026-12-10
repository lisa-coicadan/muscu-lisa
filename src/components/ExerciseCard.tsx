import { useEffect, useState } from 'react';
import { Check, MoreHorizontal, Trash2 } from 'lucide-react';
import EquipmentSelect from './EquipmentSelect';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { EQUIPMENT_LABELS, type ExerciseEquipment } from '@/lib/types';

export const METHOD_LABELS = { '531': '5/3/1', cluster: 'Cluster', emom: 'EMOM' } as const;
export type MethodKind = keyof typeof METHOD_LABELS;
export type CardFlag = 'unilateral' | 'timed' | 'dropset';

/** Ce que la carte montre d'un exercice, quel que soit l'écran qui la contient. */
export interface CardValue {
  name: string;
  sets: number;
  reps: number;
  maxReps?: boolean;
  /** Fourchette écrite dans les notes (« 12-15 ») : on a gardé la borne basse, la carte le dit en gris. */
  repsRange?: string;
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
  /** Réglages : toucher la méthode en rose ouvre ses réglages sous la carte. */
  onMethodTap?: () => void;
  methodOpen?: boolean;
  /** Réglages sous la ligne (Training Max, cycle…). */
  below?: React.ReactNode;
  /** Sans fond ni coins : la carte est dans un bloc superset. */
  bare?: boolean;
  /** « A ou B » pas encore tranché : on ne demande pas le matériel avant le choix de l'exercice. */
  holdEquipment?: boolean;
  /** Il reste quelque chose à régler sur cet exercice : petit point rouge devant le nom (premier démarrage). */
  todo?: boolean;
  /** Lignes ajoutées sous le nom (choix « A ou B » du premier démarrage). */
  children?: React.ReactNode;
}

const chip = (on: boolean) => `touch-target rounded-full border px-3 text-sm ${on ? 'border-accent-blue bg-accent-blue/15 text-accent-blue' : 'border-border text-foreground'}`;
const box = (missing: boolean) => `onb-num text-foreground outline-none ${missing ? 'missing' : ''}`;
const number = (v: string) => Math.max(0, Math.min(999, parseInt(v.replace(/\D/g, ''), 10) || 0));

/** Un exercice = un bloc : son nom, ses séries et répétitions, son matériel. « ⋯ » pour le reste. */
const ExerciseCard = ({
  context, value: e, partners, askEquipment = false, equipmentAnswered, showMethods = true,
  onName, onSets, onReps, onMaxReps, onEquipment, onFlag, onMethod, onPair, onUnpair, onRemove, onMethodTap, methodOpen, below, children, bare, todo, holdEquipment,
}: Props) => {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState<'superset' | null>(null);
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
  const asking = !settings && askEquipment && !holdEquipment && !gone;
  // Pas de répétitions notées : on propose « Max de reps ? » juste à côté (un seul toucher).
  const needsReps = !e.method && !e.timed && !e.maxReps && !e.reps;

  const tags = [e.dropset && 'Drop set', e.unilateral && 'Unilatéral'].filter(Boolean).join(' · ');
  const close = () => { setOpen(false); setSub(null); };

  const grey = [settings && e.equipment && EQUIPMENT_LABELS[e.equipment]].filter(Boolean).join(' · ');
  const blue = [e.dropset && 'Drop set', e.unilateral && 'Unilatéral'].filter(Boolean).join(' · ');
  const seg = (on: boolean) => `flex-1 min-h-9 rounded-lg text-xs font-semibold ${on ? 'bg-[#ff1fa9]/15 text-[#ff1fa9]' : 'text-muted-foreground'}`;
  const item = 'flex w-full min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-left text-sm active:bg-secondary';

  return (
    <div className={bare ? 'pl-3 pr-1' : 'rounded-2xl bg-secondary/40 pl-3 pr-1'}>
      <div className="flex items-center gap-1">
        {todo && <span role="img" aria-label="à régler" className="h-2 w-2 shrink-0 rounded-full bg-destructive" />}
        {/* Le nom s'écrit directement ; la copie invisible donne sa hauteur au champ (noms sur deux lignes). */}
        <div className="grid min-w-0 flex-1 self-center text-base font-medium">
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 whitespace-pre-wrap break-words py-1">{e.name || ' '}</span>
          <textarea
            rows={1}
            value={e.name}
            onChange={ev => onName(ev.target.value.replace(/\n/g, ''))}
            onKeyDown={ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.currentTarget.blur(); } }}
            aria-label={`Nom de l’exercice : ${label}`}
            placeholder="Nom"
            className="onb-name col-start-1 row-start-1 resize-none overflow-hidden break-words text-foreground outline-none focus:text-accent-blue"
          />
        </div>
        {e.method ? (
          onMethodTap ? (
            <button type="button" onClick={onMethodTap} aria-expanded={!!methodOpen} aria-label={`Régler ${METHOD_LABELS[e.method]} de ${label}`} className="touch-target flex items-center text-sm font-semibold text-[#ff1fa9] active:scale-95">
              {METHOD_LABELS[e.method]} <span aria-hidden className="ml-1">{methodOpen ? '⌃' : '›'}</span>
            </button>
          ) : (
            <span className="flex min-h-9 items-center text-sm font-semibold text-[#ff1fa9]">{METHOD_LABELS[e.method]}</span>
          )
        ) : (
          <div className="flex shrink-0 items-center gap-1">
            <input inputMode="numeric" value={e.sets || ''} onChange={ev => onSets(number(ev.target.value))} aria-label={`Séries : ${label}`} className={box(!e.sets)} />
            <span className="text-muted-foreground">×</span>
            <span className={`relative ${needsReps ? 'mb-4' : ''}`}>
            <input
              inputMode="numeric"
              value={e.maxReps ? '' : e.reps || ''}
              placeholder={e.maxReps ? 'max' : ''}
              onChange={ev => onReps(number(ev.target.value))}
              aria-label={`${e.timed ? 'Secondes' : 'Répétitions'} : ${label}`}
              className={`${box(!e.reps && !e.maxReps)} placeholder:italic placeholder:text-foreground`}
            />
            {needsReps && (
              <button type="button" onClick={() => onMaxReps(true)} aria-label={`Max de reps : ${label}`} className="absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap text-[10px] leading-4 text-accent-blue active:scale-95">Max de reps ?</button>
            )}
            </span>
            {e.timed && <span className="text-xs text-muted-foreground">sec</span>}
          </div>
        )}
        <Popover open={open} onOpenChange={o => (o ? setOpen(true) : close())}>
          <PopoverTrigger className="touch-target flex shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors active:scale-95 data-[state=open]:bg-accent-blue/15 data-[state=open]:text-accent-blue" aria-label={`Options de ${label}`}>
            <MoreHorizontal size={20} />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 space-y-1 p-1.5" onOpenAutoFocus={ev => ev.preventDefault()}>
                <div className="flex min-h-11 items-center justify-between px-2 text-sm">
                  <span className="text-muted-foreground">Matériel</span>
              <EquipmentSelect compact exerciseName={e.name} value={e.equipment} onChange={onEquipment} />
                </div>
                <button type="button" aria-pressed={!!e.unilateral} onClick={() => onFlag('unilateral', !e.unilateral)} className={`${item} ${e.unilateral ? 'text-accent-blue' : ''}`}>Unilatéral {e.unilateral && <Check size={16} />}</button>
                <button type="button" aria-pressed={!!e.dropset} onClick={() => onFlag('dropset', !e.dropset)} className={`${item} ${e.dropset ? 'text-accent-blue' : ''}`}>Drop set {e.dropset && <Check size={16} />}</button>
                {showMethods && !e.inSuperset && (
                  <div className="flex flex-wrap gap-1 px-1 pt-1">
                    {(Object.keys(METHOD_LABELS) as MethodKind[]).map(m => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={e.method === m}
                        onClick={() => { close(); onMethod(e.method === m ? undefined : m); }}
                        className={`min-h-11 rounded-full border px-3 text-sm ${e.method === m ? 'border-[#ff1fa9] bg-[#ff1fa9]/10 text-[#ff1fa9]' : 'border-border text-foreground'}`}
                      >
                        {METHOD_LABELS[m]}
                      </button>
                    ))}
                  </div>
                )}
                {!e.method && (
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-0.5" role="radiogroup" aria-label="Comptage">
                    <button type="button" role="radio" aria-checked={!e.timed} onClick={() => onFlag('timed', false)} className={seg(!e.timed)}>Reps</button>
                    <button type="button" role="radio" aria-checked={!!e.timed} onClick={() => onFlag('timed', true)} className={seg(!!e.timed)}>Sec</button>
                  </div>
                )}
                {!e.method && !e.timed && (
                  <button type="button" aria-pressed={!!e.maxReps} onClick={() => onMaxReps(!e.maxReps)} className={`${item} ${e.maxReps ? 'text-accent-blue' : ''}`}>Max de reps {e.maxReps && <Check size={16} />}</button>
                )}
                {e.inSuperset ? (
                  <button type="button" className={`${item} text-accent-blue`} onClick={() => { close(); onUnpair(); }}>Dissocier le superset</button>
                ) : !e.method && partners.length > 0 && (
                  <Popover open={sub === 'superset'} onOpenChange={o => setSub(o ? 'superset' : null)}>
                    <PopoverTrigger className={item}>Superset avec… <span aria-hidden className="text-muted-foreground">›</span></PopoverTrigger>
                    <PopoverContent side="top" align="start" sideOffset={6} className="z-[60] w-64 space-y-1 p-1.5" onOpenAutoFocus={ev => ev.preventDefault()}>
                      <p className="px-2 pt-1 text-xs text-muted-foreground">Superset avec…</p>
                      {partners.map(p => (
                        <button key={p.id} type="button" className={item} onClick={() => { close(); onPair(p.id); }}>{p.name || 'Sans nom'}</button>
                      ))}
                    </PopoverContent>
                  </Popover>
                )}
                <button type="button" onClick={() => { close(); onRemove(); }} className={`${item} font-bold text-destructive`}>
                  <span className="flex items-center gap-2"><Trash2 size={16} /> Supprimer l’exercice</span>
                </button>
                        </PopoverContent>
        </Popover>
      </div>
      {!settings && !e.maxReps && e.repsRange && <p className="pb-1 pr-12 text-right text-xs text-muted-foreground">{`Tu avais écrit ${e.repsRange} reps`}</p>}
      {!settings && e.method && <p className="pb-1 pr-12 text-right text-xs font-semibold text-[#ff1fa9]">Configuré à la page suivante</p>}
      {(grey || blue || asking) && (
        <div className="pb-1">
          {(grey || blue) && (
            <div className="flex min-h-6 flex-wrap items-center gap-x-2 text-xs">
              {(grey || blue) && (
                <span><span className="text-muted-foreground">{grey}</span>{grey && blue && <span className="text-muted-foreground"> · </span>}<span className="text-accent-blue">{blue}</span></span>
              )}
            </div>
          )}
          {asking && (
            <div className={`flex items-center justify-end whitespace-nowrap transition-opacity duration-500 ${answered ? 'opacity-0' : 'opacity-100'}`}>
              {!answered && <span className="mr-2 text-xs font-semibold text-destructive">Que vas-tu utiliser ?</span>}
              <EquipmentSelect compact exerciseName={e.name} value={e.equipment} onChange={onEquipment} />
              <button type="button" onClick={() => onEquipment(e.equipment)} aria-label={`Valider le matériel : ${label}`} className="-mr-1 flex h-11 w-11 items-center justify-center active:scale-95">
                <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-success bg-success/20 text-success"><Check size={18} /></span>
              </button>
            </div>
          )}
        </div>
      )}
      {below}
      {children}
    </div>
  );
};

/** Deux exercices en superset : un seul bloc, « Superset » écrit en bleu au-dessus. */
export const SupersetBlock = ({ children }: { children: React.ReactNode }) => (
  <div role="group" aria-label="Superset" className="rounded-2xl bg-secondary/40">
    <span className="block px-3 pt-1.5 text-xs font-semibold text-accent-blue">Superset</span>
    {children}
  </div>
);

export default ExerciseCard;
