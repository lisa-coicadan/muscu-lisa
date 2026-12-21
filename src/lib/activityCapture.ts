// Lecture d'une capture d'écran d'activité (Strava, Garmin…) : à partir du texte reconnu
// sur l'image (OCR fait sur le téléphone), retrouve le sport, la distance, la durée et la
// date. Module pur, sans React ni OCR : le texte arrive déjà extrait.
//
// Pièges vus sur de vraies captures Strava :
// - l'heure de la barre d'état (« 21:51 ») est en haut : on ne lit qu'après la ligne de date ;
// - un fil d'activités montre le début de la sortie suivante : on s'arrête à la 2e date ;
// - l'allure (« 6:31/km », « 5:57 /km ») ressemble à une durée : tout ce qui est suivi de « / » est écarté ;
// - le dénivelé (« 37m ») ressemble à une distance en mètres : les mètres ne sont lus que sous « Distance ».

import type { CardioActivityType } from './types';

export interface CaptureReading {
  activityType?: CardioActivityType;
  distanceKm?: number;
  durationMinutes?: number;
  /** AAAA-MM-JJ */
  date?: string;
}

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, janvier: 1, janv: 1,
  february: 2, feb: 2, fevrier: 2, fevr: 2, fev: 2,
  march: 3, mar: 3, mars: 3,
  april: 4, apr: 4, avril: 4, avr: 4,
  may: 5, mai: 5,
  june: 6, jun: 6, juin: 6,
  july: 7, jul: 7, juillet: 7, juil: 7,
  august: 8, aug: 8, aout: 8,
  september: 9, sep: 9, sept: 9, septembre: 9,
  october: 10, oct: 10, octobre: 10,
  november: 11, nov: 11, novembre: 11,
  december: 12, dec: 12, decembre: 12,
};

