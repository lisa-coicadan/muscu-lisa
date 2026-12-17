// Personnes et séances INVENTÉES, pour juger les écrans avant de brancher les vrais comptes.
import type { Kind, PeriodEntry } from '@/lib/friends';

export const ME = 'Toi';
export const PEOPLE: Record<string, { color: string; friends: number; days: number }> = {
  Toi: { color: 'bg-primary', friends: 4, days: 0 },
  Sam: { color: 'bg-accent-purple', friends: 7, days: 0 },
  Noa: { color: 'bg-primary', friends: 5, days: 1 },
  Alix: { color: 'bg-accent-blue', friends: 4, days: 3 },
  Lou: { color: 'bg-accent-purple', friends: 3, days: 16 },
  Charlie: { color: 'bg-primary', friends: 2, days: 9 },
  Max: { color: 'bg-accent-blue', friends: 3, days: 2 },
  Robin: { color: 'bg-accent-purple', friends: 1, days: 5 },
};
export const FIRST_FRIENDS = ['Sam', 'Noa', 'Alix', 'Lou'];

const k = (s: string) => [...s] as Kind[];
const entry = (name: string, done: string, muscuGoal: number, cardioGoal: number): PeriodEntry =>
  ({ name, done: k(done), muscuGoal, cardioGoal });

export const PERIODS: Record<'week' | 'last' | 'month', PeriodEntry[]> = {
  week: [entry('Sam', 'mcmmcm', 4, 2), entry('Alix', 'mmm', 3, 0), entry('Toi', 'mcm', 3, 1), entry('Noa', 'cm', 2, 2), entry('Lou', '', 2, 1)],
  last: [entry('Sam', 'mmcmm', 4, 2), entry('Alix', 'mm', 3, 0), entry('Toi', 'mmcm', 3, 1), entry('Noa', 'ccmm', 2, 2), entry('Lou', 'm', 2, 1)],
  month: [
    entry('Sam', 'mmcmmmcmmcmmmcmmmc', 16, 8), entry('Alix', 'mmmmmmmmmm', 12, 0), entry('Toi', 'mcmmmcmmcmm', 12, 4),
    entry('Noa', 'cmcmcmccm', 8, 8), entry('Lou', 'mmcm', 8, 4),
  ],
};

export interface DemoExercise {
  name: string;
  equipment: string;
  unilateral?: boolean;
  method?: string;
  record?: boolean;
  lines: string[];
  /** Ligne 5/3/1 : répétitions faites, mises en vert au-dessus de l'objectif. */
  amrap?: { reps: string; rest: string; goal: string };
  rpe?: number;
  e1rm?: number;
  pct?: number;
  last?: string;
}

export const SESSION: { superset?: boolean; items: DemoExercise[] }[] = [
  { items: [{ name: 'Développé couché', equipment: 'Barre', method: '5/3/1', record: true, lines: ['5 reps à 60 kg', '3 reps à 70 kg'], amrap: { reps: '3 reps', rest: 'à 80 kg', goal: 'objectif 1+' }, rpe: 9, e1rm: 88, pct: 4, last: '1 rep à 80 kg' }] },
  { items: [{ name: 'Squat', equipment: 'Barre', method: 'Cluster', lines: ['4 séries de 4 × 2 reps à 100 kg'], rpe: 8, e1rm: 122, pct: 2, last: '4 × 4 × 2 à 97,5 kg' }] },
  { items: [{ name: 'Développé militaire', equipment: 'Barre', method: 'Cluster', lines: ['4 séries en pyramide :', '1 rep à 55 kg', '2 reps à 52,5 kg', '3 reps à 50 kg'], rpe: 8, e1rm: 60, pct: 0 }] },
  { items: [{ name: 'Soulevé de terre', equipment: 'Barre', method: 'EMOM', lines: ['10 min · 2 reps chaque minute à 90 kg'], rpe: 7, pct: -3, last: '10 × 2 à 95 kg' }] },
  { items: [{ name: 'Rowing', equipment: 'Haltères', unilateral: true, lines: ['3 × 10 reps à 26 kg'], rpe: 8, e1rm: 35, pct: 5, last: '3 × 10 à 24 kg' }] },
  { superset: true, items: [
    { name: 'Élévations latérales', equipment: 'Haltères', lines: ['3 × 15 reps à 10 kg'], rpe: 8 },
    { name: 'Triceps', equipment: 'Poulie', lines: ['3 × 12 reps à 25 kg'], rpe: 7 },
  ] },
  { items: [{ name: 'Curl biceps', equipment: 'Poulie', method: 'Dropset', lines: ['3 × 8 reps à 30 kg', 'Sur la 3e série :', '↳ 6 reps à 22 kg', '↳ 6 reps à 16 kg'], rpe: 9 }] },
  { items: [{ name: 'Gainage', equipment: 'Poids du corps', lines: ['3 × 45 sec'] }] },
];

// [titre, valeur, est un record]. Les 3 premières sont les épingles par défaut.
export const PINS: [string, string, boolean?][] = [
  ['Meilleur 1RM estimé', 'Squat · 122 kg'],
  ['Dernier record', 'Couché · 80 kg × 3', true],
  ['Exercice favori', 'Développé couché · fait 64 fois'],
  ['Semaines d’objectif d’affilée', '12 semaines'],
  ['Charge la plus lourde', 'Soulevé de terre · 140 kg'],
  ['Records battus ce mois-ci', '4 records', true],
  ['Progression sur 3 mois', 'Couché · +7,5 kg', true],
  ['Total SBD', '342 kg'],
  ['Programme en cours', 'Full body · semaine 6'],
  ['Plus longue sortie', 'Course · 12,4 km'],
  ['Meilleure allure', '5:12 / km sur 5 km'],
  ['Distance ce mois-ci', 'Course · 34 km'],
];
