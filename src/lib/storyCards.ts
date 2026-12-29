// Contenu des autocollants à coller sur une photo de story (PNG sans fond). Calculs purs :
// le dessin est dans storyDraw.ts, l'écran dans ShareScreen.tsx.
// Un modèle qui n'a rien à montrer n'est pas proposé (décision de Lisa du 29/12/2026).
import { DEFAULT_APP_DATA, type AppData, type SessionLog, type SetLog } from './types';
import { formatCardioDuration, formatSessionDuration } from './cardio';
import { formatLoad } from './formatLoad';
import { muscleVolume, sessionMuscles, type Muscle } from './muscles';
import { countSeries, sessionMethodOf } from './seriesCount';
import { machineLabel } from './sessionCardio';
import { sessionShareCard, type SessionShareInput } from './sessionShareCard';
import type { ShareCardData } from './shareCard';
import { addDays } from './statsPage';

export type MuscleSets = Partial<Record<Muscle, number>>;
export interface Stat { label: string; value: string }
export interface StoryRecord { name: string; label: string }

export type StoryCard =
  | { kind: 'muscles'; name: string; title: string; muscles: MuscleSets; stats: Stat[] }
  | { kind: 'seance'; name: string; title: string; muscles: MuscleSets; lines: { count: string; name: string }[] }
  | { kind: 'chiffres'; name: string; stats: Stat[] }
  | { kind: 'record'; name: string; records: StoryRecord[] }
  | { kind: 'semaine'; name: string; muscles: MuscleSets; days: { letter: string; done: boolean }[]; total: number; current: boolean }
  | { kind: 'annee'; name: string; year: number; days: string[]; total: number }
  | { kind: 'neon'; name: string; data: ShareCardData };

export interface StoryInput extends SessionShareInput {
  cardioSessions?: AppData['cardioSessions'];
  muscleChoices?: AppData['muscleChoices'];
  /** Aujourd'hui (AAAA-MM-JJ) : une séance ancienne ne dit pas « ces 7 derniers jours ». */
  today: string;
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
  // Un footing compte comme un jour d'entraînement.
  const trained = [...sessions, ...(input.cardioSessions ?? [])].map(s => s.date);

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

  const week = Array.from({ length: 7 }, (_, i) => addDays(session.date, i - 6));
  cards.push({
    kind: 'semaine', name: 'Semaine',
    muscles: muscleVolume(data, session.date, 7).sets,
    days: week.map(d => ({
      letter: 'DLMMJVS'[new Date(`${d}T00:00:00Z`).getUTCDay()],
      done: trained.includes(d),
    })),
    total: trained.filter(d => d >= week[0] && d <= week[6]).length,
    current: session.date === input.today,
  });

  const year = session.date.slice(0, 4);
  const inYear = trained.filter(d => d.startsWith(`${year}-`));
  cards.push({ kind: 'annee', name: 'Année', year: Number(year), days: [...new Set(inYear)].sort(), total: inYear.length });

  cards.push({ kind: 'neon', name: 'Néon', data: base });
  return cards;
}

/** Position d'un jour dans la grille de l'année : colonne = semaine, ligne = jour (0 = lundi). */
export function yearCell(date: string): { col: number; row: number } {
  const day = Date.parse(`${date}T00:00:00Z`);
  const first = Date.UTC(Number(date.slice(0, 4)), 0, 1);
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const n = Math.round((day - first) / 86_400_000) + offset;
  return { col: Math.floor(n / 7), row: n % 7 };
}
