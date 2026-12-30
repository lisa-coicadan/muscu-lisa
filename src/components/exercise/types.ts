import { ExerciseEquipment } from '@/lib/types';
import type { LevelEquipment } from '@/lib/strengthStandards';

// Marque les séries de la séance en cours (liveSession) qui ne sont pas encore dans
// data.sessions : l'éditeur rétroactif d'équipement / unilatéral ne peut pas les corriger.
export const LIVE_SESSION_ID = '__live__';

export interface HistoryEntry {
  date: string;
  weight: number;
  reps: number;
  // 1RM estimé via computeBodyweightAdjustedE1RM (voir ExerciseHistory).
  e1rm: number;
  /** Matériel et charge qui comptent pour le niveau (setLevelPerf) ; absents : série sans niveau. */
  levelEquipment?: LevelEquipment;
  levelValue?: number;
  // Tonnage de la série (charge × reps, poids de corps et unilatéral compris, voir computeSetTonnage).
  tonnage: number;
  exerciseId: string;
  // RPE noté pour cet exercice ce jour-là (absent si non noté).
  difficulty?: number;
  sessionId: string;
  setIndex: number;
  // Bloc EMOM ou série de Cluster, pour compter les séries (seriesCount.ts).
  block?: string;
  equipment?: ExerciseEquipment;
  unilateral?: boolean;
  /** « Autre machine », « Autre poulie »… ; absent quand la charge ne dépend pas de la machine. */
  machineLabel?: string;
  // Autre machine que d'habitude : visible à part, jamais dans le record ni la courbe habituelle.
  otherMachine?: boolean;
  otherMachineGroup?: string;
  /** 1, 2… quand il y a plusieurs autres machines. */
  machineNumber?: number;
  /** Série normale et réussie : sa charge dit de quelle machine il s'agit. */
  ordinary?: boolean;
  isWarmup?: boolean;
  /** Série au temps : `reps` est en secondes. */
  timed?: boolean;
  // Tentative ratée : visible dans la liste, jamais un record ni un point de courbe.
  failed?: boolean;
  dropSetStage?: number;
  methodType?: '531' | 'cluster' | 'emom';
  // Série faite en 5/3/1 (même en mode Simple, où methodType est masqué) : son volume est imposé par le cycle, donc pas de tonnage.
  in531?: boolean;
  supersetGroupId?: string;
}

export interface VariantGroup {
  label: string | null; // null = pas d'équipement précisé
  /** Reste le même quand une « Autre machine » devient « Autre machine 1 ». */
  key?: string;
  history: HistoryEntry[];
}
