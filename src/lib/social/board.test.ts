import { describe, expect, it } from 'vitest';
import { bestLine, bodySide, byDay, byMonth, groupLikes, nameList, recordOf, shortLine, weekCells, mergePosts } from './board';
import type { Note, Post } from './model';

const now = new Date(2026, 11, 24, 15, 0); // jeudi

describe('semaine jour par jour', () => {
  const cells = weekCells({
    done: [{ d: '2026-12-21', k: 'c', a: 'Vélo' }, { d: '2026-12-21', k: 'm' }, { d: '2026-12-22', k: 'm' }, { d: '2026-12-22', k: 'm' }, { d: '2026-12-14', k: 'm' }],
    planned: [{ d: '2026-12-22', k: 'm' }, { d: '2026-12-23', k: 'm' }, { d: '2026-12-24', k: 'm' }, { d: '2026-12-26', k: 'c', a: 'Course à pied' }],
  }, '2026-12-21', now);
  it('fait, manqué, prévu, pas encore passé', () => {
    expect(cells.map((c) => c.state)).toEqual(['done', 'done', 'missed', 'planned', 'future', 'planned', 'future']);
    expect(cells.map((c) => c.today).indexOf(true)).toBe(3);
  });
  it('la muscu d’abord, avec l’activité du cardio ; deux séances pareilles ne font qu’une icône', () => {
    expect(cells[0].marks).toEqual([{ k: 'm' }, { k: 'c', a: 'Vélo' }]);
    expect(cells[1].marks).toEqual([{ k: 'm' }]);
    expect(cells[5].marks).toEqual([{ k: 'c', a: 'Course à pied' }]);
  });
  it('sans rien de publié : des jours vides', () => {
    expect(weekCells(undefined, '2026-12-21', now).map((c) => c.state)).toEqual(['missed', 'missed', 'missed', 'missed', 'future', 'future', 'future']);
  });
});

it('corps de dos seulement quand le dos a plus travaillé', () => {
  expect(bodySide({ Dos: 6, Biceps: 3 })).toBe('back');
  expect(bodySide({ Quadriceps: 6, Fessiers: 6 })).toBe('front');
  expect(bodySide()).toBe('front');
});

describe('meilleure série', () => {
  it('s’écrit charge × répétitions', () => {
    expect(shortLine('3 reps à 80 kg')).toBe('80 kg × 3');
    expect(shortLine('3 × 10 reps à 62,5 kg')).toBe('62,5 kg × 10');
    expect(shortLine('2 × 12 reps')).toBe('12 reps');
    expect(shortLine('45 sec')).toBe('45 sec');
    expect(shortLine('30 sec à 20 kg')).toBe('20 kg × 30 sec');
    expect(shortLine('autre chose')).toBe('autre chose');
  });
  it('est la plus forte de l’exercice, jamais un palier de dropset', () => {
    expect(bestLine({ lines: ['5 reps à 60 kg', '3 reps à 70 kg', '1 rep à 71 kg'] })).toBe('70 kg × 3');
    expect(bestLine({ lines: ['3 × 8 reps à 30 kg', 'Dropset :', '↳ 6 reps à 40 kg'] })).toBe('30 kg × 8');
    expect(bestLine({ best: '3 reps à 80 kg', lines: ['1 rep à 90 kg'] })).toBe('80 kg × 3');
    expect(bestLine({ lines: [] })).toBe('');
    // Assisté : la série la moins aidée, pas la charge la plus lourde.
    expect(bestLine({ name: 'Tractions (assisté)', lines: ['8 reps à 40 kg', '6 reps à 20 kg', '7 reps à 30 kg'] })).toBe('20 kg × 6');
  });
  it('record de la carte : l’exercice et sa série, ou le nom seul', () => {
    const items = [{ name: 'Squat', lines: ['5 reps à 100 kg'], record: true }];
    expect(recordOf({ kind: 'm', title: '', record: 'Squat', blocks: [{ items }] })).toEqual({ name: 'Squat', line: '100 kg × 5' });
    expect(recordOf({ kind: 'm', title: '', record: 'Squat' })).toEqual({ name: 'Squat', line: '' });
    expect(recordOf({ kind: 'm', title: '' })).toBeNull();
  });
});

describe('notifications', () => {
  const n = (id: string, kind: Note['kind'], userId: string, at: number, post?: string): Note => ({ id, kind, userId, at, text: '', post });
  it('les j’aime d’une même séance se regroupent, le reste non', () => {
    const g = groupLikes([n('1', 'like', 'a', 10, 's'), n('2', 'like', 'b', 30, 's'), n('3', 'like', 'a', 20, 't'), n('4', 'comment', 'a', 5, 's'), n('5', 'comment', 'b', 4, 's')]);
    expect(g.map((x) => [x.id, x.users])).toEqual([['2', ['b', 'a']], ['3', ['a']], ['4', ['a']], ['5', ['b']]]);
  });
  it('par jour : aujourd’hui, hier, plus tôt', () => {
    const at = (d: number, h: number) => ({ at: new Date(2026, 11, d, h).getTime() });
    expect(byDay([at(24, 0), at(23, 23), at(23, 0), at(22, 23)], now).map(([l, x]) => [l, x.length])).toEqual([['Aujourd’hui', 1], ['Hier', 2], ['Plus tôt', 1]]);
    expect(byDay([], now)).toEqual([]);
  });
  it('plusieurs prénoms', () => {
    expect(nameList(['Raph', 'Léa'])).toBe('Raph et Léa');
    expect(nameList(['Raph', 'Léa', 'Alice'])).toBe('Raph, Léa et Alice');
    expect(nameList(['Raph', 'Léa', 'Alice', 'Romain'])).toBe('Raph, Léa et 2 autres');
  });
});

it('séances par mois, la plus récente d’abord, l’année seulement si elle change', () => {
  const p = (id: string, date: string): Post => ({ userId: 'a', id, date, data: { kind: 'm', title: '' }, likedBy: [], comments: [] });
  expect(byMonth([p('1', '2025-12-30'), p('2', '2026-12-01'), p('3', '2026-12-20')], now).map(([l, x]) => [l, x.map((y) => y.id)]))
    .toEqual([['Décembre', ['3', '2']], ['Décembre 2025', ['1']]]);
});

it('deux lectures des séances se réunissent sans double, la seconde l’emporte', () => {
  const p = (id: string, date: string, likes: string[] = []) => ({ userId: 'a', id, date, likedBy: likes }) as unknown as Parameters<typeof mergePosts>[0][number];
  const all = mergePosts([p('2', '2026-12-02'), p('1', '2026-12-01')], [p('3', '2026-12-03'), p('2', '2026-12-02', ['moi'])]);
  expect(all.map((x) => x.id)).toEqual(['3', '2', '1']);
  expect(all[1].likedBy).toEqual(['moi']);
});
