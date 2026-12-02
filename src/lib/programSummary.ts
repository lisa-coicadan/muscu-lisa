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

/**
 * Un cycle 5/3/1 (4 semaines). L'app ne garde pas le Training Max de chaque cycle passé :
 * ceux d'avant sont recalculés en retirant l'incrément par cycle, ceux d'après en l'ajoutant.
 * Ce sont donc des estimations (une baisse ou un changement manuel du TM n'y apparaît pas).
 */
export interface ProgramCycle {
  number: number;
  status: 'past' | 'current' | 'future';
  /** « 97.5 kg », écrit comme les charges de la carte */
  trainingMax: string;
  rows: ProgramRow[];
}

/** Combien de cycles à venir sont montrés. */
export const FUTURE_CYCLES_SHOWN = 3;

export interface ProgramSummary {
  key: string;
  title: string;
  workoutName: string;
  exerciseName: string;
  /** « 100 kg », mis en évidence dans l'en-tête de la carte. */
  trainingMax: string;
  facts: string[];
  rows: ProgramRow[];
  /** 5/3/1 seulement : tous les cycles passés, le cycle en cours et les suivants. */
  cycles?: ProgramCycle[];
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
      const increment = method.increment ?? 2.5;
      const cycleRows = (trainingMax: number, currentWeek?: number): ProgramRow[] => [1, 2, 3, 4].map(w => ({
        label: weekName(w),
        blocks: getWeekSets(trainingMax, w).map(s => ({ load: load(s.weight), reps: s.reps, percent: percent(s.percentage) })),
        current: w === currentWeek,
      }));
      const cycles: ProgramCycle[] = [];
      for (let n = 1; n <= method.currentCycle + FUTURE_CYCLES_SHOWN; n++) {
        const trainingMax = Math.round((method.trainingMax + (n - method.currentCycle) * increment) * 100) / 100;
        if (trainingMax <= 0) continue;
        const status = n < method.currentCycle ? 'past' : n === method.currentCycle ? 'current' : 'future';
        cycles.push({
          number: n,
          status,
          trainingMax: `${trainingMax} kg`,
          rows: status === 'current' ? cycleRows(method.trainingMax, week) : cycleRows(trainingMax),
        });
      }
      return [{
        ...common,
        title: `5/3/1 · Cycle ${method.currentCycle} · ${weekName(week)}`,
        facts: [`+${increment} kg à chaque nouveau cycle`],
        rows: cycleRows(method.trainingMax, week),
        cycles,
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
