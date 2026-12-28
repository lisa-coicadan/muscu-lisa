import { describe, expect, it } from 'vitest';
import { about, compare, missing, report } from '../../scripts/garde-tests.mjs';

// La garde qui refuse un test retiré, désactivé ou allégé sans l'accord de Lisa.
const F = 'src/lib/calcul.test.ts';
const file = (body: string) => ({ [F]: `describe('calcul', () => {\n${body}\n});` });
const BASE = "it('additionne', () => { expect(a()).toBe(3); expect(b()).toEqual([1]); });";
const kinds = (after: string, before = BASE) => compare(file(before), file(after)).points.map(p => p.kind);

describe('garde des tests : ce qui demande un accord', () => {
  it('un test retiré, un fichier supprimé', () => {
    expect(kinds('')).toEqual(['retiré']);
    expect(compare(file(BASE), {}).points).toMatchObject([{ kind: 'retiré', file: F, name: 'calcul > additionne' }]);
  });
  it('un test désactivé, de toutes les façons', () => {
    for (const off of [BASE.replace('it(', 'it.skip('), BASE.replace('it(', 'xit('), BASE.replace('it(', 'it.only('), BASE.replace('it(', 'it.skipIf(true)(')]) expect(kinds(off)).toEqual(['désactivé']);
    expect(compare(file(BASE), { [F]: file(BASE)[F].replace('describe(', 'describe.skip(') }).points.map(p => p.kind)).toEqual(['désactivé']);
    expect(kinds(BASE.replace('{ expect', '{ test.skip(true); expect'))).toEqual(['désactivé']);
    expect(kinds(`${BASE} it.only('autre', () => { expect(1).toBe(1); });`)).toEqual(['désactivé']);
  });
  it('une vérification en moins, ou devenue vague', () => {
    expect(kinds(BASE.replace('expect(a()).toBe(3);', ''))).toEqual(['allégé']);
    expect(kinds(BASE.replace('toBe(3)', 'toBeTruthy()'))).toEqual(['allégé']);
    expect(kinds(BASE.replace('toEqual([1])', 'toEqual(expect.anything())'))).toEqual(['allégé']);
  });
  it('des cas en moins dans un test à plusieurs cas', () => {
    const each = (rows: string) => `it.each([${rows}])('cas %s', (n) => { expect(n).toBe(n); });`;
    expect(kinds(each('1, 2'), each('1, 2, 3'))).toEqual(['allégé']);
  });
  it('les vérifications de vie privée aussi', () => {
    const f = 'supabase/tests/rls.check.mjs';
    const denied = "await denied('B ne lit pas A', `select 1`);";
    expect(compare({ [f]: denied }, { [f]: '' }).points).toMatchObject([{ kind: 'retiré', name: 'B ne lit pas A' }]);
  });
  it('les réglages des contrôles et les commandes de test', () => {
    expect(compare({ 'vitest.config.ts': 'statements: 93' }, { 'vitest.config.ts': 'statements: 60' }).points).toHaveLength(1);
    const pkg = (test: string, version: string) => JSON.stringify({ version, scripts: { test } });
    expect(compare({ 'package.json': pkg('vitest run', '1') }, { 'package.json': pkg('true', '1') }).points).toHaveLength(1);
    expect(compare({ 'package.json': pkg('vitest run', '1') }, { 'package.json': pkg('vitest run', '2') }).points).toEqual([]);
  });
});

describe('garde des tests : ce qui passe', () => {
  it('ajouter un test, en renforcer un, le déplacer ou changer seulement son nom', () => {
    expect(kinds(`${BASE} it('autre', () => { expect(1).toBe(1); });`)).toEqual([]);
    expect(kinds(BASE.replace('});', 'expect(1).toBe(1); });'))).toEqual([]);
    expect(kinds(BASE.replace('additionne', 'fait la somme'))).toEqual([]);
    expect(compare(file(BASE), { 'src/lib/somme.test.ts': file(BASE)[F] }).points).toEqual([]);
  });
  it('une valeur attendue qui change est montrée, sans bloquer', () => {
    const r = compare(file(BASE), file(BASE.replace('toBe(3)', 'toBe(4)')));
    expect(r.points).toEqual([]);
    expect(report(r, [])).toContain('à relire (1)');
  });
});

describe('l’accord de Lisa', () => {
  const { points } = compare(file(BASE), file(''));
  it('vaut pour les points acceptés, pas pour les suivants', () => {
    const accords = [{ mots: 'oui', points }];
    expect(missing(points, accords)).toEqual([]);
    const more = compare({ ...file(BASE), 'src/b.test.ts': BASE }, file('')).points;
    expect(missing(more, accords)).toHaveLength(1);
  });
  it('ne vaut que pour les fichiers dont elle a parlé', () => {
    const both = compare({ ...file(BASE), 'src/b.test.ts': BASE }, {}).points;
    expect(about(both, [F]).map(p => p.file)).toEqual([F]);
    expect(about(both, [])).toEqual([]);
  });
  it('sans ses mots, il ne compte pas', () => {
    expect(missing(points, [{ mots: ' ', points }])).toHaveLength(1);
  });
});
