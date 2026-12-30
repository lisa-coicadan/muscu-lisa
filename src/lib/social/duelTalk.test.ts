import { describe, expect, it } from 'vitest';
import { atTheirSize, bestSets, duelLine, goalFor, kilosLeft, splitDuel } from './duelTalk';
import { duel, type DuelRow } from './profile';

/** Une ligne : ma charge, celle de l'autre, écart à gabarit égal (positif : moi). */
const row = (key: string, w: number, theirs: number, gap?: number): DuelRow =>
  duel([{ key, w, r: 5 }], [{ key, w: theirs, r: 5 }], gap === undefined ? {} : { [key]: gap })[0];
const lines = (rows: DuelRow[], more = {}) => [0, 1, 2, 3].map((day) => duelLine(rows, 'Sam', { day, ...more }));

describe('ordre d’affichage', () => {
  it('mes victoires nettes d’abord, puis les égalités ; de l’autre côté, le plus proche d’abord', () => {
    const { ahead, behind } = splitDuel([row('Squat', 40, 100, -60), row('Soulevé de terre', 60, 60, 0), row('Développé couché', 40, 50, 10), row('Curl biceps Barre', 20, 40, -5), row('Hip thrust Barre', 90, 80, 45)]);
    expect(ahead.map((r) => r.key)).toEqual(['Hip thrust Barre', 'Développé couché', 'Soulevé de terre']);
    expect(behind.map((r) => r.key)).toEqual(['Curl biceps Barre', 'Squat']);
  });
  it('sans réponse du serveur : on classe à la charge', () => {
    const { ahead, behind } = splitDuel([row('Squat', 40, 100), row('Hip thrust Barre', 90, 80)]);
    expect([ahead[0].key, behind[0].key]).toEqual(['Hip thrust Barre', 'Squat']);
    expect(splitDuel([row('Squat', 40, 100), row('Curl biceps Barre', 20, 40, -5)]).behind[0].key).toBe('Curl biceps Barre');
  });
});

describe('kilos restants', () => {
  it('ma charge plus l’écart, arrondie à une charge de la salle', () => {
    expect(kilosLeft(row('Squat', 60, 105, -5))).toBe(5); // 64,5 → 65
    expect(kilosLeft(row('Squat', 100, 180, -5))).toBe(7.5); // jamais 105 : ce serait l'égalité
    expect(kilosLeft(row('Goblet squat', 16, 24, -5))).toBe(2);
    // 60 kg × 12 vaut mieux que 70 kg × 1 : il faut plus que 10 % au-dessus de 70.
    expect(kilosLeft(row('Squat', 70, 100, -10), null, 1.2)).toBe(25);
    expect(kilosLeft(row('Curl biceps Haltères', 6, 12, -10))).toBe(1); // 6,75 → 7
    expect(kilosLeft(row('Développé couché Haltères', 14, 30, -10))).toBe(2); // 15,75 → 16
  });
  it('au poids du corps, l’écart porte sur le corps aussi', () => {
    expect(kilosLeft(row('Tractions lestées', -20, 0, -30), 60)).toBe(15); // un peu plus de 30 % de 40 kg
    expect(kilosLeft(row('Pompes', 0, 0, -10), 60)).toBe(5); // un peu plus de 10 % de 39 kg
    expect(kilosLeft(row('Pompes', 0, 0, -10))).toBeUndefined();
  });
  it('rien quand je suis devant, à égalité, ou sans écart connu', () => {
    expect(kilosLeft(row('Squat', 60, 105, 5))).toBeUndefined();
    expect(kilosLeft(row('Squat', 60, 105, 0))).toBeUndefined();
    expect(kilosLeft(row('Squat', 60, 105))).toBeUndefined();
  });
});

