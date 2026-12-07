import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import SessionDetailView from './SessionDetailView';
import SessionSummary from './SessionSummary';
import { DEFAULT_APP_DATA, SessionLog, SetLog } from '@/lib/types';
import { calculate1RM } from '@/lib/types';
import { computeSessionTonnage, bestSuccessfulSet } from '@/lib/tonnage';
import { comparisonKey } from '@/lib/statsPage';
import { volumeSegments } from '@/lib/statsPage';

const set = (o: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: 'e', exerciseName: 'Développé couché', setNumber: 1, reps: 10, weight: 50, completed: true, ...o });
const sess = (id: string, date: string, sets: SetLog[]): SessionLog =>
  ({ id, date, workoutTypeId: 'w', workoutTypeName: 'Push', startTime: 0, duration: 60, sets });
// Seule la série « normale » compte : 500 kg.
const sets = [set({ isWarmup: true, weight: 20 }), set(), set({ completed: false }), set({ failed: true, weight: 100, reps: 1 })];
const prev = sess('a', '2026-09-01', sets);
const cur = sess('b', '2026-09-08', sets);
const data = { ...DEFAULT_APP_DATA, sessions: [prev, cur] };
const text = (el: JSX.Element) => render(el).container.textContent!;

describe('Tonnage identique sur tous les écrans', () => {
  afterEach(cleanup);

  it('séries cochées, hors échauffement et hors ratées', () => {
    expect(computeSessionTonnage(sets, undefined)).toBe(500);
    expect(volumeSegments(data)[0].points.map(p => p.tonnage)).toEqual([500, 500]);
  });

  it('deux séances identiques : même total et 0 % d’écart au détail et au récap', () => {
    const detail = text(<SessionDetailView session={cur} data={data} onClose={vi.fn()} onUpdate={vi.fn()} />);
    expect(detail).toContain('500Total kg');
    expect(detail).toContain('Volume : 0%');
    cleanup();
    const recap = text(<SessionSummary session={cur} previousSessions={[prev]} onSave={vi.fn()} onBack={vi.fn()} />);
    expect(recap).toContain('500Total kg');
    expect(recap).toContain('vs dernière séance Push (500 kg)');
    expect(recap).toContain('Moyenne Push : 500 kg');
  });

  it('aucun 1RM pour une série au temps', () => {
    const s = sess('c', '2026-09-09', [set({ exerciseName: 'Gainage', weight: 10, reps: 60, timed: true })]);
    expect(text(<SessionDetailView session={s} data={{ ...data, sessions: [s] }} onClose={vi.fn()} onUpdate={vi.fn()} />)).not.toContain('1RM');
  });
});

describe('Performances comparables', () => {
  afterEach(cleanup);

  it('une répétition : le 1RM est la charge soulevée', () => {
    expect(calculate1RM(100, 1)).toBe(100);
    expect(calculate1RM(100, 5)).toBe(116.7);
  });

  it('un échauffement n’est jamais la meilleure série', () => {
    expect(bestSuccessfulSet([set({ isWarmup: true, weight: 90 }), set()], x => x.weight)?.weight).toBe(50);
  });

  it('barre et sans précision se comparent, pas les haltères', () => {
    expect(comparisonKey(set({ equipment: 'barre' }))).toBe(comparisonKey(set()));
    expect(comparisonKey(set({ equipment: 'halteres' }))).not.toBe(comparisonKey(set()));
  });

  it('passer aux haltères n’affiche pas de régression face à la barre', () => {
    const a = sess('a', '2026-09-01', [set({ equipment: 'barre', weight: 60 })]);
    const b = sess('b', '2026-09-08', [set({ equipment: 'halteres', weight: 24 })]);
    const detail = text(<SessionDetailView session={b} data={{ ...DEFAULT_APP_DATA, sessions: [a, b] }} onClose={vi.fn()} onUpdate={vi.fn()} />);
    expect(detail).not.toContain('vs séance précédente');
    expect(detail).not.toContain('Dernière fois');
  });
});
