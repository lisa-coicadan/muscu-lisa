// Contenu des autocollants à coller sur une photo de story (PNG sans fond). Calculs purs :
// le dessin est dans storyDraw.ts, l'écran dans ShareScreen.tsx.
// Un modèle qui n'a rien à montrer n'est pas proposé (décision de Lisa du 29/12/2026).
import { DEFAULT_APP_DATA, type AppData, type CardioSession, type SessionLog, type SetLog } from './types';
import { calculatePaceMinPerKm, cardioHasPace, formatCardioDistance, formatCardioDuration, formatPaceFor, formatSessionDuration } from './cardio';
import { formatLoad } from './formatLoad';
import { muscleVolume, sessionMuscles, type Muscle } from './muscles';
import { countSeries, sessionMethodOf } from './seriesCount';
import { cardioGoalDates, machineLabel } from './sessionCardio';
import { sessionShareCard, type SessionShareInput } from './sessionShareCard';
import type { ShareCardData } from './shareCard';
import { addDays } from './statsPage';
import { yearDays, yearTotals, type YearDays } from './yearView';

export type MuscleSets = Partial<Record<Muscle, number>>;
export interface Stat { label: string; value: string }
export interface StoryRecord { name: string; label: string }

export type StoryCard =
  | { kind: 'muscles'; name: string; title: string; muscles: MuscleSets; stats: Stat[] }
  | { kind: 'cardio'; name: string; title: string; emoji: string; stats: Stat[] }
  | { kind: 'seance'; name: string; title: string; muscles: MuscleSets; lines: { count: string; name: string }[] }
  | { kind: 'chiffres'; name: string; stats: Stat[] }
  | { kind: 'record'; name: string; records: StoryRecord[] }
  | { kind: 'niveau'; name: string; exercise: string; equipment: string | null; series: string; /** `null` : exercice sans niveau. */ level: { name: string; estimated: boolean; /** 0 (Novice) à 4 (Élite). */ rank: number; /** Triplet HSL. */ color: string } | null }
  | { kind: 'semaine'; name: string; muscles: MuscleSets; days: { letter: string; done: boolean }[]; total: number; current: boolean }
  | { kind: 'annee'; name: string; year: number; days: string[]; total: number; marks: YearDays }
  | { kind: 'mois'; name: string; year: number; strength: number; cardio: number; total: number; marks: YearDays }
  | { kind: 'neon'; name: string; data: ShareCardData };

export interface StoryInput extends SessionShareInput {
  cardioSessions?: AppData['cardioSessions'];
  muscleChoices?: AppData['muscleChoices'];
  /** Aujourd'hui (AAAA-MM-JJ) : une séance ancienne ne dit pas « ces 7 derniers jours ». */
  today: string;
  /** L'ancienne image à fond noir : gardée sur Muscu DEV seulement (Lisa, 29/12/2026). */
  neon?: boolean;
}

const hasMuscles = (m: MuscleSets) => Object.values(m).some(n => (n ?? 0) > 0);
const worked = (s: SetLog) => s.completed && !s.isWarmup;

export function storyCards(input: StoryInput): StoryCard[] {
  const { session } = input;
  const base = sessionShareCard(input);
  // La séance qu'on vient de finir n'est pas encore dans la liste.
  const sessions = [...input.sessions.filter(s => s.id !== session.id), session];
  const data: AppData = {
    ...DEFAULT_APP_DATA, sessions, workoutTypes: input.workoutTypes, muscleChoices: input.muscleChoices,
  };

  const muscles: MuscleSets = sessionMuscles(session, data);
  const duration: Stat = { label: 'Durée', value: formatSessionDuration(base.minutes) };
  const tonnage: Stat = { label: 'Tonnage', value: `${formatLoad(base.tonnage)} kg` };
  const series: Stat = { label: base.sets > 1 ? 'Séries' : 'Série', value: String(base.sets) };
  const effort = [...(base.minutes > 0 ? [duration] : []), ...(base.tonnage > 0 ? [tonnage] : [])];
  const cards: StoryCard[] = [];

  if (hasMuscles(muscles)) cards.push({ kind: 'muscles', name: 'Muscles', title: base.title, muscles, stats: [...effort, series] });

  const methodOf = sessionMethodOf(input.workoutTypes, session.methodSettings);
  const exercises = [...new Set(session.sets.filter(worked).map(s => s.exerciseName))];
  const lines = [
    ...exercises.map(name => ({ name, count: `${countSeries(session.sets, methodOf, s => s.completed && s.exerciseName === name)}×` })),
    ...(session.cardio ?? []).map(c => ({ name: `${machineLabel(c)}, ${formatCardioDuration(c.durationMinutes)}`, count: '' })),
  ];
  if (lines.length) cards.push({ kind: 'seance', name: 'Séance', title: base.title, muscles, lines });

  // Même règle que l'image néon et le récap ; jamais en mode Simple (shareCard.ts).
  const records: StoryRecord[] = base.records.map(({ name, label }) => ({ name, label }));
  cards.push({
    kind: 'chiffres', name: 'Chiffres',
    stats: [...effort, records.length ? { label: records.length > 1 ? 'Records' : 'Record', value: `${records.length} 🏆` } : series],
  });
  if (records.length) cards.push({ kind: 'record', name: records.length > 1 ? 'Records' : 'Record', records });

  cards.push(weekCard({ ...data, cardioSessions: input.cardioSessions }, session.date, input.today));

  const year = Number(session.date.slice(0, 4));
  cards.push(yearCard(year, yearDays({ sessions, cardioSessions: input.cardioSessions }, year, input.today, input.simple)));

  if (input.neon) cards.push({ kind: 'neon', name: 'Néon', data: base });
  return cards;
}

