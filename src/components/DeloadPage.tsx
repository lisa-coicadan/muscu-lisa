import { ReactNode, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { AppData, DeloadIntensity, DeloadType } from '@/lib/types';
import { isSimpleMode } from '@/lib/experienceMode';
import { RPE_FLOOR } from '@/lib/effort';
import {
  DELOAD_CYCLE_WEEKS, HIGH_EFFORT, buildDeloadAcceptPatch, buildDeloadDeactivatePatch, buildDeloadDismissPatch, buildDeloadSkipPatch,
  deloadEnd, getActiveDeload, getDeloadProgress, getRecentForm, shouldShowDeloadRecommendation,
} from '@/lib/deload';
import { DeloadActions, DeloadChanges, DeloadRing } from './DeloadParts';
import { RING_DELOAD, RING_EMPTY, weekColor } from './deloadRing';
import { useDeloadUndo } from './useDeloadUndo';

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

const Ring = ({ children, value, caption }: { children: ReactNode; value: number; caption: string }) => (
  <div className="deload-ring">
    {children}
    <p><b>{value}</b><span>{caption}</span></p>
  </div>
);

/** Mon programme > Semaine de deload : où elle en est, ou le deload en cours. */
const DeloadPage = ({ data, onUpdateData }: { data: AppData; onUpdateData: (partial: Partial<AppData>) => void }) => {
  const [draftType, setDraftType] = useState<DeloadType>();
  const [draftIntensity, setDraftIntensity] = useState<DeloadIntensity>();
  // « Commencer » ouvre d'abord le choix du deload.
  const [choosing, setChoosing] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const { apply, toast } = useDeloadUndo(data, onUpdateData);
  if (isSimpleMode(data)) return null;

  const active = getActiveDeload(data);
  const { show, plan } = shouldShowDeloadRecommendation(data);
  const ready = !!draftType && !!draftIntensity;
  // Le choix (et l'écran qui suit) se lit depuis le haut, pas depuis le bas où se trouvait le bouton.
  const choose = (open: boolean) => {
    setChoosing(open);
    setDraftType(undefined);
    setDraftIntensity(undefined);
    const scroller = page.current?.closest('.overflow-y-auto');
    if (scroller) scroller.scrollTop = 0;
  };
  const start = () => {
    apply(buildDeloadAcceptPatch(data, draftType, draftIntensity).deload, 'Deload commencé');
    choose(false);
  };
  const title = <h2 className="mb-3 text-center text-2xl font-bold tracking-tight text-foreground">Semaine de deload</h2>;

  if (active) {
    const progress = getDeloadProgress(data);
    const done = progress.filter(p => p.done).length;
    const left = progress.length - done;
    const end = deloadEnd(active);
    return (
      <div ref={page}>
        {title}
        {progress.length > 0 && (
          <Ring value={done} caption={`${done > 1 ? 'séances' : 'séance'} sur ${progress.length}`}>
            <DeloadRing parts={progress.length} color={part => (part <= done ? RING_DELOAD : RING_EMPTY)} />
          </Ring>
        )}
        <p className="deload-lead">{left > 0 ? `Encore ${left} séance${left > 1 ? 's' : ''} en deload` : 'Deload en cours'}</p>
        {end && <p className="text-center text-sm text-muted-foreground">Fin au plus tard le {day(end)}</p>}
        {progress.length > 0 && (
          <ul className="deload-group mt-4">
            {progress.map(p => (
              <li key={p.id} className="deload-row">
                <span>{p.name}</span>
                <span className={`deload-tick ${p.done ? 'done' : ''}`} role="img" aria-label={p.done ? 'Faite' : 'À faire'}>{p.done && <Check size={15} strokeWidth={3.5} />}</span>
              </li>
            ))}
          </ul>
        )}
        <h3 className="deload-label">Ce qui change</h3>
        <div className="deload-group">
          <DeloadChanges data={data} type={active.type} intensity={active.intensity}
            onType={type => onUpdateData({ deload: { ...data.deload, active: { ...active, type } } })}
            onIntensity={intensity => onUpdateData({ deload: { ...data.deload, active: { ...active, intensity } } })} />
        </div>
        <button type="button" onClick={() => apply(buildDeloadDeactivatePatch(data), 'Deload arrêté')} className="popup-quiet danger mt-3">Arrêter le deload</button>
        {toast}
      </div>
    );
  }

  if (choosing) {
    return (
      <div ref={page}>
        {title}
        <p className="mb-4 text-center text-sm text-muted-foreground">Choisis ton deload</p>
        <div className="deload-group">
          <DeloadChanges data={data} type={draftType} intensity={draftIntensity} onType={setDraftType} onIntensity={setDraftIntensity} />
        </div>
        <button type="button" disabled={!ready} onClick={start} className="popup-main btn-neon mt-5 disabled:opacity-40">Commencer le deload</button>
        <button type="button" onClick={() => choose(false)} className="popup-quiet">Annuler</button>
      </div>
    );
  }

  const week = Math.min(plan.week, DELOAD_CYCLE_WEEKS);
  // Repoussé : la date choisie prime sur celle du calcul.
  const postponed = plan.due && !show ? data.deload?.dismissedUntil : undefined;
  const form = getRecentForm(data.sessions);
  const detail = postponed ? '' : plan.early && show ? 'Tes signaux le conseillent plus tôt' : plan.aligned ? 'Avec la semaine 4 de ton 5/3/1' : '';

  return (
    <div ref={page}>
      {title}
      <Ring value={week} caption={`semaine sur ${DELOAD_CYCLE_WEEKS}`}>
        <DeloadRing parts={DELOAD_CYCLE_WEEKS} color={weekColor(week)} />
      </Ring>
      <p className="deload-lead">{show ? "C'est le moment de ton deload" : `Prochain deload vers le ${day(postponed ?? plan.date)}`}</p>
      {detail && <p className="text-center text-sm text-muted-foreground">{detail}</p>}

      <h3 className="deload-label">Tes signaux</h3>
      <div className="deload-group">
        <div className="deload-signal">
          <p><b>Effort</b><b>{plan.effort === null ? 'Aucune note' : String(plan.effort).replace('.', ',')}</b></p>
          <div className="deload-track" aria-hidden="true">
            <i style={{ left: `${((HIGH_EFFORT - RPE_FLOOR) / (10 - RPE_FLOOR)) * 100}%` }} />
            {plan.effort !== null && <u style={{ left: `${Math.min(97, Math.max(3, ((plan.effort - RPE_FLOOR) / (10 - RPE_FLOOR)) * 100))}%` }} />}
          </div>
          <small>RPE moyen sur 2 semaines. Zone jaune : effort élevé, à partir de {HIGH_EFFORT}.</small>
        </div>
        <div className="deload-signal">
          <p><b>Forme</b><b>{plan.ratedCount === 0 ? 'Aucune note' : `${plan.weakCount} faible${plan.weakCount > 1 ? 's' : ''} sur ${form.length}`}</b></p>
          <div className="deload-dots" aria-hidden="true">{form.map((weak, i) => <i key={i} className={weak ? 'weak' : ''} />)}</div>
          <small>Tes 5 dernières séances, la plus récente à droite. En jaune : « À plat » ou « En dessous ». Fatigue à partir de 3.</small>
        </div>
      </div>

      {plan.lastDeload && <p className="mt-4 text-center text-sm text-muted-foreground">Semaines comptées depuis le {day(plan.lastDeload)}</p>}
      {show ? (
        <div className="deload-dock">
          <DeloadActions ready onStart={() => choose(true)}
            onLater={() => apply(buildDeloadDismissPatch(data), 'Reproposé dans une semaine')}
            onSkip={() => apply(buildDeloadSkipPatch(data), 'On en reparle dans 8 semaines')} />
        </div>
      ) : (
        <button type="button" onClick={() => choose(true)} className="popup-soft mt-5">Commencer maintenant</button>
      )}
      {toast}
    </div>
  );
};

export default DeloadPage;
