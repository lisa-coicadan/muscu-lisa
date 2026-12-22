import { describe, it, expect } from 'vitest';
import {
  summarize, trend, sortByActivity, sortByLastOpen, openedAgo, applyFilters, groupStats, signups, completionLabel, parseAdminPeople, demoPeople, tileRows,
  NO_FILTERS, activeFilterCount, cleanName, daysBetween, type AdminPerson, type AdminFilters,
} from './adminPeople';

const TODAY = '2026-12-20'; // un dimanche
const shift = (n: number) => { const t = new Date(`${TODAY}T00:00:00Z`); t.setUTCDate(t.getUTCDate() - n); return t.toISOString().slice(0, 10); };

const person = (over: Partial<AdminPerson> = {}): AdminPerson => ({
  userId: 'u', email: 'u@ex.fr', pseudo: 'U', createdAt: `${shift(100)}T10:00:00Z`, appVersion: '2.43', lastSeenAt: null,
  lastSyncAt: null, importCompletedAt: null, declaredSessionCount: null, sessionsTotal: 0, cardioTotal: 0,
  mode: null, rpeLevel: null, forceExercises: null, days: [], cardioDays: [], programs: [], exercises30d: [],
  opens30d: 0, opensPrev30d: 0, activeDays30d: 0, tabs30d: {}, features30d: [], started30d: 0, saved30d: 0, abandoned30d: 0, resumes30d: 0, screens30d: {}, unfinished30d: 0, drafted30d: 0, resumed30d: 0,
  ...over,
});
const days = (...ago: number[]) => ago.map((n) => ({ d: shift(n), min: 60, sets: 18 }));

describe('adminPeople : résumé d’une personne', () => {
  it('statut : régulier, occasionnel, décroche, nouveau, jamais lancé', () => {
    expect(summarize(person({ sessionsTotal: 4, days: days(1, 8, 15, 30) }), TODAY).segment).toBe('regulier');
    expect(summarize(person({ sessionsTotal: 2, days: days(1, 20) }), TODAY).segment).toBe('occasionnel');
    expect(summarize(person({ sessionsTotal: 5, days: days(14, 20) }), TODAY).segment).toBe('decroche');
    expect(summarize(person({ sessionsTotal: 50, days: [] }), TODAY).segment).toBe('decroche'); // dernière séance il y a plus de 120 jours
    expect(summarize(person({ createdAt: `${shift(3)}T10:00:00Z` }), TODAY).segment).toBe('nouveau');
    expect(summarize(person(), TODAY).segment).toBe('jamais');
  });

  it('rythme : 30 jours, 30 jours d’avant, 8 semaines, dernière séance, moyennes', () => {
    const s = summarize(person({ sessionsTotal: 5, days: [...days(0, 6, 7, 40), { d: shift(29), min: null, sets: 0 }], cardioDays: [shift(2), shift(45)] }), TODAY);
    expect(s.sessions30d).toBe(4);
    expect(s.sessionsPrev30d).toBe(1);
    expect(s.weeks8).toEqual([0, 0, 1, 1, 0, 0, 1, 2]);
    expect(s.activeWeeks4).toBe(2);
    expect(s.activeWeeks8).toBe(4);
    expect(s.lastSession).toBe(TODAY);
    expect(s.daysSinceLast).toBe(0);
    expect(s.avgMinutes).toBe(60); // la séance sans durée n'entre pas dans la moyenne
    expect(s.avgSets).toBe(18);
    expect(s.cardio30d).toBe(1);
  });

  it('mode et RPE : valeur appliquée par l’app, et si la personne l’a choisie', () => {
    expect(summarize(person(), TODAY)).toMatchObject({ mode: 'complete', modeChosen: false, rpe: 'force', rpeChosen: false });
    expect(summarize(person({ mode: 'simple' }), TODAY)).toMatchObject({ mode: 'simple', modeChosen: true, rpe: 'none', rpeChosen: false });
    expect(summarize(person({ rpeLevel: 'all' }), TODAY)).toMatchObject({ rpe: 'all', rpeChosen: true });
  });

  it('dates en UTC pur', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2); // passage à l'heure d'été
    expect(daysBetween('2026-12-01T23:30:00Z', '2026-12-02')).toBe(1);
  });

  it('tendance et tri par dernière séance', () => {
    expect(trend(5, 3)).toEqual({ label: '+2', dir: 'up' });
    expect(trend(1, 4)).toEqual({ label: '−3', dir: 'down' });
    expect(trend(2, 2)).toEqual({ label: '=', dir: 'same' });
    const list = [person({ pseudo: 'Jamais' }), person({ pseudo: 'Hier', days: days(1) }), person({ pseudo: 'Ancien', days: days(40) })].map((p) => summarize(p, TODAY));
    expect(sortByActivity(list).map((s) => s.person.pseudo)).toEqual(['Hier', 'Ancien', 'Jamais']);
  });
});

