import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pseudoProblem, typedPseudo } from './pseudo';

const GOOD = ['lea', 'lea.dioc', 'max_power', '_lea_', 'l3a', 'a'.repeat(30), 'administre'];
const BAD: [string, RegExp][] = [
  ['', /Choisis/], ['   ', /Choisis/], ['alice moreau', /alice\.moreau ou alice_moreau/], ['Léa', /Seulement/], ['lea-d', /Seulement/], ['lea🔥', /Seulement/],
  ['.lea', /début/], ['lea.', /fin/], ['le..a', /deux points/], ['le', /3 caractères/], ['a'.repeat(31), /30 caractères/], ['12345', /lettre/], ['___', /lettre/],
  ['admin', /réservé/], ['s.upport', /réservé/], ['contact', /réservé/], ['officiel_', /réservé/], ['muscu', /réservé/], ['muscu.lisa', /réservé/], ['musculisa_fr', /réservé/],
];

describe('règles des pseudos', () => {
  it.each(GOOD)('accepte « %s »', (p) => expect(pseudoProblem(p)).toBeNull());
  it.each(BAD)('refuse « %s », en disant pourquoi', (p, why) => expect(pseudoProblem(p)).toMatch(why));
  it('écrit en minuscules et sans accent, sans rien retirer d’autre', () => {
    expect(typedPseudo('Léa')).toBe('lea');
    expect(typedPseudo('CŒUR Noël-1')).toBe('coeur noel-1');
  });
  it('la base essaie exactement les mêmes exemples', () => {
    const sql = readFileSync('supabase/tests/amis.check.mjs', 'utf8');
    for (const p of [...GOOD, ...BAD.map(([b]) => b)].filter((x) => x.trim() && x.length < 25)) expect(sql).toContain(`'${p}'`);
  });
});