/** Les 7 jours qui finissent par cette séance, muscu et cardio. */
const weekCard = (data: AppData, date: string, today: string): Extract<StoryCard, { kind: 'semaine' }> => {
  // Un footing compte comme un jour d'entraînement.
  const trained = [...data.sessions, ...(data.cardioSessions ?? [])].map(s => s.date);
  const week = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  return {
    kind: 'semaine', name: 'Semaine',
    muscles: muscleVolume(data, date, 7).sets,
    days: week.map(d => ({
      letter: 'DLMMJVS'[new Date(`${d}T00:00:00Z`).getUTCDay()],
      done: trained.includes(d),
    })),
    // Même compte que l'année et l'objectif du mois : un long cardio de fin de séance compte aussi.
    total: [...data.sessions.map(s => s.date), ...cardioGoalDates(data)].filter(d => d >= week[0] && d <= week[6]).length,
    current: date === today,
  };
};

const CARDIO_EMOJI: Partial<Record<CardioSession['activityType'], string>> = { 'Course à pied': '🏃', Natation: '🏊', Vélo: '🚴', Hyrox: '🔥' };

/** Les images d'une séance de cardio : la séance, ses chiffres en grand, la semaine et l'année. Jamais la note. */
export function cardioStoryCards(cardio: CardioSession, data: AppData, today: string, simple: boolean): StoryCard[] {
  const pace = cardioHasPace(cardio.activityType) ? calculatePaceMinPerKm(cardio.durationMinutes, cardio.distanceKm) : null;
  const title = cardio.activityType === 'Autre' ? cardio.customActivityLabel || 'Cardio' : cardio.activityType;
  const stats: Stat[] = [
    ...(cardio.distanceKm !== undefined ? [{ label: 'Distance', value: formatCardioDistance(cardio.distanceKm, cardio.activityType) }] : []),
    { label: 'Durée', value: formatCardioDuration(cardio.durationMinutes) },
    ...(pace !== null ? [{ label: 'Allure', value: formatPaceFor(pace, cardio.activityType) }] : []),
  ];
  const year = Number(cardio.date.slice(0, 4));
  return [
    { kind: 'cardio', name: 'Séance', title, emoji: CARDIO_EMOJI[cardio.activityType] ?? '💪', stats },
    { kind: 'chiffres', name: 'Chiffres', stats },
    weekCard(data, cardio.date, today),
    yearCard(year, yearDays({ sessions: data.sessions, cardioSessions: data.cardioSessions }, year, today, simple)),
  ];
}

/** L'image « Année », la même depuis une séance et depuis « Mon année ». */
export const yearCard = (year: number, marks: YearDays): Extract<StoryCard, { kind: 'annee' }> => ({
  kind: 'annee', name: 'Année', year, marks,
  days: Object.keys(marks).filter(d => marks[d].strength || marks[d].cardio).sort(),
  total: yearTotals(marks).total,
});

/** La même année en 12 petits mois, comme le plein écran de « Mon année ». */
export const monthsCard = (year: number, marks: YearDays): Extract<StoryCard, { kind: 'mois' }> => {
  const { strength, cardio, total } = yearTotals(marks);
  return { kind: 'mois', name: '12 mois', year, marks, strength, cardio, total };
};

export { yearCell } from './yearView';
