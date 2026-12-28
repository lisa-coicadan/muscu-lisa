// Cas issus de l'audit du 7 déc. 2026.
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import StatsTab from './StatsTab';
import { AppData, DEFAULT_APP_DATA, CardioSession, SessionLog, SetLog } from '@/lib/types';
import { cardioStats, forceHistory, goalWeeks, longestPause, longestPauseSpan, newRecords, plannedRows, volumeSegments, shortRange } from '@/lib/statsPage';

const TODAY = '2026-12-10';
const set = (extra: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: 'e', exerciseName: 'Squat', setNumber: 1, reps: 5, weight: 100, completed: true, ...extra });
const session = (id: string, date: string, sets: SetLog[] = [set()], extra: Partial<SessionLog> = {}): SessionLog =>
  ({ id, date, workoutTypeId: 'a', workoutTypeName: 'A', startTime: 0, sets, ...extra });
const data = (extra: Partial<AppData>): AppData => ({ ...DEFAULT_APP_DATA, ...extra });

beforeAll(() => {
  Element.prototype.scrollTo ??= () => {};
  window.scrollTo = () => {};
});
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(TODAY + 'T12:00:00'));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const show = (d: AppData) => render(<StatsTab data={d} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
const openTab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));

describe('à l\'écran : comportements qui tiennent', () => {
  const plan = [{ exerciseId: 'e', name: 'Squat', reps: [5, 5] }];
  const base = data({ sessions: [session('old', '2026-10-01', [set({ weight: 80 })]), session('new', '2026-12-08', [set()], { plan })] });

  it('Volume : les cases prévu / réalisé affichent les bons nombres', () => {
    show(base);
    openTab('Régularité');
    expect(screen.queryByText('Séries faites / prévues')).not.toBeInTheDocument();
    expect(screen.queryByText('Exercices faits / prévus')).not.toBeInTheDocument();
    expect(screen.getByText('Répétitions faites / prévues').parentElement).toHaveTextContent('50 %');
  });

  it('« Voir plus » ajoute les records non battus, « Voir moins » les retire', () => {
    show(data({ sessions: [session('0', '2026-08-01', [set({ exerciseName: 'Rowing', weight: 80 })]), session('1', '2026-09-01', [set({ exerciseName: 'Rowing' })])] }));
    openTab('Volume');
    expect(screen.queryByRole('list', { name: 'Records plus anciens' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voir plus (1)' }));
    expect(within(screen.getByRole('list', { name: 'Records plus anciens' })).getByText('Rowing')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voir moins' }));
    expect(screen.queryByRole('list', { name: 'Records plus anciens' })).not.toBeInTheDocument();
  });

  it('le poids du corps n\'apparaît que dans Volume en mode Simple', () => {
    const weighed = { ...base, bodyWeightLogs: [{ date: '2026-12-01', weight: 61 }] };
    show({ ...weighed, experienceMode: 'simple' as const });
    expect(screen.getByText('61 kg')).toBeInTheDocument();
  });

  it('Cardio : les chiffres portent sur 1 mois, puis sur tout au choix', () => {
    const run = (id: string, date: string): CardioSession => ({ id, date, activityType: 'Course à pied', durationMinutes: 30, distanceKm: 5 });
    show(data({ cardioSessions: [run('1', '2026-10-01'), run('2', '2026-12-08')] }));
    openTab('Cardio');
    expect(screen.getByText('Durée').parentElement).toHaveTextContent('30 min');
    fireEvent.click(screen.getByRole('button', { name: 'Tout' }));
    expect(screen.getByText('Durée').parentElement).toHaveTextContent('1h00');
  });
});

describe('calculs : cas limites qui tiennent', () => {
  it('une série ratée n\'est jamais un record', () => {
    const d = data({ sessions: [session('1', '2026-11-01'), session('2', '2026-12-08', [set({ weight: 200, failed: true })])] });
    expect(newRecords(d, TODAY)).toEqual([]);
  });
  it('deload et test de max sont hors du prévu / réalisé', () => {
    const plan = [{ exerciseId: 'e', name: 'Squat', reps: [5] }];
    const list = [session('d', '2026-12-08', [set()], { plan, isDeload: true }), session('t', '2026-12-09', [set({ isTestMax: true })], { plan })];
    expect(plannedRows(list, 'month', TODAY).total).toBe(0);
  });
  it('sans objectif ou sans cardio, rien n\'est inventé', () => {
    expect(goalWeeks(data({ weeklyGoal: 0, sessions: [session('1', '2026-12-01')] }), 'month', TODAY)).toBeNull();
    expect(cardioStats([], null, 'all', TODAY)).toMatchObject({ minutes: null, distanceKm: null, pace: null });
    expect(longestPause(data({}), 'month', TODAY)).toBeNull();
  });
});

describe('défauts trouvés à l\'audit, corrigés', () => {
  it('le tonnage exclut l\'échauffement, comme le détail de la séance', () => {
    const d = data({ sessions: [session('1', '2026-12-08', [set({ isWarmup: true, weight: 20, reps: 10 }), set()])] });
    expect(volumeSegments(d)[0].points[0].tonnage).toBe(500);
  });

  it('la plus longue pause ne compte pas les jours d\'avant la toute première séance', () => {
    const d = data({ sessions: [session('1', '2026-12-05'), session('2', '2026-12-09')] });
    expect(longestPause(d, 'month', TODAY)).toBe(3);
  });

  it('la plus longue pause donne ses dates, la plus récente à durée égale', () => {
    const d = data({ sessions: [session('1', '2026-12-01'), session('2', '2026-12-05'), session('3', '2026-12-09')] });
    expect(longestPauseSpan(d, 'month', TODAY)).toEqual({ days: 3, from: '2026-12-06', to: '2026-12-08' });
    show(d);
    openTab('Régularité');
    expect(screen.getByText('Plus longue pause').parentElement).toHaveTextContent('6 au 8 déc.');
  });

  it('les dates de pause restent courtes, même à cheval sur deux mois', () => {
    expect(shortRange('2026-11-28', '2026-12-05')).toBe('28/11 au 5/12');
    expect(shortRange('2026-12-06', '2026-12-06')).toBe('6 déc.');
  });

  it('les barres serrées de durée cardio gardent « min »', () => {
    const run = (i: number): CardioSession => ({ id: String(i), date: `2026-${i < 5 ? '11-' + String(2 + i * 7).padStart(2, '0') : '10-' + String(i * 3).padStart(2, '0')}`, activityType: 'Course à pied', durationMinutes: 45 });
    show(data({ cardioSessions: [0, 1, 2, 3, 5, 6, 7, 8, 9].map(run) }));
    openTab('Cardio');
    fireEvent.click(screen.getByRole('button', { name: 'Tout' }));
    expect(screen.getAllByText('45 min').length).toBeGreaterThan(1);
    expect(screen.queryByText('45', { exact: true })).not.toBeInTheDocument();
  });

  it('un premier repère récent n\'est pas rangé dans les « records plus anciens »', () => {
    show(data({ sessions: [session('1', '2026-12-08', [set({ exerciseName: 'Rowing' })])] }));
    openTab('Volume');
    expect(screen.queryByRole('button', { name: /Voir plus/ })).not.toBeInTheDocument();
  });

  it('au poids du corps, un record ancien se lit « pdc + … » comme les récents', () => {
    show(data({ bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }], sessions: [session('0', '2026-08-02', [set({ exerciseName: 'Dips', weight: 5 })]), session('1', '2026-09-01', [set({ exerciseName: 'Dips', weight: 10 })])] }));
    openTab('Volume');
    fireEvent.click(screen.getByRole('button', { name: /Voir plus/ }));
    expect(within(screen.getByRole('list', { name: 'Records plus anciens' })).getByRole('button')).toHaveTextContent(/pdc \+[\d,]+ kg.*pdc \+[\d,]+ kg/);
  });

  it('mêmes répétitions au poids du corps après une prise de poids : pas un record', () => {
    const pompes = [set({ exerciseName: 'Pompes', weight: 0, reps: 10 })];
    const d = data({
      bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }, { date: '2026-12-01', weight: 61 }],
      sessions: [session('1', '2026-11-01', pompes), session('2', '2026-12-08', pompes)],
    });
    expect(newRecords(d, TODAY)).toEqual([]);
  });

  it('un exercice sauté n\'est pas compensé par des séries ajoutées à un autre', () => {
    const plan = [{ exerciseId: 'e', name: 'Squat', reps: [5] }, { exerciseId: 'f', name: 'Dips', reps: [5] }];
    const rows = plannedRows([session('1', '2026-12-08', [set(), set({ setNumber: 2 })], { plan })], 'month', TODAY);
    expect(rows.setsDone).toBeLessThan(rows.setsPlanned);
  });

  it('la première barre « 30 jours » couvre toute la semaine qu\'elle annonce', () => {
    // Mardi 10 novembre : dans la semaine du 9, mais juste avant le début des 30 jours (le 11).
    show(data({ cardioSessions: [{ id: '1', date: '2026-11-10', activityType: 'Course à pied', durationMinutes: 30 }, { id: '2', date: '2026-12-08', activityType: 'Course à pied', durationMinutes: 30 }] }));
    openTab('Cardio');
    expect(screen.getByRole('button', { name: /Semaine du 9 nov\. : / })).toHaveAccessibleName(/30 min/);
  });

  it('la semaine où l\'on a commencé (un jeudi) n\'est pas comptée comme ratée', () => {
    const d = data({ weeklyGoal: 3, sessions: [session('1', '2026-12-03')] });
    expect(goalWeeks(d, 'month', TODAY)?.total).toBe(0);
  });
});