describe('adminPeople : dernière ouverture de l’app', () => {
  it('la plus récente en haut, « jamais notée » à la fin, sans regarder la dernière séance', () => {
    const list = [
      person({ pseudo: 'Jamais', sessionsTotal: 1, days: days(0) }),
      person({ pseudo: 'Hier', lastSeenAt: '2026-12-19T18:00:00Z', sessionsTotal: 1, days: days(1) }),
      person({ pseudo: 'Matin', lastSeenAt: '2026-12-20T08:00:00.123456+00:00' }),
      person({ pseudo: 'Nuit', lastSeenAt: '2026-12-20T02:00:00+01:00' }),
    ].map((p) => summarize(p, TODAY));
    expect(sortByLastOpen(list).map((s) => s.person.pseudo)).toEqual(['Matin', 'Nuit', 'Hier', 'Jamais']);
  });

  it('temps écoulé en minutes, heures puis jours', () => {
    const now = Date.parse('2026-12-20T12:00:00Z');
    const ago = (min: number) => openedAgo(new Date(now - min * 60_000).toISOString(), now);
    expect(ago(-2)).toBe('à l’instant');
    expect(ago(0.5)).toBe('à l’instant');
    expect(ago(1)).toBe('il y a 1 min');
    expect(ago(59)).toBe('il y a 59 min');
    expect(ago(60)).toBe('il y a 1 h');
    expect(ago(150)).toBe('il y a 2 h');
    expect(ago(23 * 60 + 59)).toBe('il y a 23 h');
    expect(ago(24 * 60)).toBe('il y a 1 jour');
    expect(ago(75 * 60)).toBe('il y a 3 jours');
    expect(openedAgo(null, now)).toBeNull();
    expect(openedAgo('n’importe quoi', now)).toBeNull();
  });
});

