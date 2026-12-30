import { AppData, BodyWeightLog, EQUIPMENT_LABELS, Gender, Exercise, SessionLog, SetLog } from './types';
import { detectEquipmentFromName, resolveSetVariant, splitEquipmentVariant } from './exerciseNormalize';
import { equipmentInDoubt, equipmentKind, suggestEquipment } from './equipment';
import { computeBodyweightAdjustedE1RM, latestBodyWeightLog, resolveBodyWeightAtDate } from './tonnage';

// Static reference data supplied by Lisa (records_et_standards_complet.xlsx, generated
// from public sources — FFForce / StreetLiftings.fr). No backend: this is bundled with
// the app like any other constant, compared locally against her own bodyweight/gender
// (src/lib/types.ts AppData.gender), nothing leaves the device.

// Movement keys match the canonical `base` names produced by
// src/lib/exerciseNormalize.ts's splitEquipmentVariant — only the barbell/no-equipment
// variant is compared (machine/assisted variants have different load characteristics).
export type StandardMovement = 'Squat' | 'Développé couché' | 'Soulevé de terre' | 'Tractions lestées' | 'Dips lestés' | 'Muscle up';

export const STANDARD_MOVEMENTS: StandardMovement[] = [
  'Squat', 'Développé couché', 'Soulevé de terre', 'Tractions lestées', 'Dips lestés', 'Muscle up',
];

export type ForceEligibleMovement = StandardMovement;

export const FORCE_ELIGIBLE_MOVEMENTS: ForceEligibleMovement[] = STANDARD_MOVEMENTS;

// Unconditional on the 6 eligible movements — no manual Force/Hypertrophie toggle anymore
// (removed: it was too easy to forget when creating an exercise, and the features it gated
// are low-cost to show even to someone training these movements purely for hypertrophy).
// `trainingFocus`/`method` stay in the signature only so existing call sites (tests included)
// that still pass them keep compiling; the values themselves are no longer read.
export function isForceFocusExercise(ex: Pick<Exercise, 'name' | 'trainingFocus' | 'method'>): boolean {
  return FORCE_ELIGIBLE_MOVEMENTS.includes(splitEquipmentVariant(ex.name).base as ForceEligibleMovement);
}

/** RPE noté série par série : seulement pour les exercices cochés « à suivre » (Lisa, 08/12/2026). */
export function ratesEachSet(name: string, selected: string[] | undefined): boolean {
  return !!selected?.includes(splitEquipmentVariant(name).base);
}

export interface FranceRecordRow {
  gender: Gender;
  categoryLabel: string;
  // Powerlifting-style weight class: 'under' means bodyweight <= boundKg qualifies,
  // 'over' means bodyweight > boundKg qualifies (open/unbounded top class).
  direction: 'under' | 'over';
  boundKg: number;
  movement: StandardMovement;
  recordKg: number;
  holder: string;
  year: number;
  source: string;
}

