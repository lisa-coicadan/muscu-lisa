import { describe, it, expect } from 'vitest';
import { readActivityCapture, durationsIn, findDate, isEmptyReading } from './activityCapture';

const TODAY = '2026-12-21';

// Textes réellement reconnus (tesseract.js, anglais) sur trois captures Strava d'iPhone, nom remplacé.
const FEED = `21:519 THR 28 1
+ Camille Martin QQ
a —
Progress Activities Gallery More
tools to reach your goals.
Camille Martin
:  o December 6, 2026 at 4:56 PM - Strava App
- { Paris
Afternoon Run
Distance Pace Time Achievements
8.07km 6:31/km 52m 36s $17
| Start and end hidden
rf - PASSY 7TH
15TH
1 gave kudos
Home Maps Workout Groups You
No _- _
fi Sk December _- LOTS at — _ . STvy 7556)`;

const DETAIL = `21:519 THR 27 8
NV Run ih XX)
Camille Martin
fr / 4 { December 2, 2026 at 7:18 PM - Paris
Evening Run
534 Your 3rd fastest 5K!
wv 30s
Distance Avg Pace
5.36 km 5:57 /km
Moving Time Elevation Gain
31:56 37m
Max Elevation Steps
61m 5,312
With someone who didn't record?`;

const MAP_FIRST = `Y~f7
[ 21:519 ” MEN 27 |
AUTEUIL S, =
RS 2nd best time
( TF -cote Boulevard des = = 3rd fastest 5K
Camille Martin
: of { December 2, 2026 at 7:18 PM - Paris
Evening Run
534 Your 3rd fastest 5K!
Distance Avg Pace
5.36 km 5:57 /km
Moving Time Elevation Gain
31:56 37m`;

describe('readActivityCapture — vraies captures Strava', () => {
  it('fil d\'activités : lit la première sortie, pas la suivante ni l\'heure du téléphone', () => {
    expect(readActivityCapture(FEED, TODAY)).toEqual({
      date: '2026-12-06', activityType: 'Course à pied', distanceKm: 8.07, durationMinutes: 52 + 36 / 60,
    });
  });

  it('détail d\'une sortie : temps de déplacement, jamais l\'allure ni le dénivelé', () => {
    expect(readActivityCapture(DETAIL, TODAY)).toEqual({
      date: '2026-12-02', activityType: 'Course à pied', distanceKm: 5.36, durationMinutes: 31 + 56 / 60,
    });
  });

  it('détail avec la carte en haut : mêmes valeurs', () => {
    expect(readActivityCapture(MAP_FIRST, TODAY)).toEqual(readActivityCapture(DETAIL, TODAY));
  });
});

// Mêmes défauts de lecture que sur de vraies captures iPhone (virgule perdue, « / » perdu, unité
// perdue, espaces collés), mais noms, lieux et valeurs inventés.
const FEED_NO_DOT = `9:12 4 uw! 56 EB
Camille Martin
: / o Today at 8:05 AM - Garmin Forerunner 165
L { Paris
Reprise
Distance Pace Time Achievements
642km 6:10/km 39m35s ¥¥5
Start and end hidden
Home Maps Workout Groups You`;

const GARMIN_TRACK = `9:12 4 uw! 56
< Course a pied sur piste :
Apercu Statistiques Intervalles Graphiques Eq
@& 18 déc. @ 8:05 a
Paris - Seuil Vg
Ajouter des remarques
1KM 1M 5 KM
6420
Distance
158 bpm @ 6:10 km @
FC moyenne Allure moyenne
39:35 412
Temps total Calories dépensées au total
Al Photo fh Partager`;