describe('ajouts après l\'audit', () => {
  it('Force : seules la barre et le lesté comptent', () => {
    const d = data({ sessions: [session('1', '2026-12-08', [
      set({ weight: 100 }), set({ exerciseName: 'Squat Smith', weight: 150 }), set({ weight: 140, equipment: 'machine' }),
      set({ exerciseName: 'Tractions assistées', weight: -20 }),
    ])] });
    expect(forceHistory(d, 'Squat').map(p => p.weight)).toEqual([100]);
    expect(forceHistory(d, 'Tractions lestées')).toEqual([]);
  });

  it('Force à l\'écran : valeurs de la courbe, meilleur e1RM et records à la barre', () => {
    show(data({ forceExercises: ['Squat'], sessions: [session('1', '2026-12-01', [set({ weight: 90 })]), session('2', '2026-12-08', [set(), set({ exerciseName: 'Squat Smith', weight: 150 })])] }));
    expect(screen.getByText('Meilleur e1RM').parentElement).toHaveTextContent('116,7 kg');
    expect(screen.getByRole('button', { name: '1 déc. : 105 kg, 1RM estimé' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Squat.*116,7 kg/ })).toBeInTheDocument();
  });

  it('Régularité à l\'écran : les trois chiffres', () => {
    show(data({
      weeklyGoal: 2, weeklyGoalHistory: [{ from: '', goal: 1 }, { from: '2026-12-07', goal: 2 }],
      workoutTypes: [{ id: 'a', name: 'A', color: '0 0% 50%', exercises: [] }],
      sessions: [session('1', '2026-11-24'), session('2', '2026-12-01')],
    }));
    openTab('Régularité');
    const tile = (label: string) => screen.getAllByText(label).at(-1)!.parentElement;
    expect(tile('Semaines objectif atteint')).toHaveTextContent('2/2'); // l'ancien objectif (1) vaut pour le passé
    expect(screen.queryByText('Série en cours')).not.toBeInTheDocument();
    expect(tile('Plus longue pause')).toHaveTextContent('8 jours');
    expect(screen.queryByText('Séance non réalisée depuis')).not.toBeInTheDocument();
  });

  it('camembert : une seule séance faite = disque plein, les autres nommées dessous', () => {
    show(data({
      workoutTypes: [{ id: 'a', name: 'A', color: '0 0% 50%', exercises: [] }, { id: 'b', name: 'B', color: '0 0% 60%', exercises: [] }],
      sessions: [session('1', '2026-12-08')],
    }));
    openTab('Régularité');
    const pie = screen.getByRole('img', { name: 'A : 1, B : 0' });
    expect(pie.querySelectorAll('circle')).toHaveLength(1);
    expect(screen.getByText('Aucune séance : B')).toBeInTheDocument();
  });

  it('natation : allure aux 100 m', () => {
    show(data({ cardioSessions: [{ id: '1', date: '2026-12-08', activityType: 'Natation', durationMinutes: 30, distanceKm: 1 }] }));
    openTab('Cardio');
    expect(screen.getByText('Allure').parentElement).toHaveTextContent(/3min00.*min\/100 m/);
  });
});