// Colonnes « France » relevées le 08/12/2026. Squat / développé couché / soulevé de terre :
// meilleures performances brutes d'athlètes français (powerlifting.fr, pas la liste homologuée
// FFForce), affichées « Record de France » comme le reste.
// Tractions / dips / muscle-up : StreetLiftings.fr, charge ajoutée.
export const FRANCE_RECORDS: FranceRecordRow[] = [
  // Femmes
  { gender: 'F', categoryLabel: '-43 kg', direction: 'under', boundKg: 43, movement: 'Squat', recordKg: 122.5, holder: 'Tiffany Chapon', year: 2021, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-43 kg', direction: 'under', boundKg: 43, movement: 'Développé couché', recordKg: 70, holder: 'Tiffany Chapon', year: 2021, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-43 kg', direction: 'under', boundKg: 43, movement: 'Soulevé de terre', recordKg: 146.5, holder: 'Tiffany Chapon', year: 2021, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-47 kg', direction: 'under', boundKg: 47, movement: 'Squat', recordKg: 170.5, holder: 'Tiffany Chapon', year: 2026, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-47 kg', direction: 'under', boundKg: 47, movement: 'Développé couché', recordKg: 107.5, holder: 'Tiffany Chapon', year: 2026, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-47 kg', direction: 'under', boundKg: 47, movement: 'Soulevé de terre', recordKg: 177.5, holder: 'Tiffany Chapon', year: 2026, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-52 kg', direction: 'under', boundKg: 52, movement: 'Squat', recordKg: 172, holder: 'Tiffany Chapon', year: 2025, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-52 kg', direction: 'under', boundKg: 52, movement: 'Développé couché', recordKg: 107.5, holder: 'Tiffany Chapon', year: 2025, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-52 kg', direction: 'under', boundKg: 52, movement: 'Soulevé de terre', recordKg: 200, holder: 'Noémie Allabert', year: 2023, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-57 kg', direction: 'under', boundKg: 57, movement: 'Squat', recordKg: 188, holder: 'Jade Jacob', year: 2024, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-57 kg', direction: 'under', boundKg: 57, movement: 'Développé couché', recordKg: 112.5, holder: 'Marie Boyer', year: 2026, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-57 kg', direction: 'under', boundKg: 57, movement: 'Soulevé de terre', recordKg: 231.5, holder: 'Jade Jacob', year: 2024, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-63 kg', direction: 'under', boundKg: 63, movement: 'Squat', recordKg: 214.5, holder: 'Prescillia Bavoil', year: 2025, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-63 kg', direction: 'under', boundKg: 63, movement: 'Développé couché', recordKg: 122, holder: 'Prescillia Bavoil', year: 2025, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-63 kg', direction: 'under', boundKg: 63, movement: 'Soulevé de terre', recordKg: 232, holder: 'Jade Jacob', year: 2024, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-69 kg', direction: 'under', boundKg: 69, movement: 'Squat', recordKg: 225, holder: 'Prescillia Bavoil', year: 2024, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-69 kg', direction: 'under', boundKg: 69, movement: 'Développé couché', recordKg: 125, holder: 'Prescillia Bavoil', year: 2024, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-69 kg', direction: 'under', boundKg: 69, movement: 'Soulevé de terre', recordKg: 237.5, holder: 'Clara Peyraud', year: 2023, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-76 kg', direction: 'under', boundKg: 76, movement: 'Squat', recordKg: 202.5, holder: 'Laura Mautalen', year: 2026, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-76 kg', direction: 'under', boundKg: 76, movement: 'Développé couché', recordKg: 150.5, holder: 'Laura Mautalen', year: 2026, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-76 kg', direction: 'under', boundKg: 76, movement: 'Soulevé de terre', recordKg: 250, holder: 'Laura Mautalen', year: 2026, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-84 kg', direction: 'under', boundKg: 84, movement: 'Squat', recordKg: 215, holder: 'Kelly Millecamps', year: 2022, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-84 kg', direction: 'under', boundKg: 84, movement: 'Développé couché', recordKg: 135, holder: 'Emilie Mouchet', year: 2025, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-84 kg', direction: 'under', boundKg: 84, movement: 'Soulevé de terre', recordKg: 225, holder: 'Barbara Neau', year: 2026, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '+84 kg', direction: 'over', boundKg: 84, movement: 'Squat', recordKg: 252.5, holder: 'Amélie Mierger', year: 2022, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '+84 kg', direction: 'over', boundKg: 84, movement: 'Développé couché', recordKg: 167.5, holder: 'Amélie Mierger', year: 2023, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '+84 kg', direction: 'over', boundKg: 84, movement: 'Soulevé de terre', recordKg: 242.5, holder: 'Amélie Mierger', year: 2026, source: 'powerlifting.fr' },
  { gender: 'F', categoryLabel: '-52 kg', direction: 'under', boundKg: 52, movement: 'Tractions lestées', recordKg: 44, holder: 'Céline Chatelain', year: 2024, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '-52 kg', direction: 'under', boundKg: 52, movement: 'Dips lestés', recordKg: 67.5, holder: 'Ludivine Compain', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '-52 kg', direction: 'under', boundKg: 52, movement: 'Muscle up', recordKg: 20, holder: 'Ludivine Compain', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '-57 kg', direction: 'under', boundKg: 57, movement: 'Tractions lestées', recordKg: 55, holder: 'Lylia Ammour', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '-57 kg', direction: 'under', boundKg: 57, movement: 'Dips lestés', recordKg: 82.5, holder: 'Julie Brion', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '-57 kg', direction: 'under', boundKg: 57, movement: 'Muscle up', recordKg: 27.5, holder: 'Lylia Ammour', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '-63 kg', direction: 'under', boundKg: 63, movement: 'Tractions lestées', recordKg: 45, holder: 'Lylia Ammour', year: 2024, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '-63 kg', direction: 'under', boundKg: 63, movement: 'Dips lestés', recordKg: 72.5, holder: 'Maëlle Vioulac', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '-63 kg', direction: 'under', boundKg: 63, movement: 'Muscle up', recordKg: 20.25, holder: 'Elina Illouz', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '-70 kg', direction: 'under', boundKg: 70, movement: 'Tractions lestées', recordKg: 55, holder: 'Florence Wong', year: 2025, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '-70 kg', direction: 'under', boundKg: 70, movement: 'Dips lestés', recordKg: 80.75, holder: 'Guilhemette de Malleray', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '-70 kg', direction: 'under', boundKg: 70, movement: 'Muscle up', recordKg: 20, holder: 'Axelle Ditacroute', year: 2024, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '+70 kg', direction: 'over', boundKg: 70, movement: 'Tractions lestées', recordKg: 35, holder: 'Eliza Puech', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '+70 kg', direction: 'over', boundKg: 70, movement: 'Dips lestés', recordKg: 71.25, holder: 'Dorène Iliev', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'F', categoryLabel: '+70 kg', direction: 'over', boundKg: 70, movement: 'Muscle up', recordKg: 15, holder: 'Eliza Puech', year: 2026, source: 'StreetLiftings.fr' },
  // Hommes
  { gender: 'H', categoryLabel: '-53 kg', direction: 'under', boundKg: 53, movement: 'Squat', recordKg: 172.5, holder: 'Philippe Phy', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-53 kg', direction: 'under', boundKg: 53, movement: 'Développé couché', recordKg: 110, holder: 'Killian Valette', year: 2024, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-53 kg', direction: 'under', boundKg: 53, movement: 'Soulevé de terre', recordKg: 246.5, holder: 'Allan Duong Dinh Hy', year: 2024, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-59 kg', direction: 'under', boundKg: 59, movement: 'Squat', recordKg: 240.5, holder: 'Antoine Garcia', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-59 kg', direction: 'under', boundKg: 59, movement: 'Développé couché', recordKg: 146, holder: 'Valentin Dupuy-Noel', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-59 kg', direction: 'under', boundKg: 59, movement: 'Soulevé de terre', recordKg: 286.5, holder: 'Allan Duong Dinh Hy', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-66 kg', direction: 'under', boundKg: 66, movement: 'Squat', recordKg: 258.5, holder: 'Sacha Cialdella', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-66 kg', direction: 'under', boundKg: 66, movement: 'Développé couché', recordKg: 178, holder: 'Panagiotis Tarinidis', year: 2024, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-66 kg', direction: 'under', boundKg: 66, movement: 'Soulevé de terre', recordKg: 308, holder: 'Quentin Burban', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-74 kg', direction: 'under', boundKg: 74, movement: 'Squat', recordKg: 312.5, holder: 'Balthazar Bertrand', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-74 kg', direction: 'under', boundKg: 74, movement: 'Développé couché', recordKg: 210.5, holder: 'Adrien Poinson', year: 2015, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-74 kg', direction: 'under', boundKg: 74, movement: 'Soulevé de terre', recordKg: 335, holder: 'Nabil Lahlou', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-83 kg', direction: 'under', boundKg: 83, movement: 'Squat', recordKg: 305, holder: 'Vichet Duong', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-83 kg', direction: 'under', boundKg: 83, movement: 'Développé couché', recordKg: 220, holder: 'Mehdi Sahari', year: 2022, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-83 kg', direction: 'under', boundKg: 83, movement: 'Soulevé de terre', recordKg: 345, holder: 'Yanis Bouchou', year: 2023, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-93 kg', direction: 'under', boundKg: 93, movement: 'Squat', recordKg: 315.5, holder: 'Richmond Baiden', year: 2025, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-93 kg', direction: 'under', boundKg: 93, movement: 'Développé couché', recordKg: 237.5, holder: 'Léo Ottinger', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-93 kg', direction: 'under', boundKg: 93, movement: 'Soulevé de terre', recordKg: 370, holder: 'Quentin Fébrissy', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-105 kg', direction: 'under', boundKg: 105, movement: 'Squat', recordKg: 340.5, holder: 'Corentin Clément', year: 2025, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-105 kg', direction: 'under', boundKg: 105, movement: 'Développé couché', recordKg: 247.5, holder: 'Léo Ottinger', year: 2025, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-105 kg', direction: 'under', boundKg: 105, movement: 'Soulevé de terre', recordKg: 375.5, holder: 'Eliam Tchandeu Noundou', year: 2025, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-120 kg', direction: 'under', boundKg: 120, movement: 'Squat', recordKg: 345, holder: 'Benjy Vincent', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-120 kg', direction: 'under', boundKg: 120, movement: 'Développé couché', recordKg: 247.5, holder: 'Henry Claude Gilles', year: 2025, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-120 kg', direction: 'under', boundKg: 120, movement: 'Soulevé de terre', recordKg: 387.5, holder: 'Antoine de Rohden', year: 2026, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '+120 kg', direction: 'over', boundKg: 120, movement: 'Squat', recordKg: 385, holder: 'Stanley Odin', year: 2024, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '+120 kg', direction: 'over', boundKg: 120, movement: 'Développé couché', recordKg: 263, holder: 'Romuald Massé', year: 2022, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '+120 kg', direction: 'over', boundKg: 120, movement: 'Soulevé de terre', recordKg: 385, holder: 'Stanley Odin', year: 2023, source: 'powerlifting.fr' },
  { gender: 'H', categoryLabel: '-66 kg', direction: 'under', boundKg: 66, movement: 'Tractions lestées', recordKg: 95, holder: 'Florent Geschlecht', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-66 kg', direction: 'under', boundKg: 66, movement: 'Dips lestés', recordKg: 143.5, holder: 'Julien Capdeville', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-66 kg', direction: 'under', boundKg: 66, movement: 'Muscle up', recordKg: 40.5, holder: 'Alexis Serre', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-73 kg', direction: 'under', boundKg: 73, movement: 'Tractions lestées', recordKg: 108, holder: 'Aubin Chevillard', year: 2024, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-73 kg', direction: 'under', boundKg: 73, movement: 'Dips lestés', recordKg: 158, holder: 'Johan Sanon', year: 2025, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-73 kg', direction: 'under', boundKg: 73, movement: 'Muscle up', recordKg: 46.25, holder: 'Aubin Chevillard', year: 2024, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-80 kg', direction: 'under', boundKg: 80, movement: 'Tractions lestées', recordKg: 109, holder: 'Aubin Chevillard', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-80 kg', direction: 'under', boundKg: 80, movement: 'Dips lestés', recordKg: 160.5, holder: 'Aubin Chevillard', year: 2025, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-80 kg', direction: 'under', boundKg: 80, movement: 'Muscle up', recordKg: 46.25, holder: 'Aubin Chevillard', year: 2025, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-87 kg', direction: 'under', boundKg: 87, movement: 'Tractions lestées', recordKg: 120, holder: 'Ludovic Adigery', year: 2023, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-87 kg', direction: 'under', boundKg: 87, movement: 'Dips lestés', recordKg: 170, holder: 'Clément Vysavat', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-87 kg', direction: 'under', boundKg: 87, movement: 'Muscle up', recordKg: 42.5, holder: 'Ludovic Adigery', year: 2023, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-94 kg', direction: 'under', boundKg: 94, movement: 'Tractions lestées', recordKg: 125, holder: 'Ludovic Adigery', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-94 kg', direction: 'under', boundKg: 94, movement: 'Dips lestés', recordKg: 190.25, holder: 'Théo Gouttetoquet', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-94 kg', direction: 'under', boundKg: 94, movement: 'Muscle up', recordKg: 47.5, holder: 'Dylan Heurteux', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-101 kg', direction: 'under', boundKg: 101, movement: 'Tractions lestées', recordKg: 95, holder: 'Bakary Fofana', year: 2024, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-101 kg', direction: 'under', boundKg: 101, movement: 'Dips lestés', recordKg: 167.5, holder: 'Christian-Kévin Bikai', year: 2026, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '-101 kg', direction: 'under', boundKg: 101, movement: 'Muscle up', recordKg: 30, holder: 'Rémi Hennion', year: 2024, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '+101 kg', direction: 'over', boundKg: 101, movement: 'Tractions lestées', recordKg: 95, holder: 'Farouk Lahiadi', year: 2025, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '+101 kg', direction: 'over', boundKg: 101, movement: 'Dips lestés', recordKg: 160, holder: 'Farouk Lahiadi', year: 2025, source: 'StreetLiftings.fr' },
  { gender: 'H', categoryLabel: '+101 kg', direction: 'over', boundKg: 101, movement: 'Muscle up', recordKg: 25, holder: 'Farouk Lahiadi', year: 2025, source: 'StreetLiftings.fr' },
];

// Picks the smallest "under" category her bodyweight fits into, or the "over" (open)
// category if she exceeds every "under" bound. Returns null on a genuine gap in the
// source data (e.g. no FA record listed above -83kg for men) rather than guessing.
export function getFranceRecord(gender: Gender, bodyweightKg: number, movement: StandardMovement): FranceRecordRow | null {
  const rows = FRANCE_RECORDS.filter(r => r.gender === gender && r.movement === movement);
  const underRows = rows.filter(r => r.direction === 'under').sort((a, b) => a.boundKg - b.boundKg);
  const fitting = underRows.find(r => bodyweightKg <= r.boundKg);
  if (fitting) return fitting;
  const overRow = rows.find(r => r.direction === 'over' && bodyweightKg > r.boundKg);
  return overRow ?? null;
}

export function getRecordMessage(record: FranceRecordRow, oneRepMax: number): string {
  const ecart = Math.round((record.recordKg - oneRepMax) * 10) / 10;
  if (ecart <= 0) {
    return `Tu as dépassé le record de France (${record.recordKg} kg, détenu par ${record.holder} en ${record.year}) !`;
  }
  return `Plus que ${ecart} kg pour atteindre le record de France (${record.recordKg} kg, détenu par ${record.holder} en ${record.year}).`;
}

// --- Niveaux de force -------------------------------------------------------------

/** Du plus bas au plus haut (Lisa, 29/12/2026) : Novice = jamais fait de muscu, Débutant = premiers mois. */
export type LevelKey = 'novice' | 'debutant' | 'intermediaire' | 'avance' | 'elite';

export const LEVEL_ORDER: LevelKey[] = ['novice', 'debutant', 'intermediaire', 'avance', 'elite'];

export const LEVEL_LABELS: Record<LevelKey, { name: string }> = {
  novice: { name: 'Novice' },
  debutant: { name: 'Débutant' },
  intermediaire: { name: 'Intermédiaire' },
  avance: { name: 'Avancé' },
  elite: { name: 'Élite' },
};

/** Les trois mouvements mesurés sur les compétiteurs ; tous les autres exercices s'y rapportent. */
export type CompetitionLift = 'Squat' | 'Développé couché' | 'Soulevé de terre';

// Charge (1 répétition) des compétiteurs selon le poids de corps : ln(kg) = a + b·x + c·x², x = ln(poids / 70).
// Dans l'ordre : dépassée par 9 compétiteurs sur 10, par 5 sur 6, par 1 sur 2.
// Calculé le 28/12/2026 sur les données du projet OpenPowerlifting (domaine public) : 93 247 femmes et 185 844 hommes,
// compétitions reconnues depuis 2015, contrôle antidopage, sans équipement, 18 à 45 ans, la meilleure de chacun.
type Curve = [number, number, number];
const CURVES: Record<Gender, Record<CompetitionLift, [Curve, Curve, Curve]>> = {
  F: {
    'Squat': [[4.4083, 0.4582, -0.8462], [4.5051, 0.4727, -0.7847], [4.7464, 0.4901, -0.4975]],
    'Développé couché': [[3.7957, 0.4781, -0.6691], [3.8801, 0.4551, -0.6009], [4.1305, 0.4242, -0.5221]],
    'Soulevé de terre': [[4.6518, 0.4364, -0.7638], [4.7248, 0.4105, -0.6937], [4.924, 0.3666, -0.4832]],
  },
  H: {
    'Squat': [[4.7906, 1.2898, -1.2009], [4.8832, 1.1694, -1.0035], [5.1039, 0.9423, -0.6063]],
    'Développé couché': [[4.3774, 1.2412, -1.2001], [4.4625, 1.1435, -1.0083], [4.6746, 0.9717, -0.6227]],
    'Soulevé de terre': [[5.0165, 1.0758, -1.1029], [5.0937, 0.9969, -0.9946], [5.2848, 0.7875, -0.641]],
  },
};
// Poids de corps couverts par assez de compétiteurs.
const MEASURED_WEIGHTS: Record<Gender, [number, number]> = { F: [46, 110], H: [56, 140] };

function onCurve(gender: Gender, [a, b, c]: Curve, bodyweightKg: number): number {
  const [low, high] = MEASURED_WEIGHTS[gender];
  // Plus léger que les mesures : poids^(2/3), la règle habituelle. Plus lourd : la charge ne monte plus, et ne redescend jamais.
  const x = Math.min(Math.log(Math.min(high, Math.max(low, bodyweightKg)) / 70), -b / (2 * c));
  return Math.exp(a + b * x + c * x * x) * Math.min(1, bodyweightKg / low) ** (2 / 3);
}

/** Ce que soulève le compétiteur du milieu, à ce genre et à ce poids. */
export const medianCompetitor = (gender: Gender, lift: CompetitionLift, bodyweightKg: number): number =>
  onCurve(gender, CURVES[gender][lift][2], bodyweightKg);

/** Débutant, Intermédiaire, Avancé (devant 1 compétiteur sur 6), Élite (le compétiteur du milieu). Novice : sans minimum. */
function liftThresholds(gender: Gender, lift: CompetitionLift, bodyweightKg: number): number[] {
  const [tenth, sixth, half] = CURVES[gender][lift].map(curve => onCurve(gender, curve, bodyweightKg));
  return [0.55 * tenth, 0.8 * tenth, sixth, half];
}

export type LevelEquipment = 'barre' | 'halteres' | 'smith';
// `women` : au-delà de l'écart du mouvement de référence, les femmes y sont relativement plus fortes (couché surtout).
type Shares = { of: CompetitionLift; women?: number; womenSmith?: number } & Partial<Record<LevelEquipment, number>>;

// Niveaux estimés : part du mouvement de référence (études de force, ratios de coachs, puis retours de Lisa le 29/12/2026).
// Squat à la Smith : plus lourd qu'à la barre chez les femmes seulement (Cotterman 2005, 16 femmes et 16 hommes).
// Aux haltères : le poids d'UN haltère. Ni poulies ni machines : leurs charges ne se comparent pas d'une salle à l'autre.
export const EXERCISE_SHARES: Record<string, Shares> = {
  'Squat': { of: 'Squat', barre: 1, smith: 1, womenSmith: 1.15 },
  'Développé couché': { of: 'Développé couché', barre: 1, halteres: 0.41, smith: 0.95 },
  'Soulevé de terre': { of: 'Soulevé de terre', barre: 1 },
  'Soulevé de terre sumo': { of: 'Soulevé de terre', barre: 1 },
  'Développé incliné': { of: 'Développé couché', barre: 0.8, halteres: 0.33, smith: 0.76 },
  'Développé militaire': { of: 'Développé couché', barre: 0.65, halteres: 0.33, smith: 0.65 },
  'Élévations latérales': { of: 'Développé couché', halteres: 0.155, women: 1.15 },
  'Rowing': { of: 'Développé couché', barre: 0.9, halteres: 0.42, smith: 0.95, women: 1.22 },
  'Rowing un bras': { of: 'Développé couché', halteres: 0.42, women: 1.22 },
  'Curl biceps': { of: 'Développé couché', barre: 0.48, halteres: 0.22, women: 1.15 },
  'Curl marteau': { of: 'Développé couché', halteres: 0.22, women: 1.15 },
  'Barre au front': { of: 'Développé couché', barre: 0.38 },
  'Front Squat': { of: 'Squat', barre: 0.82 },
  'Fentes bulgares': { of: 'Squat', barre: 0.6, halteres: 0.3, smith: 0.65 },
  'Fentes': { of: 'Squat', barre: 0.65, halteres: 0.3, smith: 0.72 },
  'Hip thrust': { of: 'Squat', barre: 1.4, smith: 1.5, women: 1.25 },
  'RDL': { of: 'Soulevé de terre', barre: 0.85, halteres: 0.35, smith: 0.85 },
};

export type BodyMovement = 'Tractions lestées' | 'Dips lestés' | 'Muscle up';
const isBodyMovement = (name: string): name is BodyMovement => ['Tractions lestées', 'Dips lestés', 'Muscle up'].includes(name);
// Charge totale (corps + lest) des compétiteurs de streetlifting : dépassée par 5 sur 6, puis par 1 sur 2, à ce poids de
// corps (60 kg femmes, 75 kg hommes) ; `power` : comment elle suit le poids. Calculé le 29/12/2026 sur les classements
// d'Official Streetlifting, avec leur accord et sans aucun nom : 7 143 personnes, la meilleure performance de chacune.
const BODY_REFERENCE: Record<Gender, number> = { F: 60, H: 75 };
const BODY_CURVES: Record<Gender, Record<BodyMovement, { sixth: number; half: number; power: number }>> = {
  F: {
    'Tractions lestées': { sixth: 77.2, half: 87.4, power: 0.9 },
    'Dips lestés': { sixth: 86.2, half: 100.5, power: 0.9 },
    'Muscle up': { sixth: 60.9, half: 67.4, power: 0.95 },
  },
  H: {
    'Tractions lestées': { sixth: 120.1, half: 135.7, power: 0.8 },
    'Dips lestés': { sixth: 141.8, half: 166.2, power: 0.95 },
    'Muscle up': { sixth: 83, half: 92.4, power: 0.8 },
  },
};
// Poids de corps couverts par assez de compétiteurs ; en dehors, poids^(2/3), la règle habituelle.
const BODY_WEIGHTS: Record<Gender, [number, number]> = { F: [48, 72], H: [60, 95] };

function bodyGrowth(gender: Gender, movement: BodyMovement, bodyweightKg: number): number {
  const [low, high] = BODY_WEIGHTS[gender];
  const inside = Math.min(high, Math.max(low, bodyweightKg));
  return (inside / BODY_REFERENCE[gender]) ** BODY_CURVES[gender][movement].power * (bodyweightKg / inside) ** (2 / 3);
}

/** Charge totale (corps + lest) du compétiteur du milieu, à ce genre et à ce poids. */
export const medianBodyTotal = (gender: Gender, movement: BodyMovement, bodyweightKg: number): number =>
  BODY_CURVES[gender][movement].half * bodyGrowth(gender, movement, bodyweightKg);

/** Lest minimum de chaque niveau après Novice ; négatif : avec de l'aide. */
function bodyThresholds(gender: Gender, movement: BodyMovement, bodyweightKg: number): number[] {
  const added = (total: number) => Math.max(0, total * bodyGrowth(gender, movement, bodyweightKg) - bodyweightKg);
  const { sixth, half } = BODY_CURVES[gender][movement];
  if (movement === 'Muscle up') {
    // Lisa, 29/12/2026 : la première répétition sans aide, c'est déjà Avancé ; Élite commence à le lester. Débutant et
    // Intermédiaire : avec 40 % puis 20 % du poids de corps en aide.
    return [-0.4 * bodyweightKg, -0.2 * bodyweightKg, 0, gender === 'F' ? 0.1 * bodyweightKg : added(half)];
  }
  // Débutant : une répétition stricte. Intermédiaire : l'ancien seuil, les compétiteurs n'en disent rien.
  return [0, added((1 + OLD_THRESHOLDS[gender][movement][2]) * BODY_REFERENCE[gender]), added(sixth), added(half)];
}

/** L'écart propre aux femmes sur cet exercice, en plus de celui du mouvement de référence. */
export const womenFactor = (gender: Gender, movement: string, equipment?: string): number => {
  const shares = EXERCISE_SHARES[movement];
  return gender === 'F' && shares ? (shares.women ?? 1) * (equipment === 'smith' ? shares.womenSmith ?? 1 : 1) : 1;
};

/** D'où vient le niveau : mesuré en compétition de force, mesuré en streetlifting (poids du corps), ou estimé à partir d'un autre mouvement. */
export type LevelSource = 'measured' | 'body' | 'estimated';
export const levelSource = (movement: string, equipment: LevelEquipment = 'barre'): LevelSource | null => {
  if (isBodyMovement(movement)) return 'body';
  const shares = EXERCISE_SHARES[movement];
  if (!shares?.[equipment]) return null;
  return equipment === 'barre' && (movement === shares.of || movement === 'Soulevé de terre sumo') ? 'measured' : 'estimated';
};

/** Minimum en kg de chaque niveau, dans l'ordre (lest ajouté aux tractions, dips et muscle-up, négatif : aide) ; `null` : aucun minimum. */
export function levelThresholds(gender: Gender, movement: string, bodyweightKg: number, equipment: LevelEquipment = 'barre'): (number | null)[] | null {
  if (!(bodyweightKg > 0)) return null;
  if (isBodyMovement(movement)) return [null, ...bodyThresholds(gender, movement, bodyweightKg)];
  const share = EXERCISE_SHARES[movement]?.[equipment];
  if (!share) return null;
  return [null, ...liftThresholds(gender, EXERCISE_SHARES[movement].of, bodyweightKg).map(kg => kg * share * womenFactor(gender, movement, equipment))];
}

/** Le plus haut niveau atteint avec ce 1RM (kg ; lest ajouté au poids du corps). `null` : exercice sans niveau. */
export function getLevel(gender: Gender, movement: string, kg: number, bodyweightKg: number, equipment: LevelEquipment = 'barre'): LevelKey | null {
  // Comparé aux repères tels qu'ils s'affichent, et au dixième comme le 1RM affiché : l'écran ne se contredit jamais.
  const shown = Math.round(kg * 10) / 10;
  return getLevelTargets(gender, movement, bodyweightKg, equipment).reduce<LevelKey | null>((reached, t) => (t.kg === null || shown >= t.kg ? t.level : reached), null);
}

/** 1RM minimum (kg) de chaque niveau à ce poids de corps ; null = aucun minimum. */
export function getLevelTargets(gender: Gender, movement: string, bodyweightKg: number, equipment: LevelEquipment = 'barre'): { level: LevelKey; kg: number | null }[] {
  // Au plus proche, et assez fin pour ne pas déplacer le niveau : 0,5 kg sous 40 kg, puis 1 kg, puis 2,5 kg.
  const round = (kg: number) => { const step = kg < 40 ? 0.5 : kg < 100 ? 1 : 2.5; return Math.round(kg / step) * step || 0; };
  return (levelThresholds(gender, movement, bodyweightKg, equipment) ?? [])
    .map((kg, i) => ({ level: LEVEL_ORDER[i], kg: kg === null ? null : round(kg) }));
}

export function getLevelMessage(level: LevelKey, source: LevelSource, movement?: string): string {
  if (movement === 'Muscle up' && level === 'avance') return 'Le muscle-up est débloqué';
  if (level === 'novice') return 'Tout commence ici';
  if (level === 'debutant') return 'Les bases sont là';
  if (level === 'intermediaire') return 'Ça se voit que tu ne commences pas';
  if (level === 'avance') return 'Le fruit de plusieurs années';
  return source !== 'estimated' ? 'Pense à t’inscrire à une compétition !' : 'Un niveau rare';
}

// --- Rangs déjà atteints ------------------------------------------------------------

// Anciens seuils (1RM ou lest / poids de corps), du plus bas niveau au plus haut. Ils ne servent plus qu'à ne retirer
// à personne un rang déjà atteint, et à l'Intermédiaire des tractions et dips.
const NO_FLOOR = -999;
export const OLD_THRESHOLDS: Record<Gender, Record<StandardMovement, number[]>> = {
  F: {
    'Squat': [0.45, 0.70, 0.95, 1.35, 1.90],
    'Développé couché': [0.25, 0.40, 0.55, 0.80, 1.20],
    'Soulevé de terre': [0.60, 0.85, 1.15, 1.60, 2.20],
    'Dips lestés': [NO_FLOOR, 0, 0.15, 0.35, 0.70],
    'Tractions lestées': [NO_FLOOR, 0, 0.05, 0.25, 0.50],
    'Muscle up': [NO_FLOOR, 0, 0.05, 0.12, 0.22],
  },
  H: {
    'Squat': [0.65, 0.90, 1.20, 1.70, 2.30],
    'Développé couché': [0.45, 0.70, 0.95, 1.30, 1.75],
    'Soulevé de terre': [0.85, 1.15, 1.50, 2.00, 2.60],
    'Dips lestés': [NO_FLOOR, 0, 0.30, 0.70, 1.20],
    'Tractions lestées': [NO_FLOOR, 0, 0.20, 0.45, 0.75],
    'Muscle up': [NO_FLOOR, 0, 0.08, 0.18, 0.35],
  },
};

/**
 * Jusqu'à cette date incluse, une performance compte aussi avec les anciens seuils. Un peu après la sortie, pour laisser
 * à chacun le temps de recevoir la mise à jour. Si la mise en production tarde, reculer cette date.
 */
export const OLD_LEVELS_UNTIL = '2027-01-15';

/** `old` : la valeur que comptaient les anciens seuils, quand elle diffère. */
export interface LevelPerf { value: number; old?: number; date: string }

/** Le niveau atteint avec ces performances. `kept` : gardé grâce aux anciens seuils, les nouveaux en donneraient un plus bas. */
export function reachedLevel(gender: Gender, movement: string, perfs: LevelPerf[], bodyWeightLogs: BodyWeightLog[] | undefined, equipment: LevelEquipment = 'barre'): { level: LevelKey; kept: boolean } | null {
  const bodyweight = latestBodyWeightLog(bodyWeightLogs)?.weight;
  if (!bodyweight || !perfs.length) return null;
  const now = getLevel(gender, movement, Math.max(...perfs.map(p => p.value)), bodyweight, equipment);
  if (!now) return null;
  const old = equipment === 'barre' ? OLD_THRESHOLDS[gender][movement as StandardMovement] : undefined;
  const before = perfs.filter(p => p.date <= OLD_LEVELS_UNTIL);
  if (!old || !before.length) return { level: now, kept: false };
  // Le poids de corps d'alors : changer de poids plus tard ne fait pas perdre le rang.
  const ratio = Math.max(...before.map(p => p.old ?? p.value)) / resolveBodyWeightAtDate(bodyWeightLogs, OLD_LEVELS_UNTIL)!;
  const rank = old.reduce((reached, min, i) => (ratio >= min ? i : reached), 0);
  return rank > LEVEL_ORDER.indexOf(now) ? { level: LEVEL_ORDER[rank], kept: true } : { level: now, kept: false };
}

// --- D'une série à un niveau --------------------------------------------------------

// Étiquette cochée (« Haltères ») ou lue dans le nom (« aux haltères »).
const equipmentOf = (label: string | null | undefined): LevelEquipment | undefined =>
  /halt[eè]res?/i.test(label ?? '') ? 'halteres' : /smith/i.test(label ?? '') ? 'smith' : /barre/i.test(label ?? '') ? 'barre' : undefined;
/** Au-delà, un 1RM estimé grimpe trop vite : 20 répétitions légères ne font pas une charge maximale. */
const MAX_REPS = 12;
// Une jambe à la fois par nature : la case « Unilatéral » n'y change rien.
const ONE_LEG = ['Fentes', 'Fentes bulgares'];

/** Avec quel matériel cette série donne un niveau, et quel 1RM elle vaut. `null` : pas de niveau (machine, poulie, ratée…). */
export function setLevelPerf(set: SetLog, bodyWeightKg: number | undefined): { movement: string; equipment: LevelEquipment; value: number; old?: number } | null {
  if (!set.completed || set.failed || set.isWarmup || set.timed || set.otherMachine || !(set.reps > 0)) return null;
  const { base } = splitEquipmentVariant(set.exerciseName);
  const movement = base.replace(/ unilatéral$/, '');
  const body = isBodyMovement(movement);
  if (!body && !(EXERCISE_SHARES[movement] && set.weight > 0)) return null;
  const { equipmentLabel, unilateral } = resolveSetVariant(set);
  // Sans précision : la barre pour le squat, le couché, le soulevé de terre ; ailleurs on ne devine que s'il n'y a pas de doute.
  // « Overhead press » : le développé militaire à la barre (Lisa, 30/12/2026).
  const suggested = equipmentInDoubt(set.exerciseName) && !/overhead press|\bohp\b/i.test(set.exerciseName) ? undefined : suggestEquipment(set.exerciseName);
  const equipment = equipmentLabel ? equipmentOf(equipmentLabel)
    : levelSource(movement) === 'measured' || body ? 'barre' : equipmentOf(suggested && EQUIPMENT_LABELS[suggested]);
  if (!equipment || !levelSource(movement, equipment) || (body && equipment !== 'barre')) return null;
  const oneSide = unilateral || base !== movement;
  if (oneSide && !ONE_LEG.includes(movement) && (equipment !== 'halteres' || movement === 'RDL')) return null;
  const reps = levelSource(movement, equipment) === 'estimated' ? Math.min(set.reps, MAX_REPS) : set.reps;
  const value = computeBodyweightAdjustedE1RM({ ...set, reps }, bodyWeightKg);
  // Le muscle-up est d'abord un geste : plusieurs répétitions aidées n'en font pas une sans aide, ni un muscle-up lesté.
  if (movement === 'Muscle up' && set.weight <= 0) return { movement, equipment, value: set.weight, old: value };
  return { movement, equipment, value };
}

export interface ExerciseLevel { movement: string; equipment: LevelEquipment; source: LevelSource; reached: { level: LevelKey; kept: boolean } | null }

type SetPerf = LevelPerf & { weight: number; reps: number };
type LevelProfile = Pick<AppData, 'gender' | 'bodyWeightLogs'>;

/** Les séries qui donnent un niveau, par exercice puis par matériel ; `only` : un seul exercice. */
function collectPerfs(data: LevelProfile, sessions: Pick<SessionLog, 'date' | 'sets'>[], only?: string): Map<string, Map<LevelEquipment, SetPerf[]>> {
  const found = new Map<string, Map<LevelEquipment, SetPerf[]>>();
  for (const session of sessions) {
    const bodyweight = resolveBodyWeightAtDate(data.bodyWeightLogs, session.date);
    for (const set of session.sets) {
      const { base } = splitEquipmentVariant(set.exerciseName);
      if (only !== undefined && base !== only) continue;
      const perf = setLevelPerf(set, bodyweight);
      if (!perf) continue;
      const own = found.get(base) ?? new Map<LevelEquipment, SetPerf[]>();
      const list = own.get(perf.equipment) ?? [];
      list.push({ value: perf.value, old: perf.old, date: session.date, weight: set.weight, reps: set.reps });
      found.set(base, own.set(perf.equipment, list));
    }
  }
  return found;
}

/** Les niveaux d'un exercice, un par matériel : le mesuré d'abord, puis le plus pratiqué. Vide : pas de niveau pour lui. */
export function exerciseLevels(data: LevelProfile, sessions: Pick<SessionLog, 'date' | 'sets'>[], exercise: string): ExerciseLevel[] {
  // « … unilatéral » écrit dans le nom : un exercice à part, avec sa fiche ; seules ses propres séries comptent.
  const { base } = splitEquipmentVariant(exercise);
  const wanted = base.replace(/ unilatéral$/, '');
  return [...(collectPerfs(data, sessions, base).get(base) ?? [])]
    .map(([equipment, perfs]) => ({
      movement: wanted, equipment, source: levelSource(wanted, equipment)!, count: perfs.length,
      reached: data.gender ? reachedLevel(data.gender, wanted, perfs, data.bodyWeightLogs, equipment) : null,
    }))
    .sort((a, b) => Number(a.source === 'estimated') - Number(b.source === 'estimated') || b.count - a.count)
    .map(({ count: _count, ...level }) => level);
}

/** Une ligne de « Mes niveaux » : l'exercice, son matériel, sa meilleure série et le niveau suivant (`null` : déjà Élite). */
export interface MyLevel { name: string; equipment: LevelEquipment; source: LevelSource; level: LevelKey; /** Rang déjà atteint avant, gardé. */ kept: boolean; best: { weight: number; reps: number; date: string; /** 1RM estimé (kg). */ value: number }; next: { level: LevelKey; kg: number } | null }

/** Tous mes niveaux, d'Élite à Novice puis par nom. `null` : sexe ou poids manquant alors que des exercices ont un niveau. */
export function myLevels(data: LevelProfile & Pick<AppData, 'sessions'>): MyLevel[] | null {
  const found = collectPerfs(data, data.sessions);
  const bodyweight = latestBodyWeightLog(data.bodyWeightLogs)?.weight;
  if (!found.size) return [];
  if (!data.gender || !bodyweight) return null;
  const rows: MyLevel[] = [];
  for (const [name, own] of found) for (const [equipment, perfs] of own) {
    const movement = name.replace(/ unilatéral$/, '');
    const reached = reachedLevel(data.gender, movement, perfs, data.bodyWeightLogs, equipment);
    if (!reached) continue;
    const next = getLevelTargets(data.gender, movement, bodyweight, equipment)[LEVEL_ORDER.indexOf(reached.level) + 1];
    // Même choix que la carte de la fiche : la plus haute valeur, puis le plus de répétitions, puis la plus récente.
    const best = perfs.reduce((a, p) => ((p.value - a.value || (p.old ?? 0) - (a.old ?? 0) || p.reps - a.reps || p.date.localeCompare(a.date)) > 0 ? p : a));
    // L'égaler le rajeunit : même série, même si le poids du corps a un peu changé depuis.
    const date = perfs.filter(p => p.weight === best.weight && p.reps === best.reps).reduce((d, p) => (p.date > d ? p.date : d), best.date);
    rows.push({ name, equipment, source: levelSource(movement, equipment)!, level: reached.level, kept: reached.kept, best: { weight: best.weight, reps: best.reps, date, value: best.value }, next: next ? { level: next.level, kg: next.kg! } : null });
  }
  return rows.sort((a, b) => LEVEL_ORDER.indexOf(b.level) - LEVEL_ORDER.indexOf(a.level) || a.name.localeCompare(b.name, 'fr') || a.equipment.localeCompare(b.equipment));
}

/** Un record sans niveau : même forme que ceux de « Mes niveaux », pour les mêmes cartes. Assisté : l'aide, en négatif. */
export interface OtherRecord { name: string; tag: string | null; best: { weight: number; reps: number; date: string; value: number } }

/** Mes meilleures séries sans niveau, la plus récente d'abord. Machines et poulies comprises (Lisa, 31/12/2026), jamais une autre machine que la sienne. */
export function otherRecords(data: Pick<AppData, 'sessions' | 'bodyWeightLogs'>, levels: MyLevel[]): OtherRecord[] {
  const found = new Map<string, OtherRecord>();
  for (const session of data.sessions) for (const set of session.sets) {
    if (!set.completed || set.failed || set.isWarmup || set.timed || set.otherMachine || !(set.reps > 0 && set.weight)) continue;
    const equipment = set.equipment ?? suggestEquipment(set.exerciseName);
    // De l'aide, pas une charge, qu'elle soit notée en positif ou avec le bouton « − ». Le record : l'aide la plus faible.
    const helped = set.weight < 0 || /assist/i.test(set.exerciseName) || (equipmentKind(set.exerciseName) === 'assist' && (equipment === 'elastique' || equipment === 'machine'));
    const { base } = splitEquipmentVariant(set.exerciseName);
    const perf = setLevelPerf(set, undefined);
    // Déjà dans « Mes niveaux ». Une aide n'y est que si la ligne est elle-même une série aidée (dips à -12,5 kg).
    const row = perf && levels.find(l => l.name === base && l.equipment === perf.equipment);
    if (row && (!helped || row.best.weight < 0)) continue;
    // Leg curl sans matériel noté : une seule possibilité, la machine.
    const sure = set.equipment ?? detectEquipmentFromName(set.exerciseName) ?? (equipmentInDoubt(set.exerciseName) ? undefined : equipment);
    const tag = [helped && !set.equipment && sure !== 'machine' && sure !== 'elastique' ? 'Assisté' : sure && EQUIPMENT_LABELS[sure], set.unilateral && !/unilatéral/.test(base) && 'Unilatéral'].filter(Boolean).join(' · ') || null;
    const name = helped ? base.replace(/^(Tractions|Dips) lestée?s$/, '$1') : base;
    const weight = helped ? -Math.abs(set.weight) : set.weight;
    const key = `${name}/${tag}`;
    const old = found.get(key)?.best;
    // Assisté : pas de 1RM, à aide égale le plus de répétitions.
    const value = helped ? weight + set.reps / 1000 : computeBodyweightAdjustedE1RM(set, resolveBodyWeightAtDate(data.bodyWeightLogs, session.date));
    if (old && (value - old.value || session.date.localeCompare(old.date)) < 0) continue;
    found.set(key, { name, tag, best: { weight, reps: set.reps, date: session.date, value } });
  }
  return [...found.values()].sort((a, b) => b.best.date.localeCompare(a.best.date) || a.name.localeCompare(b.name, 'fr'));
}