describe('readActivityCapture — défauts de lecture Strava anglais et Garmin', () => {
  const minutes = 39 + 35 / 60;

  it('Strava : virgule perdue (« 642km ») rétablie grâce à l\'allure, « 39m35s » collé', () => {
    expect(readActivityCapture(FEED_NO_DOT, TODAY)).toMatchObject({ date: TODAY, distanceKm: 6.42, durationMinutes: minutes });
  });

  it('Garmin : titres sous les valeurs, mètres sans unité, badges et allure écartés, date sans année', () => {
    expect(readActivityCapture(GARMIN_TRACK, TODAY)).toEqual({
      date: '2026-12-18', activityType: 'Course à pied', distanceKm: 6.42, durationMinutes: minutes,
    });
  });

  it('Garmin : « 6 420 m » ou « 6,42 km » donnent la même distance', () => {
    for (const d of ['6 420 m', '6420 m', '6,42 km', '6.42']) {
      expect(readActivityCapture(GARMIN_TRACK.replace('6420', d), TODAY).distanceKm).toBe(6.42);
    }
  });

  it('distance impossible sans allure pour la corriger : laissée vide, la durée reste', () => {
    const r = readActivityCapture(FEED_NO_DOT.replace('6:10/km', ''), TODAY);
    expect(r.distanceKm).toBeUndefined();
    expect(r.durationMinutes).toBe(minutes);
  });

  it('une vraie distance ronde n\'est pas modifiée', () => {
    expect(readActivityCapture('Today at 8:05 AM\nDistance Pace Time\n10 km 6:00 /km 1h 0m', TODAY).distanceKm).toBe(10);
  });
});

describe('readActivityCapture — Strava en français et autres formats', () => {
  it('lit une sortie vélo en français, virgule décimale et heures', () => {
    const text = `9:41
Camille
2 décembre 2026 à 19:18 · Lyon
Sortie vélo du soir
Distance Allure moy. Temps de déplacement
42,5 km 25,3 km/h 1h 38min`;
    expect(readActivityCapture(text, TODAY)).toEqual({
      date: '2026-12-02', activityType: 'Vélo', distanceKm: 42.5, durationMinutes: 98,
    });
  });

  it('natation en mètres sous « Distance », durée h:mm:ss', () => {
    const text = `Hier à 07:30
Natation matinale
Distance
1 500 m
Temps écoulé
1:02:10`;
    expect(readActivityCapture(text, TODAY)).toEqual({
      date: '2026-12-20', activityType: 'Natation', distanceKm: 1.5, durationMinutes: 62 + 10 / 60,
    });
  });

  it('convertit les miles', () => {
    expect(readActivityCapture(`Morning Run\nDistance\n3.10 mi\nTime\n28:00`, TODAY).distanceKm).toBe(4.99);
  });

  it('ignore une date future (mauvaise lecture)', () => {
    expect(readActivityCapture(`January 3, 2027\nRun\nDistance\n5 km`, TODAY).date).toBeUndefined();
  });

  it('une image sans activité ne donne rien', () => {
    const r = readActivityCapture('Photo de vacances\nPlage', TODAY);
    expect(isEmptyReading(r)).toBe(true);
  });
});

describe('durationsIn', () => {
  it('écarte allures et heures', () => {
    expect(durationsIn('6:31/km 5:57 /km 7:18 PM')).toEqual([]);
  });
  it('n\'interprète pas un dénivelé « 37m » comme une durée', () => {
    expect(durationsIn('37m')).toEqual([]);
    expect(durationsIn('45 min')).toEqual([45]);
  });
  it('lit les durées collées', () => {
    expect(durationsIn('35m13s')).toEqual([35 + 13 / 60]);
    expect(durationsIn('1h05m12s')).toEqual([65.2]);
    expect(durationsIn('1h 30s')).toEqual([60.5]);
  });
});

describe('findDate', () => {
  it('formats anglais et français', () => {
    expect(findDate('December 6, 2026 at 4:56 PM', TODAY)).toBe('2026-12-06');
    expect(findDate('1er décembre 2026', TODAY)).toBe('2026-12-01');
    expect(findDate("Aujourd'hui à 8:00", TODAY)).toBe(TODAY);
    expect(findDate('18 déc. @ 8:05', TODAY)).toBe('2026-12-18');
    expect(findDate('Dec 18 @ 8:05 AM', TODAY)).toBe('2026-12-18');
    expect(findDate('30 déc. @ 8:05', TODAY)).toBe('2025-12-30');
    expect(findDate('fi Sk December _- LOTS at', TODAY)).toBeUndefined();
  });
});
