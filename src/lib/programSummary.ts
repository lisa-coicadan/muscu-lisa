import { WorkoutType } from './types';
import { getWeekSets } from './531';
import { getClusterConfig, getMiniSeriesWeight } from './cluster';
import { getEmomConfig, getEmomWeight } from './emom';
import { formatWeightDisplay, splitEquipmentVariant } from './exerciseNormalize';

// Le détail des programmes (5/3/1, Cluster, EMOM) configurés sur un mouvement, tel qu'il est
// montré dans son historique. Lecture seule : rien n'est calculé autrement qu'en séance.

export interface ProgramBlock {
  load: string;
  reps: string;
  percent: string;
}

export interface ProgramRow {
  label: string;
  /** 5/3/1 : un bloc par série. */
  blocks?: ProgramBlock[];
  /** Cluster / EMOM : une entrée par information, pour qu'aucune ne soit coupée en deux. */
  values?: string[];
  /** La semaine 5/3/1 où elle en est. */
  current?: boolean;
}

export interface ProgramSummary {
  key: string;
  title: string;
  workoutName: string;
  exerciseName: string;
  /** « 100 kg », mis en évidence dans l'en-tête de la carte. */
  trainingMax: string;
  facts: string[];
  rows: ProgramRow[];
}

interface Options {
  /** Semaines choisies dans la séance en cours, par exercice. */
  weekByExerciseId?: Record<string, number>;
  /** Types de séance dont la prochaine séance est un deload en attente. */
  deloadTypeIds?: string[];
}

const weekName = (week: number) => (week === 4 ? 'Deload' : `Semaine ${week}`);
const percent = (fraction: number) => `${Math.round(fraction * 1000) / 10} %`;
const rest = (seconds: number) => {
  if (seconds < 60) return `${seconds} s`;
  const remainder = seconds % 60;
  return remainder ? `${Math.floor(seconds / 60)} min ${remainder}` : `${seconds / 60} min`;
};

export function summarizePrograms(workoutTypes: WorkoutType[], base: string, options: Options = {}): ProgramSummary[] {
  return workoutTypes.flatMap(type => type.exercises.flatMap((ex): ProgramSummary[] => {
    const method = ex.method;
    if (!method || splitEquipmentVariant(ex.name).base !== base) return [];
    const load = (weight: number) => formatWeightDisplay(weight, ex.name);
    const common = { key: `${type.id}:${ex.id}`, workoutName: type.name, exerciseName: ex.name, trainingMax: `${method.trainingMax} kg` };

    if (method.type === '531') {
      const week = options.weekByExerciseId?.[ex.id]
        ?? (options.deloadTypeIds?.includes(type.id) ? 4 : method.currentWeek);
      return [{
        ...common,
        title: `5/3/1 · Cycle ${method.currentCycle} · ${weekName(week)}`,
        facts: [`+${method.increment ?? 2.5} kg à chaque nouveau cycle`],
        rows: [1, 2, 3, 4].map(w => ({
          label: weekName(w),
          blocks: getWeekSets(method.trainingMax, w).map(s => ({ load: load(s.weight), reps: s.reps, percent: percent(s.percentage) })),
          current: w === week,
        })),
      }];
    }

    if (method.type === 'cluster') {
      const config = getClusterConfig(method);
      return [{
        ...common,
        title: `Cluster · ${config.numSeries} séries de ${config.miniSeries.length} mini-séries`,
        facts: [`Repos : ${rest(config.restMiniSeries)} entre mini-séries, ${rest(config.restSeries)} entre séries`],
        rows: config.miniSeries.map((mini, i) => ({
          label: `Mini-série ${i + 1}`,
          values: [`${load(getMiniSeriesWeight(method.trainingMax, mini.percentage))} × ${mini.reps}`, `${percent(mini.percentage)} du TM`],
        })),
      }];
    }

    const config = getEmomConfig(method);
    return [{
      ...common,
      title: `EMOM · ${config.durationMinutes} min`,
      facts: [],
      rows: [{
        label: 'Chaque min',
        values: [`${load(getEmomWeight(method.trainingMax, config.percentage))} × ${config.repsPerMinute}`, `${percent(config.percentage)} du TM`],
      }],
    }];
  }));
}