describe('Volume : matériel différent', () => {
  it('plus de message sous le graphique', () => {
    show(data({ sessions: [session('1', '2026-12-01'), session('2', '2026-12-08', [set({ equipment: 'smith' })])] }));
    openTab('Volume');
    expect(screen.queryByText(/Matériel différent/)).not.toBeInTheDocument();
    // Smith et barre sont deux exercices : rien à comparer, sans message d'alerte.
    expect(screen.getByText('2 séances, exercices différents')).toBeInTheDocument();
  });
});

describe('Volume : évolution discrète', () => {
  it('montre la hausse en vert et la baisse en rouge avec une flèche, du début à la fin', () => {
    const three = (last: number) => data({ sessions: [session('1', '2026-11-20'), session('2', '2026-12-01', [set({ weight: 120 })]), session('3', '2026-12-08', [set({ weight: last })])] });
    const { unmount } = show(three(90));
    openTab('Volume');
    // 450 kg à la fin, 500 au début (500 → 600 → 450).
    expect(screen.getAllByText('−10 %')[0]).toHaveClass('text-destructive');
    expect(screen.queryByText('En baisse')).not.toBeInTheDocument();
    unmount();
    show(three(132));
    openTab('Volume');
    expect(screen.getAllByText('+32 %')[0]).toHaveClass('text-success');
  });
});

describe('Régularité : séries prévues / réalisées', () => {
  it('montre le prévu en gris et le réalisé en vert, sans orange', () => {
    show(data({ sessions: [session('1', '2026-12-08', [set()], { plan: [{ exerciseId: 'e', name: 'Squat', reps: [5, 5] }] })] }));
    openTab('Régularité');
    expect(screen.getByText('Réalisé')).toBeInTheDocument();
    expect(screen.queryByText('Incomplet')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /1 séries faites sur 2 prévues/ })).toBeInTheDocument();
    // jsdom jette les couleurs écrites avec var() : on les vérifie dans la source.
    const ui = readFileSync('src/components/stats/StatsUi.tsx', 'utf-8');
    expect(ui).toContain("{bar(d.planned, 'muted', '', 0.4)}");
    expect(ui).toContain("{bar(d.done, 'success', 'font-bold text-foreground')}");
  });
});