/** Minuscules sans accents : « Décembre » → « decembre ». */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Date écrite dans une ligne : « December 2, 2026 », « 2 décembre 2026 », « Today », « Hier ». */
export function findDate(line: string, today: string): string | undefined {
  const p = plain(line);
  const valid = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000 && y <= 2100;
  // « December 2, 2026 »
  let m = p.match(/\b([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
  if (m && MONTHS[m[1]] && valid(+m[3], MONTHS[m[1]], +m[2])) return iso(+m[3], MONTHS[m[1]], +m[2]);
  // « 2 décembre 2026 »
  m = p.match(/\b(\d{1,2})(?:er)?\s+([a-z]{3,9})\.?\s+(\d{4})\b/);
  if (m && MONTHS[m[2]] && valid(+m[3], MONTHS[m[2]], +m[1])) return iso(+m[3], MONTHS[m[2]], +m[1]);
  if (/\b(today|aujourd'?hui)\b/.test(p)) return today;
  if (/\b(yesterday|hier)\b/.test(p)) {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  return undefined;
}

const SPORTS: [RegExp, CardioActivityType][] = [
  [/\b(hyrox)\b/, 'Hyrox'],
  [/\b(swim|swimming|natation|nage|piscine)\b/, 'Natation'],
  [/\b(ride|cycling|bike|velo|cyclisme|vtt)\b/, 'Vélo'],
  [/\b(run|running|jog|trail|course)\b/, 'Course à pied'],
];

const findSport = (lines: string[]): CardioActivityType | undefined => {
  for (const line of lines) {
    const p = plain(line);
    for (const [re, type] of SPORTS) if (re.test(p)) return type;
  }
  return undefined;
};

const toNumber = (s: string) => parseFloat(s.replace(',', '.'));

/** Première distance en km (ou en miles) de la ligne, jamais une allure « /km ». */
const kmIn = (line: string): number | undefined => {
  const m = line.match(/(?<![\d:.,])(\d{1,4}(?:[.,]\d{1,3})?)\s?(km|mi)\b/i);
  if (!m) return undefined;
  const value = toNumber(m[1]);
  return m[2].toLowerCase() === 'mi' ? Math.round(value * 1.609344 * 100) / 100 : value;
};

/** Distance en mètres (natation), seulement sous un titre « Distance ». */
const metersIn = (line: string): number | undefined => {
  const m = line.match(/(?<![\d:.,])(\d{1,2}[ ,.]?\d{3}|\d{2,4})\s?m\b/i);
  return m ? parseInt(m[1].replace(/[ ,.]/g, ''), 10) / 1000 : undefined;
};

/** Durées d'une ligne en minutes, dans l'ordre : « 52m 36s », « 1h 05m », « 1:05:23 », « 31:56 ».
 *  Écarte les allures (suivies de « / ») et les heures (« 7:18 PM »). */
export const durationsIn = (line: string): number[] => {
  const found: number[] = [];
  const re = /(?<![\d:.,])(?:(\d{1,2})\s?h\s?(?:(\d{1,2})\s?(?:min|m)?\b)?(?:\s?(\d{1,2})\s?s\b)?|(\d{1,3})\s?(?:min|m)\b\s?(?:(\d{1,2})\s?s\b)?|(\d{1,2}):(\d{2})(?::(\d{2}))?)(?!\s*\/)(?!\s*(?:am|pm)\b)(?![\d:])/gi;
  for (const m of line.matchAll(re)) {
    let minutes: number | undefined;
    if (m[1] !== undefined) minutes = +m[1] * 60 + (m[2] ? +m[2] : 0) + (m[3] ? +m[3] / 60 : 0);
    else if (m[4] !== undefined) {
      // « 37m » sans secondes ressemble aussi à un dénivelé : seulement avec « min » ou des secondes.
      if (!m[5] && !/min/i.test(m[0])) continue;
      minutes = +m[4] + (m[5] ? +m[5] / 60 : 0);
    } else if (m[6] !== undefined) {
      minutes = m[8] !== undefined ? +m[6] * 60 + +m[7] + +m[8] / 60 : +m[6] + +m[7] / 60;
    }
    if (minutes && minutes > 0 && minutes < 24 * 60) found.push(Math.round(minutes * 60) / 60);
  }
  return found;
};

const DISTANCE_LABEL = /\bdistance\b/;
const TIME_LABEL = /\b(moving time|elapsed time|time|temps|duree|duration)\b/;

/** Ligne de valeurs qui suit un titre : la première ligne suivante qui contient un chiffre. */
const valuesAfter = (lines: string[], i: number) => lines.slice(i + 1, i + 3).find(l => /\d/.test(l));

export function readActivityCapture(text: string, today: string): CaptureReading {
  const all = text.split('\n').map(l => l.trim()).filter(Boolean);
  // La sortie commence à sa date et s'arrête à la date suivante (fil d'activités).
  const dateLines = all.map((l, i) => (findDate(l, today) ? i : -1)).filter(i => i >= 0);
  const start = dateLines[0] ?? 0;
  const end = dateLines[1] ?? all.length;
  const lines = all.slice(start, end);
  const reading: CaptureReading = {};

  const date = dateLines.length ? findDate(all[start], today) : undefined;
  if (date && date <= today) reading.date = date;

  reading.activityType = findSport(lines) ?? findSport(all.slice(0, start));

  // Distance : sous le titre « Distance » d'abord, sinon le premier « km » de la sortie.
  for (let i = 0; i < lines.length && reading.distanceKm === undefined; i++) {
    if (!DISTANCE_LABEL.test(plain(lines[i]))) continue;
    const values = valuesAfter(lines, i);
    if (!values) continue;
    reading.distanceKm = kmIn(values) ?? (reading.activityType === 'Natation' ? metersIn(values) : undefined);
  }
  if (reading.distanceKm === undefined) {
    for (const line of lines) {
      const km = kmIn(line);
      if (km !== undefined) { reading.distanceKm = km; break; }
    }
  }

  // Durée : sous un titre de temps d'abord, sinon la première durée de la sortie.
  for (let i = 0; i < lines.length && reading.durationMinutes === undefined; i++) {
    if (!TIME_LABEL.test(plain(lines[i]))) continue;
    const values = valuesAfter(lines, i);
    if (values) reading.durationMinutes = durationsIn(values)[0];
  }
  if (reading.durationMinutes === undefined) {
    for (const line of lines.slice(1)) {
      const d = durationsIn(line)[0];
      if (d !== undefined) { reading.durationMinutes = d; break; }
    }
  }

  if (reading.distanceKm !== undefined && !(reading.distanceKm > 0 && reading.distanceKm < 1000)) delete reading.distanceKm;
  return reading;
}

/** Rien d'utile lu : ni distance ni durée. */
export const isEmptyReading = (r: CaptureReading) => r.distanceKm === undefined && r.durationMinutes === undefined;