describe('prochaine marche', () => {
  it('jusqu’à 10 kg, les kilos restants ; au-delà, la prochaine charge à essayer', () => {
    expect(goalFor(row('Squat', 60, 105, -5))).toEqual({ left: 5 });
    expect(goalFor(row('Squat', 90, 180, -60))).toEqual({ next: 92.5 });
    expect(goalFor(row('Squat', 91, 180, -60))).toEqual({ next: 92.5 });
    expect(goalFor(row('Développé couché Haltères', 14, 40, -100))).toEqual({ next: 16 });
    expect(goalFor(row('Curl biceps Haltères', 9, 30, -200))).toEqual({ next: 10 });
    expect(goalFor(row('Tractions lestées', -20, 0, -30), 60)).toEqual({ next: -17.5 });
  });
  it('rien sans écart connu ou quand je suis devant', () => {
    expect(goalFor(row('Squat', 60, 105))).toBeUndefined();
    expect(goalFor(row('Squat', 60, 105, 5))).toBeUndefined();
  });
});

describe('mon record au gabarit de l’ami', () => {
  it('suit l’écart affiché : plus que lui si je suis devant, moins sinon, pareil à égalité', () => {
    expect(atTheirSize(row('Hip thrust Barre', 90, 100, 25))).toBe(125);
    expect(atTheirSize(row('Squat', 60, 120, -15))).toBe(104);
    expect(atTheirSize(row('Squat', 60, 105, 0))).toBe(105);
    // Même un petit écart reste visible sur de petites charges.
    expect(atTheirSize(row('Curl biceps Haltères', 8, 14, 5))).toBe(15);
    expect(atTheirSize(row('Curl biceps Haltères', 4, 6, -5))).toBe(5.5);
  });
  it('tractions : son corps compte, et sans sa tranche de poids on ne dit rien', () => {
    expect(atTheirSize(row('Tractions lestées', -20, 10, -20), 70)).toBe(-4); // (75 + 10) / 1,2 − 75
    expect(atTheirSize(row('Tractions lestées', 0, 0, 10), 50)).toBe(5.5);
    expect(atTheirSize(row('Tractions lestées', -20, 10, -20))).toBeUndefined();
  });
  it('la série qui a donné l’écart remplace la plus lourde', () => {
    const r = { ...row('Squat', 50, 70, -20), theirs: { key: 'Squat', w: 70, r: 1, top: { w: 60, r: 12 } } };
    expect(bestSets(r).theirs).toMatchObject({ w: 60, r: 12 });
    expect(atTheirSize(bestSets(r))).toBe(50); // même gabarit : mes 50 kg valent 50 kg
    expect(bestSets({ ...r, fair: undefined }).theirs.w).toBe(70);
  });
  it('rien sans écart connu', () => { expect(atTheirSize(row('Squat', 60, 105))).toBeUndefined(); });
});

describe('phrase du haut', () => {
  it('serré, une victoire, devant, derrière, gros écart, débuts', () => {
    expect(lines([row('Squat', 60, 105, -5)])).toContain('Ça se joue à un bon petit-déjeuner 🥐');
    const one = lines([row('Hip thrust Barre', 90, 80, 20), row('Squat', 40, 100, -30)]);
    expect(one).toContain('Au hip thrust, Sam prend des notes 📝');
    expect(one).toContain('Le hip thrust, c’est chez toi 🏠');
    expect(lines([row('Squat', 100, 60, 40)])).toContain('Tu es devant. Évite juste de siffloter 😙');
    expect(lines([row('Squat', 60, 100, -30)])).toContain('Sam ferait bien de profiter de la vue 😏');
    expect(lines([row('Squat', 30, 100, -80)])).toContain('La salle ferme tard, tu as le temps 🌙');
    // Des débuts avec des victoires, ou devant de peu partout : on ne parle pas de retard.
    expect(lines([row('Squat', 60, 105, 5)], { sessions: 2 })).toContain('Tu es devant. Évite juste de siffloter 😙');
    expect(lines([row('Squat', 30, 100, -80)], { sessions: 2 })).toContain('Point de départ posé. Sam peut commencer à regarder derrière 👀');
  });
  it('accords : « aux tractions », et un nom inconnu sans article', () => {
    const second = row('Squat', 40, 100, -30);
    expect(lines([row('Tractions lestées', 10, 0, 20), second])).toContain('Aux tractions lestées, Sam prend des notes 📝');
    expect(lines([row('Extension triceps Haltères', 10, 8, 20), second])).toContain('Extension triceps : Sam prend des notes 📝');
  });
});
