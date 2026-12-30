import { ReactNode, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import type { ScreenId } from '@/lib/screenMemory';
import { ChevronDown, ChevronLeft, Pencil, Share2 } from 'lucide-react';
import { AppData, CardioActivityType, CardioSession } from '@/lib/types';
import { calculatePaceMinPerKm, cardioHasPace, compareCardioSession, formatCardioDistance, formatCardioDuration, formatPaceFor } from '@/lib/cardio';
import { todayIso as localToday } from '@/lib/today';
import { isSimpleMode } from '@/lib/experienceMode';
import { describeFeeling, FeelingRecord, isWeakSession } from '@/lib/feeling';
import { friendsEnabled } from '@/lib/friendsLaunch';
import { useScrollLock } from '@/lib/useScrollLock';
import { CARDIO_ACTIVITY_TYPES } from './WorkoutTab';
import { ShareImages } from './ShareScreen';
import { cardioStoryCards, type StoryCard } from '@/lib/storyCards';
import { loadShareFonts } from '@/hooks/useSessionShare';
import Collapse from './Collapse';
import DurationWheels from './DurationWheels';
import FeelingPicker from './FeelingPicker';
import LegacyDifficulty from './LegacyDifficulty';
import SessionNotes, { SavedNotes } from './SessionNotes';
import SwipeBackScreen from './SwipeBackScreen';

interface Props {
  cardio: CardioSession;
  data: AppData;
  backLabel: string;
  onClose: () => void;
  onUpdate: (updated: CardioSession) => void;
  onDelete?: (id: string) => void;
  onAddAnother?: () => void;
  /** Page montrée dessous quand on glisse pour revenir. */
  under?: ScreenId;
  /** Sous le récap : j'aime et commentaires, quand la séance s'ouvre depuis mon profil. */
  social?: ReactNode;
}

const nameOf = (c: Pick<CardioSession, 'activityType' | 'customActivityLabel'>) =>
  c.activityType === 'Autre' ? c.customActivityLabel || 'Autre' : c.activityType;

// La natation se lit et se saisit en mètres, le reste en kilomètres.
const distanceText = (km: number | undefined, type: CardioActivityType) =>
  km === undefined ? '' : String(type === 'Natation' ? Math.round(km * 1000) : km).replace('.', ',');
const parseDistance = (text: string, type: CardioActivityType) => {
  const n = parseFloat(text.replace(',', '.'));
  return n ? (type === 'Natation' ? n / 1000 : n) : undefined;
};

const toDraft = (c: CardioSession) => ({
  activityType: c.activityType,
  customLabel: c.customActivityLabel || '',
  seconds: Math.round(c.durationMinutes * 60),
  distance: distanceText(c.distanceKm, c.activityType),
  mood: { feeling: c.feeling, feelingReasons: c.feelingReasons } as FeelingRecord,
  difficulty: c.difficulty,
  date: c.date,
  caption: c.friendCaption || '',
  notes: c.notes || '',
});

/** Une séance cardio du Calendrier : son récap, puis sa modification, comme une séance de muscu. */
const CardioDetailView = ({ cardio, data, backLabel, onClose, onUpdate, onDelete, onAddAnother, under = 'calendar:month', social }: Props) => {
  const simple = isSimpleMode(data);
  const sharing = friendsEnabled();
  const [draft, setDraft] = useState<ReturnType<typeof toDraft> | null>(null);
  const [wheels, setWheels] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const editing = !!draft;
  const [images, setImages] = useState<StoryCard[] | null>(null);
  useEffect(() => { void loadShareFonts(); }, []);
  useScrollLock(editing);
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [editing, cardio.id]);

  const pace = cardioHasPace(cardio.activityType) ? calculatePaceMinPerKm(cardio.durationMinutes, cardio.distanceKm) : null;
  // Seulement les sorties d'avant, du même sport : une séance ancienne ne se compare pas à une plus récente.
  const faster = useMemo(() => {
    if (!cardioHasPace(cardio.activityType)) return null;
    const before = (data.cardioSessions || []).filter(c => c.id !== cardio.id && c.activityType === cardio.activityType && c.date < cardio.date);
    const change = compareCardioSession(cardio, before).pace?.changePercent;
    return change == null ? null : Math.round(change);
  }, [cardio, data.cardioSessions]);

  const feeling = describeFeeling(simple ? { ...cardio, difficulty: undefined } : cardio);
  const dateLabel = new Date(cardio.date + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const figures = [
    ['Durée', formatCardioDuration(cardio.durationMinutes)],
    ...(cardio.distanceKm !== undefined ? [['Distance', formatCardioDistance(cardio.distanceKm, cardio.activityType)]] : []),
    ...(pace !== null ? [['Allure', formatPaceFor(pace, cardio.activityType)]] : []),
  ];

  const patch = (p: Partial<ReturnType<typeof toDraft>>) => setDraft(d => d && { ...d, ...p });
  const close = () => { setDraft(null); setWheels(false); setConfirmLeave(false); };
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(toDraft(cardio));
  const requestCancel = () => { if (dirty) setConfirmLeave(true); else close(); };
  const save = () => {
    if (!draft || draft.seconds <= 0) return;
    onUpdate({
      ...cardio,
      activityType: draft.activityType,
      customActivityLabel: draft.activityType === 'Autre' ? draft.customLabel.trim() || undefined : undefined,
      // Durée et distance non retouchées : la valeur d'origine, sans arrondi.
      durationMinutes: draft.seconds === Math.round(cardio.durationMinutes * 60) ? cardio.durationMinutes : draft.seconds / 60,
      distanceKm: draft.activityType === cardio.activityType && draft.distance === distanceText(cardio.distanceKm, cardio.activityType)
        ? cardio.distanceKm : parseDistance(draft.distance, draft.activityType),
      ...draft.mood,
      difficulty: draft.difficulty,
      date: draft.date,
      notes: draft.notes.trim() || undefined,
      ...(sharing && { friendCaption: draft.caption.trim() || undefined }),
    });
    close();
  };
  const draftPace = draft && cardioHasPace(draft.activityType) ? calculatePaceMinPerKm(draft.seconds / 60, parseDistance(draft.distance, draft.activityType)) : null;

  return (
    <>
      <SwipeBackScreen className="px-4 pt-screen pb-44 animate-page-in motion-reduce:animate-none" under={under} onClose={onClose}>
        <div className="pj-top">
          <div className="pj-nav">
            <button onClick={onClose} className="pj-back" aria-label={`Retour, ${backLabel}`}><ChevronLeft size={22} strokeWidth={2.6} />{backLabel}</button>
            <button onClick={() => setImages(cardioStoryCards(cardio, data, localToday(), simple))} className="pj-share"><Share2 size={18} aria-hidden="true" />Partager en story</button>
          </div>
          <h1 className="pj-big">{nameOf(cardio)}</h1>
          <p className="pj-sub">{dateLabel}</p>
        </div>

        <div className="pj-hero">
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-2">
            {figures.map(([label, value]) => (
              <div key={label}><small>{label}</small><strong className="whitespace-nowrap">{value.split('/')[0]}{value.includes('/') && <span className="text-xs font-medium text-muted-foreground">/{value.split('/')[1]}</span>}</strong></div>
            ))}
          </div>
          {faster !== null && (
            <p className="pj-cmp" style={{ color: `hsl(var(--${faster > 0 ? 'success' : faster < 0 ? 'destructive' : 'muted-foreground'}))` }}>
              {faster > 0 ? `↗ ${faster} % plus rapide que la dernière fois` : faster < 0 ? `↘ ${-faster} % moins rapide que la dernière fois` : '= Même allure que la dernière fois'}
            </p>
          )}
        </div>
        {cardio.source === 'garmin' && <p className="pj-sub" style={{ margin: '10px 0' }}>Course de ta montre Garmin, visible par toi seule</p>}
        {!!cardio.avgHr && (
          <div className="pj-info">
            <span className="text-muted-foreground">Fréquence cardiaque</span>
            <div className="text-right">
              <b className="text-foreground">{cardio.avgHr} bpm</b>
              <div className="mt-0.5 text-xs text-muted-foreground whitespace-nowrap">en moyenne{cardio.maxHr ? ` · ${cardio.maxHr} au maximum` : ''}</div>
            </div>
          </div>
        )}

        {(feeling || cardio.notes || (sharing && cardio.friendCaption)) && <div className="pj-sec">Pour finir</div>}
        {feeling && (
          <div className="pj-info">
            <span className="text-muted-foreground">Forme</span>
            <div className="text-right">
              <b className={isWeakSession(cardio) ? 'text-warning' : 'text-foreground'}>{feeling.split(' · ')[0]}</b>
              {feeling.includes(' · ') && <div className="mt-0.5 text-xs text-muted-foreground">{feeling.split(' · ').slice(1).join(' · ')}</div>}
            </div>
          </div>
        )}
        <SavedNotes caption={sharing ? cardio.friendCaption : undefined} notes={cardio.notes} />
        {social}

        <button onClick={() => setDraft(toDraft(cardio))} className="pj-btn pj-blue" aria-label="Modifier la séance"><Pencil size={18} /> Modifier</button>
        {onAddAnother && <button onClick={onAddAnother} className="pj-btn btn-neon">Ajouter une autre séance ce jour</button>}
        {onDelete && <button onClick={() => setConfirmDelete(true)} className="pj-danger">Supprimer la séance</button>}
      </SwipeBackScreen>

      {images && (
        <ShareImages cards={images} female={data.gender === 'F'} accent="189 94% 55%" filename={`${nameOf(cardio)}-${cardio.date}.png`} label="Partager la séance" onClose={() => setImages(null)} />
      )}

      {draft && (
        <SwipeBackScreen
          fixed
          className="fixed inset-0 z-40 bg-background overflow-y-auto overscroll-contain px-4 pt-screen pb-0 animate-page-in motion-reduce:animate-none"
          onClose={close}
          canClose={() => !dirty}
          onBlocked={() => setConfirmLeave(true)}
        >
          <div className="pj-nav">
            <button onClick={requestCancel} className="pj-back" aria-label="Annuler"><ChevronLeft size={22} strokeWidth={2.6} />Annuler</button>
          </div>
          <p className="pj-sub" style={{ marginTop: 0 }}>Modifier la séance</p>
          <h1 className="pj-big truncate">{nameOf({ activityType: draft.activityType, customActivityLabel: draft.customLabel })}</h1>

          <div className="pj-sec" style={{ marginTop: 18 }}>Quand</div>
          <label className="pj-field">
            <span>Date</span>
            <input type="date" aria-label="Date" value={draft.date} max={localToday()} onChange={e => e.target.value && patch({ date: e.target.value })} className="pj-datein" />
          </label>

          <div className="pj-sec">Activité</div>
          <label className="pj-field">
            <span>Type</span>
            <span className="flex min-w-0 items-center gap-1">
              <select
                aria-label="Type d’activité"
                value={draft.activityType}
                onChange={e => {
                  const activityType = e.target.value as CardioActivityType;
                  // La natation se saisit en mètres : la distance suit le changement de sport.
                  const unitChanged = (draft.activityType === 'Natation') !== (activityType === 'Natation');
                  patch({ activityType, ...(unitChanged && { distance: distanceText(parseDistance(draft.distance, draft.activityType), activityType) }) });
                }}
                className="min-h-11 appearance-none bg-transparent text-right text-base font-bold text-foreground outline-none"
              >
                {CARDIO_ACTIVITY_TYPES.map(({ type }) => <option key={type} value={type}>{type}</option>)}
              </select>
              <ChevronDown size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
            </span>
          </label>
          {draft.activityType === 'Autre' && (
            <label className="pj-field">
              <span>Nom</span>
              <input value={draft.customLabel} onChange={e => patch({ customLabel: e.target.value })} placeholder="Quelle activité ?" aria-label="Nom de l’activité"
                className="min-h-11 min-w-0 flex-1 bg-transparent pl-3 text-right text-base font-bold text-foreground outline-none" />
            </label>
          )}
          <button type="button" className="pj-field w-full" aria-expanded={wheels} onClick={() => setWheels(!wheels)}>
            <span>Durée</span>
            <span className="flex items-center gap-1 font-bold text-foreground">{formatCardioDuration(draft.seconds / 60)}<ChevronDown size={16} className={`text-muted-foreground transition-transform ${wheels ? 'rotate-180' : ''}`} aria-hidden="true" /></span>
          </button>
          <Collapse open={wheels}>
            <div className="mb-2"><DurationWheels withSeconds totalSeconds={draft.seconds} onChange={seconds => patch({ seconds })} /></div>
          </Collapse>
          <label className="pj-field">
            <span>Distance</span>
            <span className="flex min-w-0 items-center gap-1.5">
              <input inputMode="decimal" value={draft.distance} onChange={e => patch({ distance: e.target.value.replace(/[^\d.,]/g, '') })} placeholder="–"
                aria-label={`Distance (${draft.activityType === 'Natation' ? 'm' : 'km'})`}
                className="min-h-11 w-24 bg-transparent text-right text-base font-bold tabular-nums text-foreground outline-none" />
              <b className="text-foreground">{draft.activityType === 'Natation' ? 'm' : 'km'}</b>
            </span>
          </label>
          {draftPace !== null && (
            <div className="pj-field"><span>Allure</span><span className="text-muted-foreground">{formatPaceFor(draftPace, draft.activityType)}, calculée</span></div>
          )}

          <div className="pj-sec">Pour finir</div>
          <div className="pj-info" style={{ display: 'block' }}>
            <FeelingPicker value={draft.mood} onChange={mood => patch({ mood })} />
            {!simple && <LegacyDifficulty value={draft.difficulty} onChange={difficulty => patch({ difficulty })} />}
          </div>
          {sharing ? (
            <div className="mt-3">
              <SessionNotes idPrefix="edit-cardio" caption={draft.caption} onCaptionChange={caption => patch({ caption })} notes={draft.notes} onNotesChange={notes => patch({ notes })} />
            </div>
          ) : (
            <textarea aria-label="Notes" value={draft.notes} onChange={e => patch({ notes: e.target.value })} placeholder="Comment s'est passée la séance ?" className="pj-ta" />
          )}
          <div className="pj-dock-in">
            <button onClick={save} disabled={draft.seconds <= 0} className="btn-neon disabled:opacity-40">Enregistrer</button>
          </div>
          {/* La place de la barre d'onglets : sans elle, « Enregistrer » reste posé sur la note. */}
          <div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-bottom,0px))]" />
        </SwipeBackScreen>
      )}

      {confirmLeave && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-6 animate-fade-in" onClick={() => setConfirmLeave(false)}>
          <div role="dialog" aria-modal="true" aria-label="Quitter sans enregistrer ?" className="popup-card" onClick={e => e.stopPropagation()}>
            <h3 className="popup-title">Quitter sans enregistrer ?</h3>
            <p className="popup-text">Tes changements sur cette séance seront perdus.</p>
            <div className="popup-actions">
              <button onClick={() => setConfirmLeave(false)} className="popup-main btn-neon">Continuer à modifier</button>
              <button onClick={close} className="popup-quiet danger">Quitter sans enregistrer</button>
            </div>
          </div>
        </div>
      )}
      {confirmDelete && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-6 animate-fade-in" onClick={() => setConfirmDelete(false)}>
          <div role="dialog" aria-modal="true" aria-label="Supprimer la séance ?" className="popup-card" onClick={e => e.stopPropagation()}>
            <h3 className="popup-title">Supprimer la séance ?</h3>
            <p className="popup-text">Supprimer cette séance ? Cette action est irréversible.</p>
            <div className="popup-actions">
              <button onClick={() => setConfirmDelete(false)} className="popup-main btn-neon">Annuler</button>
              <button onClick={() => { onDelete?.(cardio.id); onClose(); }} className="popup-quiet danger">Supprimer</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default CardioDetailView;
