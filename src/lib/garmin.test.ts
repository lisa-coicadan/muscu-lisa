import { describe, expect, it } from 'vitest';
import { toRuns } from '../../supabase/functions/garmin/logic';
import { addGarminRuns, withoutGarmin, type GarminRun } from './garmin';
import { availablePins, buildPosts, buildStats } from './social/publish';
import { DEFAULT_APP_DATA, type AppData, type CardioSession, type SessionLog } from './types';

const TODAY = '2026-12-30';
const run = (id: string, date = '2026-12-29', extra: Partial<GarminRun> = {}): GarminRun => ({ id: `garmin-${id}`, date, durationMinutes: 30, distanceKm: 5, avgHr: 150, maxHr: 172, ...extra });
const noted = (extra: Partial<CardioSession> = {}): CardioSession => ({ id: 'main', date: '2026-12-29', activityType: 'Course à pied', durationMinutes: 30, ...extra });
const data = (extra: Partial<AppData> = {}): AppData => ({ ...DEFAULT_APP_DATA, ...extra });
const ids = (d: AppData) => (d.cardioSessions ?? []).map((c) => c.id);

describe('lecture des activités Garmin', () => {
  const raw = { activityId: 12, startTimeLocal: '2026-12-29 18:30:00', activityType: { typeKey: 'running' }, duration: 1830.4, distance: 5234.5, averageHR: 151.2, maxHR: 173 };
  it('garde la date locale, la durée, la distance et la fréquence cardiaque', () => {
    expect(toRuns([raw])).toEqual([{ id: 'garmin-12', date: '2026-12-29', durationMinutes: 30.5, distanceKm: 5.23, avgHr: 151, maxHr: 173 }]);
  });
  it('tapis et sentier compris, mais ni muscu, ni vélo, ni activité incomplète', () => {
    const type = (typeKey: string) => ({ ...raw, activityType: { typeKey } });
    expect(toRuns({ activityList: [type('treadmill_running'), type('trail_running'), type('virtual_run')] })).toHaveLength(3);
    expect(toRuns([type('strength_training'), type('cycling'), { ...raw, duration: 0 }, { ...raw, startTimeLocal: undefined }, null])).toEqual([]);
    expect(toRuns(null)).toEqual([]);
  });
  it('sans distance ni capteur cardiaque : la course reste, sans zéro inventé', () => {
    expect(toRuns([{ ...raw, distance: 0, averageHR: null, maxHR: null }])).toEqual([{ id: 'garmin-12', date: '2026-12-29', durationMinutes: 30.5 }]);
  });
});

describe('ajout des courses de la montre', () => {
  it('ajoute une nouvelle course, une seule fois', () => {
    const once = addGarminRuns(data(), [run('1')], TODAY);
    expect(once.cardioSessions).toEqual([{ ...run('1'), activityType: 'Course à pied', source: 'garmin' }]);
    expect(addGarminRuns(once, [run('1')], TODAY)).toBe(once);
  });
  it('une course supprimée ne revient pas', () => {
    const once = addGarminRuns(data(), [run('1')], TODAY);
    expect(ids(addGarminRuns({ ...once, cardioSessions: [] }, [run('1'), run('2', '2026-12-30')], TODAY))).toEqual(['garmin-2']);
  });
  it('déjà notée à la main (distance et durée proches, durée seule sans distance, ou tapis de fin de séance) : pas de doublon', () => {
    const byHand = data({ cardioSessions: [noted({ distanceKm: 5.2, durationMinutes: 31 })] });
    expect(ids(addGarminRuns(byHand, [run('1')], TODAY))).toEqual(['main']);
    expect(ids(addGarminRuns(data({ cardioSessions: [noted({ durationMinutes: 31 })] }), [run('1')], TODAY))).toEqual(['main']);
    const session = { id: 's', date: '2026-12-29', sets: [], cardio: [{ id: 't', machine: 'Tapis', durationMinutes: 30, distanceKm: 4 }] } as unknown as SessionLog;
    expect(ids(addGarminRuns(data({ sessions: [session] }), [run('1')], TODAY))).toEqual([]);
  });
  it('autre jour, autre sport, ou deuxième course du jour : ajoutée', () => {
    expect(ids(addGarminRuns(data({ cardioSessions: [noted({ date: '2026-12-28' })] }), [run('1')], TODAY))).toHaveLength(2);
    expect(ids(addGarminRuns(data({ cardioSessions: [noted({ activityType: 'Vélo' })] }), [run('1')], TODAY))).toHaveLength(2);
    expect(ids(addGarminRuns(data({ cardioSessions: [noted()] }), [run('1'), run('2')], TODAY))).toEqual(['main', 'garmin-2']);
  });
  it('deux courses le même jour : la note remplace la plus proche, pas la première', () => {
    const d = data({ cardioSessions: [noted({ distanceKm: 5 })] });
    expect(ids(addGarminRuns(d, [run('soir', undefined, { distanceKm: 4.5 }), run('matin')], TODAY))).toEqual(['main', 'garmin-soir']);
    expect(ids(addGarminRuns(d, [run('soir', undefined, { distanceKm: 4 })], TODAY))).toEqual(['main', 'garmin-soir']);
  });
  it('séance de muscu en cours : rien n’est ajouté ni retenu', () => {
    const d = data({ draftSession: {} as AppData['draftSession'] });
    expect(addGarminRuns(d, [run('1')], TODAY)).toBe(d);
  });
  it('premier passage : une semaine en arrière, et la limite ne bouge plus ensuite', () => {
    const first = addGarminRuns(data(), [run('vieille', '2026-12-22'), run('1', '2026-12-23')], TODAY);
    expect(ids(first)).toEqual(['garmin-1']);
    expect(ids(addGarminRuns(first, [run('oubliee', '2026-12-24')], '2027-01-15'))).toContain('garmin-oubliee');
  });
});

it('rien de la montre ne part chez les amis, le reste oui', () => {
  const mine = data({ cardioSessions: [noted()] });
  const all = addGarminRuns(mine, [run('1', '2026-12-30', { distanceKm: 21 })], TODAY);
  expect(ids(all)).toHaveLength(2);
  expect(withoutGarmin(all).cardioSessions).toEqual(mine.cardioSessions);
  expect(buildPosts(all)).toEqual(buildPosts(mine));
  expect(buildStats(all, undefined, undefined, TODAY)).toEqual(buildStats(mine, undefined, undefined, TODAY));
  expect(availablePins(all, TODAY)).toEqual(availablePins(mine, TODAY));
});
