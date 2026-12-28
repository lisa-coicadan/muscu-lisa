import type { UsualPace } from '@/lib/cardioUsual';
import type { CardioActivityType } from '@/lib/types';
import { formatCardioDistance } from '@/lib/cardio';

/** Une seule décimale : « 8,2 km » ; la natation reste en mètres. */
export const shortDistance = (km: number, type: CardioActivityType) => formatCardioDistance(type === 'Natation' ? km : Math.round(km * 10) / 10, type);

/** Variable de couleur : vert = plus vite, orange = moins vite, gris = pas encore comparable, bleu = pareil. */
export const gainTone = (gain: number | null) =>
  (gain === null ? '--muted-foreground' : gain > 0 ? '--success' : gain < 0 ? '--warning' : '--accent-blue');

export const gainText = ({ gain }: Pick<UsualPace, 'gain'>, type: CardioActivityType | null) => {
  if (gain === null) return 'pas encore comparable';
  if (gain === 0) return 'même allure que la moyenne';
  const s = Math.abs(gain);
  const time = s < 60 ? `${s} s` : `${Math.floor(s / 60)}min${String(s % 60).padStart(2, '0')}`;
  return `${time}/${type === 'Natation' ? '100 m' : 'km'} ${gain > 0 ? 'plus' : 'moins'} vite que la moyenne`;
};