describe('adminPeople : filtres croisés et répartitions', () => {
  const list = [
    person({ pseudo: 'A', mode: 'simple', tabs30d: { stats: 2 }, sessionsTotal: 4, days: days(1, 8, 15), forceExercises: ['Squat '] ,
      exercises30d: [{ name: 'squat', sets: 10, rpe: 8 }], features30d: [{ name: 'share_image', detail: null, count: 2 }], opens30d: 10, started30d: 4, saved30d: 3, abandoned30d: 1 }),
    person({ pseudo: 'B', mode: 'complete', rpeLevel: 'all', tabs30d: { seance: 3 }, sessionsTotal: 1, days: days(20), forceExercises: ['Squat', 'Dips lestés'],
      exercises30d: [{ name: 'Squat', sets: 30, rpe: 9 }, { name: 'Dips lestés', sets: 6, rpe: null }], opens30d: 4 }),
    person({ pseudo: 'C', tabs30d: { stats: 1, amis: 4 } }),
  ].map((p) => summarize(p, TODAY));

  it('chaque filtre, et leur croisement', () => {
    expect(applyFilters(list, NO_FILTERS)).toHaveLength(3);
    expect(applyFilters(list, { ...NO_FILTERS, mode: 'simple' }).map((s) => s.person.pseudo)).toEqual(['A']);
    expect(applyFilters(list, { ...NO_FILTERS, mode: 'unset' }).map((s) => s.person.pseudo)).toEqual(['C']);
    expect(applyFilters(list, { ...NO_FILTERS, tab: 'stats' }).map((s) => s.person.pseudo)).toEqual(['A', 'C']);
    expect(applyFilters(list, { ...NO_FILTERS, rpe: 'force' }).map((s) => s.person.pseudo)).toEqual(['C']);
    expect(applyFilters(list, { ...NO_FILTERS, force: 'squat' }).map((s) => s.person.pseudo)).toEqual(['A', 'B']);
    expect(applyFilters(list, { ...NO_FILTERS, tab: 'stats', segment: 'jamais' }).map((s) => s.person.pseudo)).toEqual(['C']);
    expect(activeFilterCount({ ...NO_FILTERS, tab: 'stats', segment: 'jamais' })).toBe(2);
  });

  it('répartitions : statut, mode, RPE, onglets, Force, exercices avec RPE moyen, moyennes', () => {
    const g = groupStats(list);
    expect(g.people).toBe(3);
    expect(g.segments.find((s) => s.value === 'regulier')!.count).toBe(1);
    expect(g.modes.map((m) => m.count)).toEqual([1, 1, 1]);
    expect(g.rpe.find((r) => r.value === 'all')).toMatchObject({ count: 1, chosen: 1 });
    expect(g.rpe.find((r) => r.value === 'force')).toMatchObject({ count: 1, chosen: 0 });
    expect(g.tabs.find((t) => t.value === 'stats')).toMatchObject({ people: 2, views: 3 });
    expect(g.force).toEqual([{ name: 'Squat', people: 2 }, { name: 'Dips lestés', people: 1 }]);
    expect(g.exercises[0]).toEqual({ name: 'Squat', sets: 40, people: 2, rpe: 8.8 }); // moyenne pondérée par les séries
    expect(g.exercises[1]).toEqual({ name: 'Dips lestés', sets: 6, people: 1, rpe: null });
    expect(g.features).toEqual([{ name: 'share_image', detail: null, people: 1, count: 2 }]);
    expect(g.avgOpens30d).toBe(4.7);
    expect(g.sessions30d).toBe(4);
    expect(g.abandoned30d).toBe(1);
  });

  it('raccourcis des tuiles : actifs cette semaine, sur 30 jours, inscrits cette semaine et ce mois', () => {
    const at = (pseudo: string, created: string, ago: number[]) => summarize(person({ pseudo, createdAt: `${created}T08:00:00Z`, sessionsTotal: ago.length, days: days(...ago) }), TODAY);
    const l = [at('Lundi', '2026-12-14', [2]), at('Debut', '2026-12-01', [10]), at('Vieux', '2026-10-01', [])];
    const names = (q: AdminFilters['quick']) => applyFilters(l, { ...NO_FILTERS, quick: q }, TODAY).map((s) => s.person.pseudo);
    expect(names('active7')).toEqual(['Lundi']);
    expect(names('active30')).toEqual(['Lundi', 'Debut']);
    expect(names('joinedWeek')).toEqual(['Lundi']);
    expect(names('joinedMonth')).toEqual(['Lundi', 'Debut']);
    expect(activeFilterCount({ ...NO_FILTERS, quick: 'active7' })).toBe(1);
  });

  it('nom d’exercice nettoyé', () => {
    expect(cleanName('  tractions  lestées ')).toBe('Tractions lestées');
  });
});

