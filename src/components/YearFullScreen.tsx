import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { BRAND_NAME, brandMarkSvg } from '@/lib/brandMark';
import { refreshPseudo, savedPseudo } from '@/lib/myPseudo';
import { monthsCard, yearCard } from '@/lib/storyCards';
import { useScrollLock } from '@/lib/useScrollLock';
import { datesOfYear, isCurrentMonth, yearCell, yearTotals, type YearDays } from '@/lib/yearView';
import { ShareImages } from './ShareScreen';
import { dotStyle } from './yearDot';

interface YearFullScreenProps { year: number; days: YearDays; today: string; female: boolean; onClose: () => void }

const LOGO = `data:image/svg+xml;base64,${btoa(brandMarkSvg())}`;
// Un point : aussi grand que la largeur (3 mois de front) et la hauteur (4 rangées) le permettent.
const DOT = 'min(calc((100vw - 64px) / 21), calc((100dvh - 372px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)) / 24))';

/** L'année entière sur un écran, prête pour une capture : toucher l'écran cache les boutons. */
const YearFullScreen = ({ year, days, today, female, onClose }: YearFullScreenProps) => {
  const [bare, setBare] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [pseudo, setPseudo] = useState(savedPseudo);
  const [cards] = useState(() => [yearCard(year, days), monthsCard(year, days)]);
  const { total, strength, cardio } = yearTotals(days);
  const dates = datesOfYear(year);
  const close = useRef(onClose);
  close.current = sharing ? () => {} : onClose;
  useScrollLock(true);

  useEffect(() => {
    let alive = true;
    void refreshPseudo().then(p => { if (alive) setPseudo(p); });
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', onKeyDown);
    return () => { alive = false; document.removeEventListener('keydown', onKeyDown); };
  }, []);

  return (
    <>
      {createPortal(
        <div role="dialog" aria-modal="true" aria-label={`Mon année ${year}`} onClick={() => setBare(b => !b)}
          className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-background px-4 pt-screen animate-fade-in motion-reduce:animate-none"
          style={{ '--d': DOT } as CSSProperties}>
          <div className="flex items-end justify-between">
            <h2 className="text-4xl font-bold leading-none text-foreground">{year}</h2>
            <p className="text-sm text-muted-foreground"><strong className="text-2xl leading-none text-success tabular-nums">{total}</strong> séance{total > 1 ? 's' : ''}</p>
          </div>
          <div className="mb-3 mt-2 flex h-5 gap-4 text-[13px] text-foreground">
            {strength > 0 && <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-primary" />{strength} muscu</span>}
            {cardio > 0 && <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-accent-blue" />{cardio} cardio</span>}
          </div>

          <div className="grid grid-cols-[repeat(3,auto)] justify-between gap-y-2.5">
            {Array.from({ length: 12 }, (_, m) => {
              const month = dates.filter(d => Number(d.slice(5, 7)) === m + 1);
              return (
                <div key={m}>
                  <h3 className={`mb-1 text-xs font-semibold capitalize leading-4 ${isCurrentMonth(year, m, today) ? 'text-primary' : 'text-foreground'}`}>{new Date(year, m, 1).toLocaleDateString('fr-FR', { month: 'long' })}</h3>
                  <div className="grid content-start" style={{ gridTemplateColumns: 'repeat(7, var(--d))', gridAutoRows: 'var(--d)', height: 'calc(var(--d) * 6)' }}>
                    {month.map((date, i) => (
                      <i key={date} data-day={date} className="m-[8%] rounded-full bg-secondary"
                        style={{ ...(i === 0 && { gridColumnStart: yearCell(date).row + 1 }), ...dotStyle(days[date], date > today) }} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between text-[13px] text-foreground">
            <span className="flex items-center gap-1.5 font-bold"><img src={LOGO} alt="" className="h-6 w-6" />{BRAND_NAME}</span>
            {pseudo && <span className="font-medium">@{pseudo}</span>}
          </div>

          <div onClick={e => e.stopPropagation()} className={`mt-auto flex gap-2.5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] ${bare ? 'invisible' : ''}`}>
            <button type="button" onClick={onClose} className="min-h-[52px] flex-1 rounded-2xl border border-border text-base font-bold text-foreground">Fermer</button>
            <button type="button" onClick={() => setSharing(true)} className="btn-neon min-h-[52px] flex-1 rounded-2xl text-base font-bold">Partager</button>
          </div>
        </div>,
        document.body,
      )}
      {sharing && <ShareImages cards={cards} female={female} accent="189 94% 55%" filename={`annee-${year}.png`} label="Partager mon année" onClose={() => setSharing(false)} />}
    </>
  );
};

export default YearFullScreen;
