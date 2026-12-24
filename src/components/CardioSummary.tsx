import { ArrowLeft, ChevronRight } from 'lucide-react';
import { CardioActivityType, CardioSession } from '@/lib/types';
import {
  calculatePaceMinPerKm, cardioHasPace, cardioPaceParts, compareCardioSession,
  formatCardioClock, formatCardioDistance, formatCardioDuration, CardioComparisonMetric,
} from '@/lib/cardio';
import { FeelingRecord } from '@/lib/feeling';
import SwipeBackScreen from './SwipeBackScreen';
import FeelingPicker from './FeelingPicker';
import SessionNotes from './SessionNotes';
import { friendsEnabled } from '@/lib/friendsLaunch';

interface CardioSummaryProps {
  activityType: CardioActivityType;
  label: string; // « Course à pied », ou le nom choisi pour « Autre »
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  distanceKm?: number;
  previousSessions: CardioSession[]; // déjà filtrées sur le même sport
  mood: FeelingRecord;
  onMoodChange: (mood: FeelingRecord) => void;
  caption: string;
  onCaptionChange: (caption: string) => void;
  notes: string;
  onNotesChange: (notes: string) => void;
  onSave: () => void;
  onBack: () => void;
}

const Pill = ({ pct, label, detail }: { pct: number; label: string; detail: string }) => (
  <div className={`min-w-0 flex-1 rounded-full border px-2 py-2 ${
    pct > 0 ? 'border-success/35 bg-success/10' : pct < 0 ? 'border-destructive/35 bg-destructive/10' : 'border-border bg-secondary'
  }`}>
    <p className={`text-xl font-bold leading-tight ${pct > 0 ? 'text-success' : pct < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
      {pct > 0 ? '+' : ''}{pct}%
    </p>
    <p className="text-[11px] text-foreground">{label}</p>
    <p className="truncate text-[10px] text-muted-foreground">{detail}</p>
  </div>
);

// Ecart moyen en % sur l'allure (positif = plus rapide), calculé sur la valeur moyenne.
const pctVsAverage = (m: CardioComparisonMetric | null): number | null =>
  m && m.average ? Math.round(((m.average - m.current) / m.average) * 100) : null;

// Le bilan d'une séance cardio, construit comme celui d'une séance de muscu : un gros chiffre,
// des pastilles de comparaison, puis « Pour finir » (forme + notes) et Enregistrer.
// Course / vélo / natation : le gros chiffre est l'allure. Hyrox / Autre : la durée seule,
// sans jugement de performance (plus court n'est pas forcément mieux).
const CardioSummary = ({
  activityType, label, date, durationMinutes, distanceKm, previousSessions,
  mood, onMoodChange, caption, onCaptionChange, notes, onNotesChange, onSave, onBack,
}: CardioSummaryProps) => {
  const sharing = friendsEnabled();
  const hasPace = cardioHasPace(activityType);
  const comparison = compareCardioSession({ durationMinutes, distanceKm }, previousSessions);
  const paceValue = calculatePaceMinPerKm(durationMinutes, distanceKm);
  const pace = hasPace && paceValue !== null ? cardioPaceParts(activityType, paceValue) : null;
  const sessionDate = new Date(date + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
  const lastPart = (v: number | null, fmt: (n: number) => string) => v !== null ? fmt(v) : null;
  const paceText = (v: number) => { const p = cardioPaceParts(activityType, v); return `${p.value} ${p.unit}`; };

  const vsLast = hasPace && comparison.pace ? comparison.pace.changePercent : null;
  const vsAvg = hasPace ? pctVsAverage(comparison.pace) : null;

  // Hyrox / Autre : un simple rappel du dernier et de la moyenne, sans « mieux / moins bien ».
  const neutralLast = lastPart(comparison.duration.last, formatCardioDuration);
  const neutralAvg = lastPart(comparison.duration.average, formatCardioDuration);

  return (
    <>
      <SwipeBackScreen
        key="cardio-recap"
        under="seance:cardio"
        className="px-4 pt-screen pb-44 animate-tab-fade"
        onClose={onBack}
      >
        <div className="flex items-center justify-between mb-2">
          <button onClick={onBack} className="touch-target flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-foreground" aria-label="Retour au formulaire">
            <ArrowLeft size={20} />
          </button>
        </div>

        <header className="mb-4 text-center">
          <h1 className="text-[28px] font-bold leading-tight text-foreground">Bravo, c’est fait 🎉</h1>
          <p className="mt-1 text-xs text-muted-foreground">{label} · {sessionDate}</p>

          {pace ? (
            <>
              <p className="mt-5 text-[64px] font-bold leading-none tracking-tight text-foreground" data-testid="cardio-hero">{pace.value}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                allure moyenne {pace.unit} · {formatCardioDistance(distanceKm!, activityType)} · {formatCardioDuration(durationMinutes)}
              </p>
            </>
          ) : (
            <>
              <p className="mt-5 text-[64px] font-bold leading-none tracking-tight text-foreground" data-testid="cardio-hero">{formatCardioClock(durationMinutes)}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {activityType === 'Hyrox' ? 'temps total' : 'durée'}
                {distanceKm !== undefined && ` · ${formatCardioDistance(distanceKm, activityType)}`}
              </p>
            </>
          )}

          {hasPace && (vsLast !== null || vsAvg !== null) && (
            <div className="mt-4 flex justify-center gap-2.5">
              {vsLast !== null && (
                <Pill pct={Math.round(vsLast)} label="vs dernière" detail={comparison.pace!.last !== null ? paceText(comparison.pace!.last) : ''} />
              )}
              {vsAvg !== null && (
                <Pill pct={vsAvg} label="vs moyenne" detail={paceText(comparison.pace!.average!)} />
              )}
            </div>
          )}

          {hasPace && vsLast === null && vsAvg === null && (
            <p className="mt-4 text-xs text-muted-foreground">Première séance de {label} : rien à comparer pour l’instant.</p>
          )}

          {!hasPace && (neutralLast || neutralAvg) && (
            <p className="mt-4 text-xs text-muted-foreground" data-testid="cardio-neutral">
              {neutralLast && `Dernier : ${neutralLast}`}
              {neutralLast && neutralAvg && ' · '}
              {neutralAvg && `Durée moyenne : ${neutralAvg}`}
            </p>
          )}
          {!hasPace && !neutralLast && !neutralAvg && (
            <p className="mt-4 text-xs text-muted-foreground">Première séance de {label} enregistrée.</p>
          )}
        </header>

        {sharing && <SessionNotes idPrefix="cardio" caption={caption} onCaptionChange={onCaptionChange} notes={notes} onNotesChange={onNotesChange} />}
        <h2 className="mb-2 px-1 text-base font-bold text-foreground">Pour finir</h2>
        <div className="glass-card divide-y divide-border/70">
          <div className="p-4">
            <FeelingPicker value={mood} onChange={onMoodChange} />
          </div>
          {!sharing && (
            <div className="p-4">
              <label htmlFor="cardio-notes" className="mb-1.5 block text-xs text-muted-foreground">Notes</label>
              <textarea
                id="cardio-notes"
                value={notes}
                onChange={e => onNotesChange(e.target.value)}
                placeholder="Comment s'est passée la séance ?"
                className="w-full bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none resize-none min-h-[80px]"
              />
            </div>
          )}
        </div>
      </SwipeBackScreen>
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-40 bg-gradient-to-t from-background from-60% to-transparent px-4 pb-3 pt-6">
        <button
          onClick={onSave}
          className="mx-auto flex w-full max-w-lg items-center justify-center gap-2 btn-neon font-semibold py-4 rounded-full touch-target text-lg transition-transform active:scale-95"
        >
          Enregistrer la séance <ChevronRight size={20} />
        </button>
      </div>
    </>
  );
};

export default CardioSummary;