describe('adminPeople : inscriptions, taux, lecture SQL, exemple', () => {
  it('nouveaux inscrits cette semaine (depuis lundi) et ce mois', () => {
    const at = (d: string) => person({ createdAt: `${d}T08:00:00Z` });
    expect(signups([at('2026-12-14'), at('2026-12-13'), at('2026-12-01'), at('2026-11-30')], TODAY)).toEqual({ week: 1, month: 3, total: 4 });
  });

  it('séances menées au bout', () => {
    expect(completionLabel(15, 14)).toBe('14 sur 15 (93 %)');
    expect(completionLabel(0, 0)).toBe('aucune séance commencée');
    expect(completionLabel(0, 2)).toBe('2 enregistrées, aucun démarrage noté');
  });

  it('lit la réponse de admin_people, valeurs inconnues comprises', () => {
    const r = parseAdminPeople({ today: '2026-12-20', people: [{
      user_id: 'x', email: 'x@ex.fr', pseudo: 'X', created_at: '2026-12-01T10:00:00Z', mode: 'bizarre', rpe_level: 'best',
      force_exercises: ['Squat'], days: [{ d: '2026-12-19', min: 61, sets: 17 }], cardio_days: ['2026-12-18'],
      programs: [{ name: 'PPL', total: 9, last30: 3 }], exercises_30d: [{ name: 'Squat', sets: 8, rpe: 8.5 }],
      opens_30d: 11, tabs_30d: { stats: '5' }, features_30d: [], sessions_started_30d: 4, sessions_saved_30d: 3, sessions_abandoned_30d: 1,
    }] });
    expect(r.today).toBe('2026-12-20');
    expect(r.people[0]).toMatchObject({ userId: 'x', mode: null, rpeLevel: 'best', forceExercises: ['Squat'], opens30d: 11, tabs30d: { stats: 5 }, started30d: 4 });
    // Ancienne fonction SQL : son « abandon » (règle des 6 heures) devient « sans suite ».
    expect(r.people[0]).toMatchObject({ abandoned30d: 0, unfinished30d: 1, resumes30d: 0, screens30d: {} });
    expect(parseAdminPeople(null).people).toEqual([]);
  });

  it('lit les champs des lots 2 et 3 (retours, écrans, abandons, brouillons)', () => {
    const r = parseAdminPeople({ today: '2026-12-20', people: [{
      user_id: 'y', created_at: '2026-12-01T10:00:00Z', opens_30d: 9, resumes_30d: 4, screens_30d: { summary: 3, history: '2' },
      sessions_abandoned_30d: 2, sessions_unfinished_30d: 1, sessions_drafted_30d: 3, sessions_resumed_30d: 2,
      features_30d: [{ name: 'feature_use', detail: 'warmup', count: 5 }],
    }] });
    expect(r.people[0]).toMatchObject({ opens30d: 9, resumes30d: 4, screens30d: { summary: 3, history: 2 }, abandoned30d: 2, unfinished30d: 1, drafted30d: 3, resumed30d: 2 });
    const g = groupStats([summarize(r.people[0], '2026-12-20'), summarize(person({ screens30d: { summary: 1 } }), '2026-12-20')]);
    expect(g.screens[0]).toEqual({ value: 'summary', people: 2, views: 4 });
    expect(g.features[0]).toMatchObject({ name: 'feature_use', detail: 'warmup', people: 1, count: 5 });
    expect([g.abandoned30d, g.unfinished30d, g.drafted30d]).toEqual([2, 1, 3]);
  });

  it('l’exemple fictif couvre chaque statut sauf « occasionnel » au moins', () => {
    const segs = new Set(demoPeople(TODAY).map((p) => summarize(p, TODAY).segment));
    for (const s of ['regulier', 'decroche', 'nouveau', 'jamais'] as const) expect(segs.has(s)).toBe(true);
    expect(demoPeople(TODAY).every((p) => p.pseudo.includes('(exemple)'))).toBe(true);
  });

  it('pop-up d’une tuile : les personnes avec la raison, dans l’ordre le plus parlant', () => {
    const a = summarize(person({ userId: 'a', pseudo: 'A', days: [{ d: shift(1), min: 60, sets: 10 }, { d: shift(8), min: 60, sets: 10 }] }), TODAY);
    const b = summarize(person({ userId: 'b', pseudo: 'B', days: [{ d: shift(3), min: 60, sets: 10 }, { d: shift(4), min: 60, sets: 10 }, { d: shift(5), min: 60, sets: 10 }] }), TODAY);
    const c = summarize(person({ userId: 'c', pseudo: 'C', createdAt: `${shift(2)}T10:00:00Z` }), TODAY);
    const most = tileRows('active30', [a, b, c], TODAY);
    expect(most.map((r) => r.s.person.pseudo)).toEqual(['B', 'A']);
    expect(most[0].detail).toBe('3 séances sur 30 j (0 les 30 jours d’avant)');
    expect(tileRows('active7', [a, b, c], TODAY).map((r) => r.detail)).toEqual(['dernière séance hier', 'dernière séance il y a 3 jours']);
    const joined = tileRows('all', [a, b, c], TODAY);
    expect(joined[0]).toMatchObject({ detail: 'inscrit il y a 2 jours · 0 séance' });
    expect(joined[0].s.person.pseudo).toBe('C');
    expect(tileRows('joinedWeek', [a, b, c], TODAY).map((r) => r.s.person.pseudo)).toEqual(['C']);
  });
});
