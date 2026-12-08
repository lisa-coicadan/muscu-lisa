import { Gender, Exercise } from './types';
import { roundWeightSmartUp } from './weightRounding';
import { splitEquipmentVariant } from './exerciseNormalize';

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

// --- Standards / niveaux (percentiles), sheet "Standards & Niveaux" ---------------

export type LevelKey = 'debutant' | 'novice' | 'intermediaire' | 'avance' | 'elite';

export const LEVEL_ORDER: LevelKey[] = ['debutant', 'novice', 'intermediaire', 'avance', 'elite'];

export const LEVEL_LABELS: Record<LevelKey, { name: string; percentLabel: string }> = {
  debutant: { name: 'Débutant', percentLabel: 'top 80%' },
  novice: { name: 'Novice', percentLabel: 'top 60%' },
  intermediaire: { name: 'Intermédiaire', percentLabel: 'top 40%' },
  avance: { name: 'Avancé', percentLabel: 'top 15%' },
  elite: { name: 'Élite', percentLabel: 'top 2-5%' },
};

// Ratio = 1RM estimé / poids de corps for Squat/Développé couché/Soulevé de terre
// (multiplier of bodyweight); for Tractions/Dips lestés, ratio = charge ajoutée / poids
// de corps (SetLog.weight is already the added load, 0 = bodyweight, negative =
// assisted — see isBodyweightOptionalExercise) — both read the same way: ratio vs. a
// fraction-of-bodyweight threshold.
type LevelThresholds = Record<LevelKey, number>;

// -999 : pas de plancher, « Débutant » est atteint même assisté (ou sans répétition stricte).
// Seuils estimés, validés par Lisa le 08/12/2026 (pas des percentiles mesurés) : paliers bas
// accessibles (comparaison entre amis), Élite vers 55-65 % du record de France.
const NO_FLOOR = -999;

export const LEVEL_THRESHOLDS: Record<Gender, Record<StandardMovement, LevelThresholds>> = {
  F: {
    'Squat': { debutant: 0.45, novice: 0.70, intermediaire: 0.95, avance: 1.35, elite: 1.90 },
    'Développé couché': { debutant: 0.25, novice: 0.40, intermediaire: 0.55, avance: 0.80, elite: 1.20 },
    'Soulevé de terre': { debutant: 0.60, novice: 0.85, intermediaire: 1.15, avance: 1.60, elite: 2.20 },
    'Dips lestés': { debutant: NO_FLOOR, novice: 0, intermediaire: 0.15, avance: 0.35, elite: 0.70 },
    'Tractions lestées': { debutant: NO_FLOOR, novice: 0, intermediaire: 0.05, avance: 0.25, elite: 0.50 },
    'Muscle up': { debutant: NO_FLOOR, novice: 0, intermediaire: 0.05, avance: 0.12, elite: 0.22 },
  },
  H: {
    'Squat': { debutant: 0.65, novice: 0.90, intermediaire: 1.20, avance: 1.70, elite: 2.30 },
    'Développé couché': { debutant: 0.45, novice: 0.70, intermediaire: 0.95, avance: 1.30, elite: 1.75 },
    'Soulevé de terre': { debutant: 0.85, novice: 1.15, intermediaire: 1.50, avance: 2.00, elite: 2.60 },
    'Dips lestés': { debutant: NO_FLOOR, novice: 0, intermediaire: 0.30, avance: 0.70, elite: 1.20 },
    'Tractions lestées': { debutant: NO_FLOOR, novice: 0, intermediaire: 0.20, avance: 0.45, elite: 0.75 },
    'Muscle up': { debutant: NO_FLOOR, novice: 0, intermediaire: 0.08, avance: 0.18, elite: 0.35 },
  },
};

// Highest tier whose threshold the ratio has reached/crossed, or null if it's below
// even the "débutant" floor (only possible for movements without a NO_FLOOR débutant).
export function getLevel(gender: Gender, movement: StandardMovement, ratio: number): LevelKey | null {
  const thresholds = LEVEL_THRESHOLDS[gender][movement];
  let reached: LevelKey | null = null;
  for (const level of LEVEL_ORDER) {
    if (ratio >= thresholds[level]) reached = level;
  }
  return reached;
}

export function getLevelMessage(level: LevelKey): string {
  const { name, percentLabel } = LEVEL_LABELS[level];
  return `Tu es dans le ${percentLabel}, niveau ${name}.`;
}

/** 1RM minimum (kg) de chaque niveau à ce poids de corps ; null = aucun minimum (assisté accepté). */
export function getLevelTargets(gender: Gender, movement: StandardMovement, bodyweightKg: number): { level: LevelKey; kg: number | null }[] {
  return LEVEL_ORDER.map(level => {
    const ratio = LEVEL_THRESHOLDS[gender][movement][level];
    // Paliers de salle, arrondi au-dessus : la valeur affichée atteint toujours le niveau.
    return { level, kg: ratio === NO_FLOOR ? null : roundWeightSmartUp(ratio * bodyweightKg) };
  });
}
