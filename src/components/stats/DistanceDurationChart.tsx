import type { UsualPace } from '@/lib/cardioUsual';
import type { CardioActivityType } from '@/lib/types';
import { formatHours, shortDate } from '@/lib/statsPage';
import { gainText, gainTone, shortDistance } from './cardioGain';

// En % de la largeur : place pour les chiffres de deux sorties voisines, sinon seule la choisie garde les siens.
const LABEL_ROOM = 7;

/** Deux barres par sortie, qui se chevauchent : égales à l'allure d'habitude. Le bout qui dépasse
 *  est vert (la distance : plus vite) ou orange (la durée : moins vite). */
const DistanceDurationChart = ({ data, type, selected, onSelect }: {
  data: UsualPace[]; type: CardioActivityType | null; selected?: string; onSelect: (id: string) => void;
}) => {
  const max = Math.max(...data.flatMap(d => [d.bars.duration, d.bars.distance]), 1);
  const height = (v: number) => (v / max) * 86;
  // Mêmes abscisses que la courbe d'allure (Chart) : la vraie date, une pause se voit comme un trou.
  const times = data.map(d => Date.parse(d.session.date));
  const from = Math.min(...times), range = Math.max(...times) - from;
  const x = (i: number) => (range ? 3 + ((times[i] - from) / range) * 94 : ((i + 0.5) / data.length) * 100);
  const gaps = data.slice(1).map((_, i) => x(i + 1) - x(i)).filter(g => g > 0);
  // Les barres s'affinent quand deux sorties sont proches, sans devenir illisibles.
  const width = Math.min(Math.max(Math.min(...gaps, 8) * 0.9, 2.4), 7);
  const room = (i: number) => Math.min(i ? x(i) - x(i - 1) : 100, i < data.length - 1 ? x(i + 1) - x(i) : 100) >= LABEL_ROOM;
  const scrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width) return;
    const at = ((e.clientX - box.left) / box.width) * 100;
    const found = data[data.reduce((best, _, j) => (Math.abs(x(j) - at) < Math.abs(x(best) - at) ? j : best), 0)];
    if (found.session.id !== selected) onSelect(found.session.id);
  };
  const distanceOf = (d: UsualPace) => shortDistance(d.session.distanceKm!, d.session.activityType);
  return (
    // Même marge à gauche que les ordonnées de l'allure, juste en dessous.
    <div className="relative pl-9 pr-2">
      <span aria-hidden className="absolute left-0 top-0 w-6 text-right text-[9px] leading-3 text-muted-foreground">{type === 'Natation' ? 'm' : 'km'}</span>
      <span aria-hidden className="absolute left-0 top-[8.25rem] w-6 text-right text-[9px] leading-3 text-muted-foreground">min</span>
      <div className="relative h-36" style={{ touchAction: 'pan-y' }} onPointerMove={scrub}>
        {data.map((d, i) => {
          const active = d.session.id === selected;
          const shown = active || room(i);
          const { duration, distance } = d.bars;
          const low = Math.min(duration, distance), high = Math.max(duration, distance);
          const tone = gainTone(d.gain);
          const text = `whitespace-nowrap tabular-nums text-[9px] leading-3 ${active ? 'font-bold text-foreground' : ''}`;
          return (
            <button key={d.session.id} type="button" onClick={() => onSelect(d.session.id)} aria-pressed={active}
              aria-label={`${shortDate(d.session.date)} : ${distanceOf(d)} en ${formatHours(d.session.durationMinutes)}, ${gainText(d, type)}`}
              className={`absolute top-0 -ml-3 flex w-6 flex-col items-center ${active ? 'z-10' : 'opacity-70'}`} style={{ left: `${x(i)}%` }}>
              <span className="relative block h-32 w-full">
                <span className="absolute bottom-0 left-1/2 h-full -translate-x-1/2" style={{ width: `${width * 12.5}%` }}>
                  {d.usual === null
                    ? <span className="absolute bottom-0 left-[19%] w-[62%] rounded-t-[3px] bg-muted-foreground/45" style={{ height: `${height(duration)}%` }} />
                    : (
                      <>
                        <span data-testid="barre-duree" className="absolute bottom-0 left-0 w-[62%] rounded-t-[3px] bg-foreground/80" style={{ height: `${height(duration)}%` }} />
                        <span data-testid="barre-distance" className="absolute bottom-0 right-0 w-[62%] rounded-t-[3px] bg-accent-blue/65" style={{ height: `${height(distance)}%` }} />
                        {!!d.gain && (
                          <span data-testid={d.gain > 0 ? 'plus-vite' : 'moins-vite'} className={`absolute w-[62%] rounded-[3px] ${d.gain > 0 ? 'right-0' : 'left-0'}`}
                            style={{ bottom: `${height(low)}%`, height: `max(${height(high) - height(low)}%, 2px)`, background: `hsl(var(${tone}))` }} />
                        )}
                      </>
                    )}
                </span>
                {shown && <span className={`absolute left-1/2 -translate-x-1/2 text-foreground ${text}`} style={{ bottom: `calc(${height(high)}% + 2px)` }}>{distanceOf(d).replace(/ k?m$/, '')}</span>}
              </span>
              <span className={`mt-1 h-3 ${text} ${active ? '' : 'text-muted-foreground'}`}>{shown && Math.round(d.session.durationMinutes)}</span>
            </button>
          );
        })}
      </div>
      <p aria-hidden className="mt-1 flex h-4 justify-between text-[10px] text-muted-foreground">
        <span>{shortDate(data[0].session.date)}</span>{data.length > 1 && <span>{shortDate(data[data.length - 1].session.date)}</span>}
      </p>
    </div>
  );
};

export default DistanceDurationChart;
