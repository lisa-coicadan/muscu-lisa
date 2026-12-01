import { describe, it, expect } from 'vitest';
import { sessionsBefore } from './sessionOrder';

const s = (id: string, date: string, startTime = 0) => ({ id, date, startTime });

describe('sessionsBefore — les séances qui précèdent une séance', () => {
  it('ne garde que les plus anciennes, la plus récente d’abord, quel que soit l’ordre d’enregistrement', () => {
    const vue = s('b', '2026-09-08');
    const toutes = [s('c', '2026-09-15'), s('a2', '2026-09-03'), vue, s('a1', '2026-09-01')];
    expect(sessionsBefore(toutes, vue).map(x => x.id)).toEqual(['a2', 'a1']);
  });

  it('départage deux séances du même jour par leur heure de début', () => {
    const matin = s('matin', '2026-09-08', 100);
    const soir = s('soir', '2026-09-08', 200);
    expect(sessionsBefore([soir, matin], soir).map(x => x.id)).toEqual(['matin']);
    expect(sessionsBefore([soir, matin], matin)).toEqual([]);
  });
});
