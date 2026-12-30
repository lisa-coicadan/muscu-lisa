import { useState } from 'react';
import { monthsCard, yearCard } from '@/lib/storyCards';
import type { YearDays } from '@/lib/yearView';
import { ShareImages } from './ShareScreen';

interface YearShareProps { year: number; days: YearDays; female: boolean; onClose: () => void }

/** Partager l'année : la bande, puis les 12 mois. */
const YearShare = ({ year, days, female, onClose }: YearShareProps) => {
  const [cards] = useState(() => [yearCard(year, days), monthsCard(year, days)]);
  return <ShareImages cards={cards} female={female} accent="189 94% 55%" filename={`annee-${year}.png`} label="Partager mon année" onClose={onClose} />;
};

export default YearShare;
